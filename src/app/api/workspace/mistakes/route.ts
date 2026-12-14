import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { asc, eq, sql } from "drizzle-orm";
import { db, withDbRetry } from "@/db";
import { platformSql } from "@/db/platform";
import { individualSubmissions } from "@/db/schema";
import { AUTH_COOKIE_NAME, verifyAuthToken } from "@/lib/auth";
import {
  categorizeMistakeText,
  type MistakeTimelinePoint,
  type TrackedMistake,
} from "@/lib/mistakeCategorizer";
import {
  formatChapterLabel,
  resolveSyllabusTopicName,
  type SyllabusLookupMaps,
  type SyllabusSpecEntry,
} from "@/lib/syllabus-lookup";

function formatMarkBadge(rawCode: string, awarded: boolean): string {
  const cleaned = String(rawCode || "M1").trim().replace(/^[+xX✓✗]\s*/, "");
  const m = cleaned.match(/^([a-zA-Z]+)\s*(\d*)\s*(.*)$/);
  if (!m) return awarded ? cleaned || "M1" : "M0";
  const letters = m[1];
  const digits = m[2] || "1";
  const qualifier = (m[3] || "").replace(/\s+/g, "");
  return awarded ? `${letters}${digits}${qualifier}` : `${letters}0`;
}

function stripLatexForNote(text: string): string {
  return String(text || "")
    .replace(/\$/g, "")
    .replace(/\\frac\s*\{([^}]*)\}\s*\{([^}]*)\}/g, "($1/$2)")
    .replace(/\\(?:text|mathrm|mathbf|mathit)\s*\{([^}]*)\}/g, "$1")
    .replace(/\\times/g, "×")
    .replace(/\\div/g, "÷")
    .replace(/\\cap/g, "∩")
    .replace(/\\cup/g, "∪")
    .replace(/\\le(?:q)?/g, "≤")
    .replace(/\\ge(?:q)?/g, "≥")
    .replace(/\\approx/g, "≈")
    .replace(/\\sum/g, "Σ")
    .replace(/\\[,;!]/g, " ")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function buildAnnotationReason(
  mps: ReturnType<typeof normalizeMarkPoints>,
  fallbackFeedback: string
): string {
  if (mps && mps.length > 0) {
    const allBlank = mps.every(
      (mp) =>
        !mp.awarded &&
        /no\s+handwritten\s+work|not\s+attempted/i.test(mp.reason)
    );
    if (allBlank) {
      const codes = mps.map((mp) => mp.badge).join(" ");
      return `No relevant working was shown, so ${codes}.`;
    }
    const items = mps
      .map((mp) => {
        const cleanReason = stripLatexForNote(mp.reason).replace(/\.$/, "");
        return cleanReason ? `${mp.badge} – ${cleanReason}.` : `${mp.badge}.`;
      })
      .filter(Boolean);
    if (items.length > 0) return items.join(" ");
  }
  return stripLatexForNote(fallbackFeedback);
}

function normalizeMarkPoints(raw: unknown) {
  if (!Array.isArray(raw)) return undefined;
  const pts = raw
    .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === "object"))
    .map((m) => {
      const code = String(m.code || "M1").trim();
      const awarded = Boolean(m.awarded);
      return {
        code,
        badge: formatMarkBadge(code, awarded),
        awarded,
        reason: String(m.reason || "").trim(),
      };
    });
  return pts.length > 0 ? pts : undefined;
}

