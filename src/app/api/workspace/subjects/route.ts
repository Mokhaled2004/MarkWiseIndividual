import { NextResponse } from "next/server";
import { platformSql } from "@/db/platform";

const UNIT_SHORT_LABELS: Record<string, string> = {
  WST01: "S1",
  WST02: "S2",
  WMA11: "P1",
  WMA12: "P2",
  WMA13: "P3",
  WMA14: "P4",
  WME01: "M1",
  WME02: "M2",
};

export interface SubjectUnitItem {
  unitCode: string;
  label: string;
  papersCount: number;
}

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
  units: SubjectUnitItem[];
}

export async function GET() {
  try {
    const [subjectRows, paperAggRows, unitAggRows] = await Promise.all([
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
      platformSql`
        SELECT
          UPPER(subject_code) AS subject_code,
          UPPER(COALESCE(NULLIF(unit_code, ''), subject_code)) AS unit_code,
          COUNT(*)::int AS papers_count
        FROM exam_papers
        GROUP BY UPPER(subject_code), UPPER(COALESCE(NULLIF(unit_code, ''), subject_code))
        ORDER BY unit_code ASC
      `,
    ]);

    const unitsBySubject = new Map<string, SubjectUnitItem[]>();
    for (const u of unitAggRows) {
      const sCode = String(u.subject_code || "").toUpperCase();
      const uCode = String(u.unit_code || sCode).toUpperCase();
      const list = unitsBySubject.get(sCode) || [];
      list.push({
        unitCode: uCode,
        label: UNIT_SHORT_LABELS[uCode] || uCode,
        papersCount: Number(u.papers_count ?? 0),
      });
      unitsBySubject.set(sCode, list);
    }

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
        units: unitsBySubject.get(code) || [],
      });
    }

    for (const p of paperAggRows) {
      const code = String(p.code).toUpperCase();
      const existing = subjectMap.get(code);
      if (existing) {
        existing.papersCount = Number(p.papers_count ?? 0);
        if (existing.units.length === 0) {
          existing.units = unitsBySubject.get(code) || [];
        }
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
          units: unitsBySubject.get(code) || [],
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
