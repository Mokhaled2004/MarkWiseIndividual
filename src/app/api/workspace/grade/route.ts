import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { randomUUID } from "crypto";
import { eq, sql } from "drizzle-orm";
import { db, ensureMainUsersTable, withDbRetry } from "@/db";
import { platformSql } from "@/db/platform";
import { individualSubmissions, mainSubmissions, mainUsers } from "@/db/schema";
import { AUTH_COOKIE_NAME, verifyAuthToken } from "@/lib/auth";

const BACKEND_API_URL = process.env.BACKEND_API_URL || "http://127.0.0.1:8000";

export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const verified = verifyAuthToken(token);
    if (!verified) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureMainUsersTable();

    const userRows = await withDbRetry(() =>
      db.select().from(mainUsers).where(eq(mainUsers.id, verified.sub)).limit(1)
    );
    const user = userRows[0];
    if (!user) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    if ((user.credits ?? 0) <= 0) {
      return NextResponse.json(
        { error: "You have 0 credits remaining. Upgrade your plan to grade more papers." },
        { status: 402 }
      );
    }

    const incomingForm = await req.formData();
    const mode = String(incomingForm.get("mode") || "paper"); // "paper" | "classified" | "blank"
    const uploadedFiles = incomingForm
      .getAll("files")
      .filter((f): f is File => f instanceof File);
    const singleFallback = incomingForm.get("file");
    if (uploadedFiles.length === 0 && singleFallback instanceof File) {
      uploadedFiles.push(singleFallback);
    }

    const paperId = String(incomingForm.get("paper_id") || "");
    const paperCode = String(incomingForm.get("paper_code") || "");
    const paperTitle = String(incomingForm.get("paper_title") || paperCode);
    const questionNumberRaw = incomingForm.get("question_number");
    const questionNumber =
      questionNumberRaw && String(questionNumberRaw) !== "ALL"
        ? Number(questionNumberRaw)
        : null;

    if (uploadedFiles.length === 0) {
      return NextResponse.json({ error: "Please attach at least one PDF or image." }, { status: 400 });
    }

    if (!paperCode) {
      return NextResponse.json({ error: "Please select a subject." }, { status: 400 });
    }

    let backendRes: Response;
    const backendForm = new FormData();

    if (mode === "classified") {
      // Type 2: Classified Auto-Match (multiple images/PDFs, subject only)
      for (const f of uploadedFiles) {
        backendForm.append("files", f, (f as File).name || "classified.png");
      }
      backendForm.append("subject_code", paperCode);

      try {
        backendRes = await fetch(`${BACKEND_API_URL}/api/classified/match-and-grade`, {
          method: "POST",
          body: backendForm,
        });
      } catch {
        return NextResponse.json(
          {
            error: `Grading engine is offline (${BACKEND_API_URL}). Start the AutoIGCSECorrector backend and try again.`,
          },
          { status: 503 }
        );
      }
    } else {
      // Type 1 (Past Paper: Full or Specific Question) & Type 3 (Blank Paper: Known Exam + Question)
      if (!paperId) {
        return NextResponse.json({ error: "Please select a target exam paper." }, { status: 400 });
      }
      if (mode === "blank" && (!questionNumber || !Number.isFinite(questionNumber))) {
        return NextResponse.json(
          { error: "Please select the question number you solved on blank paper." },
          { status: 400 }
        );
      }

      const primaryFile = uploadedFiles[0];
      backendForm.append("file", primaryFile, (primaryFile as File).name || "script.pdf");
      backendForm.append("student_name", user.full_name);
      backendForm.append("paper_code", paperCode);
      backendForm.append("paper_id", paperId);
      backendForm.append("paper_title", paperTitle);
      backendForm.append("persist", "true");
      if (questionNumber && Number.isFinite(questionNumber)) {
        backendForm.append("question_number", String(questionNumber));
      }
      if (!questionNumber) {
        try {
          const gbRows = await platformSql`
            SELECT grade_boundaries FROM exam_papers WHERE id = ${paperId} LIMIT 1
          `;
          const gb = gbRows[0]?.grade_boundaries;
          if (gb && typeof gb === "object") {
            backendForm.append("grade_boundaries", JSON.stringify(gb));
          }
        } catch {
          // Soft fallback to percentage grading if boundaries lookup fails
        }
      }

      try {
        backendRes = await fetch(`${BACKEND_API_URL}/api/corrections/grade-submission`, {
          method: "POST",
          body: backendForm,
        });
      } catch {
        return NextResponse.json(
          {
            error: `Grading engine is offline (${BACKEND_API_URL}). Start the AutoIGCSECorrector backend and try again.`,
          },
          { status: 503 }
        );
      }
    }

    const reportData = await backendRes.json().catch(() => null);
    if (!backendRes.ok || !reportData) {
      console.error("Workspace grade backend error:", backendRes.status, reportData);
      const clientSafeError =
        backendRes.status >= 400 && backendRes.status < 500 && typeof reportData?.detail === "string"
          ? reportData.detail
          : "Grading could not be completed right now. Please try again in a moment.";
      return NextResponse.json(
        { error: clientSafeError },
        { status: backendRes.status >= 500 ? 500 : backendRes.status || 500 }
      );
    }

    const reportId = String(
      reportData.report_id || reportData.submission_id || reportData.id || `rep-${Date.now()}`
    );
    const score = Number(
      reportData.total_marks_awarded ?? reportData.total_score ?? reportData.score ?? 0
    );
    const totalMarks = Number(
      reportData.total_marks_available ?? reportData.total_marks ?? reportData.max_marks ?? 0
    );
    const percentage = String(
      reportData.percentage || (totalMarks > 0 ? `${((score / totalMarks) * 100).toFixed(1)}%` : "0%")
    );
    const grade = String(reportData.grade || "U");

    let resolvedTitle = paperTitle;
    if (mode === "classified") {
      resolvedTitle = String(reportData.matched_paper_title || `Classified (${paperCode})`);
    } else if (questionNumber) {
      resolvedTitle = `${paperTitle} — Q${questionNumber}${mode === "blank" ? " (Blank Paper)" : ""}`;
    }

    const subId = randomUUID();
    const [inserted] = await withDbRetry(() =>
      db
        .insert(mainSubmissions)
        .values({
          id: subId,
          user_id: user.id,
          paper_id: mode === "classified" ? "classified" : paperId,
          paper_title: resolvedTitle,
          subject_code: paperCode,
          report_id: reportId,
          score,
          total_marks: totalMarks,
          status: "GRADED",
        })
        .returning()
    );

    // Also persist full report JSON in individual_submissions
    withDbRetry(() =>
      db.insert(individualSubmissions).values({
        id: subId,
        user_id: user.id,
        mode: mode === "classified" ? "classified" : mode === "blank" ? "blank" : "pastpaper",
        subject_code: paperCode,
        paper_id: mode === "classified" ? "classified" : paperId,
        paper_title: resolvedTitle,
        total_marks_awarded: score,
        total_marks_available: totalMarks || 75,
        percentage,
        grade,
        grade_boundaries_used: Boolean(reportData.grade_boundaries),
        report_data: reportData,
        status: "GRADED",
      })
    ).catch((e) => console.error("individual_submissions insert skipped:", e));

    const updatedUsers = await withDbRetry(() =>
      db
        .update(mainUsers)
        .set({
          credits: sql`GREATEST(${mainUsers.credits} - 1, 0)`,
          updated_at: new Date(),
        })
        .where(eq(mainUsers.id, user.id))
        .returning({ credits: mainUsers.credits })
    );

    return NextResponse.json({
      submission: inserted,
      report: reportData,
      credits: updatedUsers[0]?.credits ?? Math.max(0, (user.credits ?? 1) - 1),
    });
  } catch (err) {
    console.error("POST /api/workspace/grade error:", err);
    return NextResponse.json(
      { error: "Unexpected error while grading script." },
      { status: 500 }
    );
  }
}