async function ensureResolutionsTable() {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS individual_mistake_resolutions (
      mistake_key VARCHAR(255) PRIMARY KEY,
      user_id VARCHAR(100) NOT NULL,
      resolved BOOLEAN NOT NULL DEFAULT true,
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `);
}

export interface SyllabusTreeNode {
  subjectCode: string;
  chapterNumber: string;
  chapterLabel: string;
  subsections: Array<{ specRef: string; subNumber: string; title: string }>;
}

async function loadPlatformSyllabusMaps(): Promise<
  (SyllabusLookupMaps & { chaptersTree: SyllabusTreeNode[] }) | null
> {
  try {
    const rows = (await platformSql`
      SELECT subject_code, chapter_number, chapter_title, topics FROM syllabus_chapters
    `) as Array<{
      subject_code: string;
      chapter_number: string;
      chapter_title: string;
      topics: Array<{ spec_ref?: string; point?: string }> | null;
    }>;

    const specMap: Record<string, SyllabusSpecEntry> = {};
    const chapterMap: Record<string, string> = {};
    const chaptersTree: SyllabusTreeNode[] = [];
    for (const row of rows) {
      const unit = String(row.subject_code || "").trim().toUpperCase();
      const chNum = String(row.chapter_number || "").trim();
      const chDigits = chNum.match(/\d+/)?.[0] || chNum;
      const chTitle = String(row.chapter_title || "").trim();
      const formatted = formatChapterLabel(chDigits, chTitle);
      if (unit && chDigits && chTitle) {
        chapterMap[`${unit}:${chDigits}`] = formatted;
      }
      const subsections: Array<{ specRef: string; subNumber: string; title: string }> = [];
      for (const t of Array.isArray(row.topics) ? row.topics : []) {
        const ref = String(t?.spec_ref || "").trim().toUpperCase();
        const pt = String(t?.point || "").trim();
        if (ref && (pt || chTitle)) {
          specMap[ref] = { chapter: formatted, point: pt };
          const subNumber = ref.match(/:(\d+\.\d+)$/)?.[1] || "";
          const title = subNumber && pt ? `${subNumber}: ${pt}` : pt || ref;
          subsections.push({ specRef: ref, subNumber, title });
        }
      }
      subsections.sort((a, b) =>
        (a.subNumber || a.title).localeCompare(b.subNumber || b.title, undefined, { numeric: true })
      );
      if (unit && chDigits) {
        chaptersTree.push({
          subjectCode: unit,
          chapterNumber: chDigits,
          chapterLabel: formatted,
          subsections,
        });
      }
    }
    chaptersTree.sort((a, b) => {
      const s = a.subjectCode.localeCompare(b.subjectCode);
      if (s !== 0) return s;
      return a.chapterNumber.localeCompare(b.chapterNumber, undefined, { numeric: true });
    });
    return { specMap, chapterMap, chaptersTree };
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const verified = verifyAuthToken(token);
    if (!verified) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureResolutionsTable();

    const [rows, subUnitsRes, paperUnitsRes, resResult, syllabusMaps] = await Promise.all([
      withDbRetry(() =>
        db
          .select()
          .from(individualSubmissions)
          .where(eq(individualSubmissions.user_id, verified.sub))
          .orderBy(asc(individualSubmissions.created_at))
      ),
      db.execute(
        sql`SELECT id, unit_code FROM individual_submissions WHERE user_id = ${verified.sub}`
      ).catch(() => ({ rows: [] })),
      (platformSql`SELECT id, subject_code, unit_code FROM exam_papers` as unknown as Promise<
        Array<{ id: string; subject_code: string | null; unit_code: string | null }>
      >).catch(() => []),
      db.execute(
        sql`SELECT mistake_key, resolved FROM individual_mistake_resolutions WHERE user_id = ${verified.sub}`
      ),
      loadPlatformSyllabusMaps(),
    ]);

    const subUnitMap = new Map<string, string>();
    const subUnitRows = ((subUnitsRes as unknown as { rows?: Array<Record<string, unknown>> })?.rows || []) as Array<
      Record<string, unknown>
    >;
    for (const r of subUnitRows) {
      if (r.id && r.unit_code) subUnitMap.set(String(r.id), String(r.unit_code).trim().toUpperCase());
    }
    const paperMetaMap = new Map<string, { subjectCode: string; unitCode: string }>();
    for (const p of Array.isArray(paperUnitsRes) ? paperUnitsRes : []) {
      paperMetaMap.set(String(p.id), {
        subjectCode: String(p.subject_code || "").trim().toUpperCase(),
        unitCode: String(p.unit_code || "").trim().toUpperCase(),
      });
    }

    const resolvedKeys = new Set<string>();
    const resRows = ((resResult as unknown as { rows?: Array<Record<string, unknown>> })?.rows || []) as Array<
      Record<string, unknown>
    >;
    for (const r of resRows) {
      if (r.resolved && r.mistake_key) resolvedKeys.add(String(r.mistake_key));
    }

    const rawMistakes: TrackedMistake[] = [];
    const timeline: MistakeTimelinePoint[] = [];

    for (const row of rows) {
      const rep = (row.report_data || {}) as Record<string, any>;
      const questions: any[] = Array.isArray(rep.questions) ? rep.questions : [];
      if (questions.length === 0) continue;

      const paperTitle = String(rep.paper_title || row.paper_title || "Assessment");
      const assignmentType = String(row.mode || "pastpaper").toLowerCase();
      const paperMeta = paperMetaMap.get(String(row.paper_id));
      const subjectCode = String(
        row.subject_code || paperMeta?.subjectCode || rep.subject_code || "YMA01"
      ).trim().toUpperCase();
      const unitCode = String(
        subUnitMap.get(String(row.id)) ||
          paperMeta?.unitCode ||
          rep.unit_code ||
          (rep.paper_code && String(rep.paper_code).toUpperCase() !== subjectCode ? rep.paper_code : "") ||
          String(row.paper_id || "").match(/^([A-Z]{3}\d{2})/i)?.[1] ||
          subjectCode
      ).trim().toUpperCase();
      const studentName = String(rep.student_name || "Me");
      const ts = row.created_at ? new Date(row.created_at).getTime() : Date.now();
      const detectedAt = row.created_at
        ? new Date(row.created_at).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : "";

      let subMarksLost = 0;
      let subMistakeCount = 0;

      questions.forEach((q, qIdx) => {
        const isAuto = q.grading !== undefined || q.paper_info !== undefined;
        if (isAuto && q.matched === false) return;

        const qNum = isAuto
          ? Number(q.paper_info?.question_number ?? qIdx + 1)
          : Number(q.question_number ?? qIdx + 1);
        const rawUnitTitle = isAuto
          ? String(q.paper_info?.chapter_title || "General Topic")
          : String(q.chapter_title || "General Topic");
        const unitTitle = resolveSyllabusTopicName(rawUnitTitle, unitCode, syllabusMaps) || "General Topic";

        const parts: any[] = isAuto
          ? Array.isArray(q.grading?.parts_grading)
            ? q.grading.parts_grading
            : []
          : Array.isArray(q.parts)
          ? q.parts
          : [];

        if (parts.length > 0) {
          parts.forEach((pt, pIdx) => {
            const avail = Number(pt.marks_available ?? pt.marks ?? 0);
            const awarded = Number(pt.marks_awarded ?? 0);
            const lost = Math.max(0, avail - awarded);
            if (lost <= 0) return;

            const partLabel = String(pt.part_label ?? String.fromCharCode(97 + pIdx));
            const reason =
              pt.feedback ||
              pt.comment ||
              (isAuto ? q.grading?.question_feedback : q.examiner_feedback) ||
              "Marks deducted during grading.";
            const ans = String(pt.student_answer_detected || "");
            const work = String(pt.working_summary || "");
            const mps = normalizeMarkPoints(pt.mark_points_awarded);
            const annotationReason = buildAnnotationReason(mps, String(reason));
            const cat = categorizeMistakeText(`${annotationReason} ${ans} ${work}`);

            subMarksLost += lost;
            subMistakeCount += 1;

            rawMistakes.push({
              id: `${row.id}-q${qNum}-p${partLabel}`,
              status: "MONITORED",
              category: cat.category,
              categoryLabel: cat.label,
              subjectCode,
              unitCode,
              studentName,
              paperTitle,
              assignmentType,
              assignmentId: row.paper_id,
              assignmentTitle: row.paper_title,
              questionNumber: qNum,
              partLabel,
              unitTitle,
              marksLost: lost,
              marksAvailable: avail,
              marksAwarded: awarded,
              studentAnswer: ans || "Not detected",
              workingSummary: work || "No working transcription recorded.",
              examinerReason: annotationReason,
              goldenRule: String(pt.golden_rule || pt.goldenRule || "").trim(),
              markPoints: mps,
              detectedAt,
              timestamp: ts,
              submissionId: row.id,
              occurrenceCount: 1,
              actionRequired: cat.actionRequired,
              actionPlan: cat.actionPlan,
            });
          });
        } else {
          const avail = isAuto
            ? Number(q.grading?.total_marks_available ?? q.paper_info?.total_marks ?? 0)
            : Number(q.total_marks ?? 0);
          const awarded = isAuto
            ? Number(q.grading?.student_marks_awarded ?? 0)
            : Number(q.marks_awarded ?? 0);
          const lost = Math.max(0, avail - awarded);
          if (lost <= 0) return;

          const reason =
            (isAuto ? q.grading?.question_feedback : q.examiner_feedback) ||
            "Marks deducted on question.";
          const cat = categorizeMistakeText(reason);

          subMarksLost += lost;
          subMistakeCount += 1;

          rawMistakes.push({
            id: `${row.id}-q${qNum}`,
            status: "MONITORED",
            category: cat.category,
            categoryLabel: cat.label,
            subjectCode,
            unitCode,
            studentName,
            paperTitle,
            assignmentType,
            assignmentId: row.paper_id,
            assignmentTitle: row.paper_title,
            questionNumber: qNum,
            partLabel: "all",
            unitTitle,
            marksLost: lost,
            marksAvailable: avail,
            marksAwarded: awarded,
            studentAnswer: "See marked script",
            workingSummary: "Question-level assessment.",
            examinerReason: String(reason),
            goldenRule: String(q.golden_rule || q.grading?.golden_rule || "").trim(),
            detectedAt,
            timestamp: ts,
            submissionId: row.id,
            occurrenceCount: 1,
            actionRequired: cat.actionRequired,
            actionPlan: cat.actionPlan,
          });
        }
      });

      timeline.push({
        assignmentId: row.paper_id,
        submissionId: row.id,
        studentName,
        paperTitle,
        assignmentType,
        date: detectedAt,
        timestamp: ts,
        marksLost: subMarksLost,
        mistakeCount: subMistakeCount,
      });
    }

    const catCount = new Map<string, number>();
    for (const m of rawMistakes) {
      catCount.set(m.category, (catCount.get(m.category) || 0) + 1);
    }

    const mistakes = rawMistakes
      .map((m) => {
        const occ = catCount.get(m.category) || 1;
        const status: TrackedMistake["status"] = resolvedKeys.has(m.id)
          ? "CONQUERED"
          : occ >= 2
          ? "REPEATED"
          : "MONITORED";
        return { ...m, occurrenceCount: occ, status };
      })
      .sort((a, b) => b.timestamp - a.timestamp);

    return NextResponse.json({
      mistakes,
      timeline,
      syllabusTree: syllabusMaps?.chaptersTree || [],
      stats: {
        totalMistakes: mistakes.length,
        repeatedCount: mistakes.filter((m) => m.status === "REPEATED").length,
        conqueredCount: mistakes.filter((m) => m.status === "CONQUERED").length,
        monitoredCount: mistakes.filter((m) => m.status === "MONITORED").length,
        totalMarksLost: mistakes.reduce((acc, m) => acc + m.marksLost, 0),
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load mistake bank." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const verified = verifyAuthToken(token);
    if (!verified) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const mistakeKey = String(body?.mistakeKey || "").trim();
    const resolved = Boolean(body?.resolved);
    if (!mistakeKey) {
      return NextResponse.json({ error: "mistakeKey is required" }, { status: 400 });
    }

    await ensureResolutionsTable();
    await db.execute(sql`
      INSERT INTO individual_mistake_resolutions (mistake_key, user_id, resolved, updated_at)
      VALUES (${mistakeKey}, ${verified.sub}, ${resolved}, NOW())
      ON CONFLICT (mistake_key)
      DO UPDATE SET resolved = ${resolved}, updated_at = NOW()
    `);

    return NextResponse.json({ ok: true, mistakeKey, resolved });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update mistake status." },
      { status: 500 }
    );
  }
}
