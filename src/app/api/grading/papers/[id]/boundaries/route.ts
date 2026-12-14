import { NextResponse } from "next/server";
import { platformSql } from "@/db/platform";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const paperId = decodeURIComponent(id || "").trim();
    if (!paperId) {
      return NextResponse.json({ error: "paper id is required" }, { status: 400 });
    }

    const rows = await platformSql`
      SELECT id, unit_code, subject_title, session, year, variant, total_marks, grade_boundaries
      FROM exam_papers
      WHERE id = ${paperId}
      LIMIT 1
    `;
    if (rows.length === 0) {
      return NextResponse.json({ error: "Paper not found" }, { status: 404 });
    }

    const row = rows[0];
    const gb =
      row.grade_boundaries && typeof row.grade_boundaries === "object"
        ? row.grade_boundaries
        : null;

    return NextResponse.json({
      paper_id: String(row.id),
      unit_code: row.unit_code ? String(row.unit_code) : null,
      subject_title: row.subject_title ? String(row.subject_title) : null,
      session: row.session ? String(row.session) : null,
      year: row.year ? Number(row.year) : null,
      variant: row.variant ? String(row.variant) : null,
      total_marks: Number(row.total_marks || (gb as any)?.max_mark || 75),
      grade_boundaries: gb,
    });
  } catch {
    return NextResponse.json({ error: "Failed to load grade boundaries" }, { status: 500 });
  }
}
