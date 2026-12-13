import { NextResponse } from "next/server";
import { platformSql } from "@/db/platform";

export interface SupportedSubjectItem {
  id: string;
  code: string;
  name: string;
  board: string;
  qualification: string;
  totalMarks: number;
  durationMinutes: number;
  description: string;
  papersCount: number;
}

export async function GET() {
  try {
    const [subjectRows, paperAggRows] = await Promise.all([
      platformSql`
        SELECT
          id,
          code,
          name,
          board,
          qualification,
          total_marks,
          duration_minutes,
          description
        FROM curriculum_subjects
        ORDER BY created_at ASC
      `,
      platformSql`
        SELECT
          UPPER(subject_code) AS code,
          MAX(subject_title) AS name,
          MAX(board) AS board,
          MAX(qualification) AS qualification,
          MAX(total_marks) AS total_marks,
          MAX(duration_minutes) AS duration_minutes,
          COUNT(*)::int AS papers_count
        FROM exam_papers
        GROUP BY UPPER(subject_code)
      `,
    ]);

    const subjectMap = new Map<string, SupportedSubjectItem>();

    for (const r of subjectRows) {
      const code = String(r.code).toUpperCase();
      subjectMap.set(code, {
        id: String(r.id),
        code,
        name: String(r.name),
        board: String(r.board),
        qualification: String(r.qualification),
        totalMarks: Number(r.total_marks ?? 75),
        durationMinutes: Number(r.duration_minutes ?? 90),
        description: String(r.description ?? ""),
        papersCount: 0,
      });
    }

    for (const p of paperAggRows) {
      const code = String(p.code).toUpperCase();
      const existing = subjectMap.get(code);
      if (existing) {
        existing.papersCount = Number(p.papers_count ?? 0);
      } else {
        subjectMap.set(code, {
          id: `sub-${code.toLowerCase()}`,
          code,
          name: String(p.name || code),
          board: String(p.board || "Cambridge (CAIE)"),
          qualification: String(p.qualification || "IGCSE"),
          totalMarks: Number(p.total_marks ?? 75),
          durationMinutes: Number(p.duration_minutes ?? 90),
          description: "",
          papersCount: Number(p.papers_count ?? 0),
        });
      }
    }

    return NextResponse.json({ subjects: Array.from(subjectMap.values()) });
  } catch (err) {
    console.error("GET /api/workspace/subjects error:", err);
    return NextResponse.json(
      { error: "Failed to load supported subjects from platform database." },
      { status: 500 }
    );
  }
}
