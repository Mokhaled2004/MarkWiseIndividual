import { NextResponse } from "next/server";
import { platformSql } from "@/db/platform";

export interface WorkspacePaperItem {
  id: string;
  board: string;
  qualification: string;
  subjectCode: string;
  unitCode: string;
  unitName: string;
  subjectTitle: string;
  paperNumber: number;
  session: string;
  variant: string;
  year: number;
  totalMarks: number;
  durationMinutes: number;
  status: string;
  questionsCount: number;
  questionNumbers: number[];
  gradeBoundaries: Record<string, number | null> | null;
  paperTitle: string;
}

const UNIT_NAME_MAP: Record<string, string> = {
  WST01: "Statistics 1",
  WST02: "Statistics 2",
  WST03: "Statistics 3",
  WMA11: "Pure Mathematics 1",
  WMA12: "Pure Mathematics 2",
  WMA13: "Pure Mathematics 3",
  WMA14: "Pure Mathematics 4",
  WME01: "Mechanics 1",
  WME02: "Mechanics 2",
  WME03: "Mechanics 3",
  WDM11: "Decision Mathematics 1",
};

function cleanBaseSubjectTitle(rawTitle: string, fallbackCode: string): string {
  const cleaned = rawTitle
    .replace(/\s*\([A-Za-z]+\s+20\d{2}\)\s*Paper\s*\d+\s*/gi, " ")
    .replace(/\s*\([A-Z0-9]+\)\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || fallbackCode;
}

export async function GET() {
  try {
    const rows = await platformSql`
      SELECT
        p.id,
        p.board,
        p.qualification,
        p.subject_code,
        p.unit_code,
        p.subject_title,
        p.paper_number,
        p.session,
        p.variant,
        p.year,
        p.total_marks,
        p.duration_minutes,
        p.status,
        p.grade_boundaries,
        COUNT(q.id)::int AS questions_count,
        COALESCE(
          ARRAY_AGG(q.number ORDER BY q.number ASC) FILTER (WHERE q.number IS NOT NULL),
          '{}'::int[]
        ) AS question_numbers
      FROM exam_papers p
      LEFT JOIN questions q ON q.paper_id = p.id
      WHERE UPPER(COALESCE(p.status, '')) = 'PUBLISHED'
      GROUP BY
        p.id, p.board, p.qualification, p.subject_code, p.unit_code, p.subject_title,
        p.paper_number, p.session, p.variant, p.year, p.total_marks,
        p.duration_minutes, p.status, p.grade_boundaries, p.created_at
      ORDER BY p.year DESC, p.session DESC, p.unit_code ASC, p.paper_number ASC, p.variant ASC
    `;

    const papers: WorkspacePaperItem[] = rows.map((r) => {
      const subjectCode = String(r.subject_code || "").toUpperCase();
      const rawUnit = String(r.unit_code || subjectCode || "").toUpperCase();
      const unitCode = rawUnit || subjectCode;
      const baseTitle = cleanBaseSubjectTitle(String(r.subject_title || unitCode), unitCode);
      const unitName = UNIT_NAME_MAP[unitCode] || baseTitle;
      const session = String(r.session || "").trim();
      const year = Number(r.year || 2025);
      const paperNumber = Number(r.paper_number || 1);
      const variant = String(r.variant ?? "01").trim() || "01";
      const showVariant = variant !== "01" && variant !== "1";
      const variantSuffix = showVariant ? ` (${variant})` : "";

      return {
        id: String(r.id),
        board: String(r.board || ""),
        qualification: String(r.qualification || ""),
        subjectCode,
        unitCode,
        unitName,
        subjectTitle: unitName,
        paperNumber,
        session,
        variant,
        year,
        totalMarks: Number(r.total_marks || 75),
        durationMinutes: Number(r.duration_minutes || 90),
        status: String(r.status || "PUBLISHED"),
        questionsCount: Number(r.questions_count || 0),
        questionNumbers: Array.isArray(r.question_numbers)
          ? r.question_numbers.map((n: unknown) => Number(n)).filter((n: number) => Number.isFinite(n))
          : [],
        gradeBoundaries:
          r.grade_boundaries && typeof r.grade_boundaries === "object"
            ? (r.grade_boundaries as Record<string, number | null>)
            : null,
        paperTitle: `${unitCode} · ${unitName} — ${session} ${year}, Paper ${paperNumber}${variantSuffix}`,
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
