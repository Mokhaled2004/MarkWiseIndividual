import { NextResponse } from "next/server";
import { platformSql } from "@/db/platform";

export interface WorkspacePaperItem {
  id: string;
  board: string;
  qualification: string;
  subjectCode: string;
  subjectTitle: string;
  paperNumber: number;
  session: string;
  variant: number;
  year: number;
  totalMarks: number;
  durationMinutes: number;
  status: string;
  questionsCount: number;
  questionNumbers: number[];
  paperTitle: string;
}

export async function GET() {
  try {
    const rows = await platformSql`
      SELECT
        p.id,
        p.board,
        p.qualification,
        p.subject_code,
        p.subject_title,
        p.paper_number,
        p.session,
        p.variant,
        p.year,
        p.total_marks,
        p.duration_minutes,
        p.status,
        COUNT(q.id)::int AS questions_count,
        COALESCE(
          ARRAY_AGG(q.number ORDER BY q.number ASC) FILTER (WHERE q.number IS NOT NULL),
          '{}'::int[]
        ) AS question_numbers
      FROM exam_papers p
      LEFT JOIN questions q ON q.paper_id = p.id
      GROUP BY
        p.id, p.board, p.qualification, p.subject_code, p.subject_title,
        p.paper_number, p.session, p.variant, p.year, p.total_marks,
        p.duration_minutes, p.status, p.created_at
      ORDER BY p.year DESC, p.subject_code ASC, p.paper_number ASC
    `;

    const papers: WorkspacePaperItem[] = rows.map((r) => {
      const subjectCode = String(r.subject_code || "");
      const subjectTitle = String(r.subject_title || subjectCode);
      const session = String(r.session || "");
      const year = Number(r.year || 2025);
      const paperNumber = Number(r.paper_number || 1);

      return {
        id: String(r.id),
        board: String(r.board || ""),
        qualification: String(r.qualification || ""),
        subjectCode,
        subjectTitle,
        paperNumber,
        session,
        variant: Number(r.variant || 1),
        year,
        totalMarks: Number(r.total_marks || 75),
        durationMinutes: Number(r.duration_minutes || 90),
        status: String(r.status || "INGESTED"),
        questionsCount: Number(r.questions_count || 0),
        questionNumbers: Array.isArray(r.question_numbers)
          ? r.question_numbers.map((n: unknown) => Number(n)).filter((n: number) => Number.isFinite(n))
          : [],
        paperTitle: `${subjectTitle} (${session} ${year}) Paper ${paperNumber}`,
      };
    });

    return NextResponse.json({ papers });
  } catch (err) {
    console.error("GET /api/workspace/papers error:", err);
    return NextResponse.json(
      { error: "Failed to load exam papers from platform database." },
      { status: 500 }
    );
  }
}
