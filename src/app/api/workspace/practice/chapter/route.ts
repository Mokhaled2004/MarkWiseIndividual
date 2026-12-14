import { NextResponse } from "next/server";
import { readdir } from "fs/promises";
import path from "path";
import { platformSql } from "@/db/platform";

const DATA_DIR = path.resolve(process.cwd(), "..", "AutoIGCSECorrector", "data");

async function findSourceSubdir(paperId: string, sub: "qs" | "ms"): Promise<string[]> {
  const target = paperId.trim().toLowerCase();
  try {
    const subjects = await readdir(DATA_DIR, { withFileTypes: true });
    for (const s of subjects) {
      if (!s.isDirectory()) continue;
      const sPath = path.join(DATA_DIR, s.name);
      const children = await readdir(sPath, { withFileTypes: true });
      for (const ch of children) {
        if (!ch.isDirectory()) continue;
        const chPath = path.join(sPath, ch.name);
        if (ch.name.toLowerCase() === target) {
          return await readdir(path.join(chPath, "source", sub)).catch(() => []);
        }
        const grandChildren = await readdir(chPath, { withFileTypes: true }).catch(() => []);
        for (const gc of grandChildren) {
          if (gc.isDirectory() && gc.name.toLowerCase() === target) {
            return await readdir(path.join(chPath, gc.name, "source", sub)).catch(() => []);
          }
        }
      }
    }
  } catch {}
  return [];
}

function hasQuestionCrop(files: string[], qNum: number): boolean {
  const re = new RegExp(`(?:^|[_-])q?0*${qNum}(?:[_.-]|\\.)`, "i");
  return files.some((f) => /\.(png|jpg|jpeg|webp)$/i.test(f) && re.test(f));
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const chapter = (searchParams.get("chapter") || "").trim();
    const unitCode = (searchParams.get("unit_code") || "").trim().toUpperCase();

    if (!chapter) {
      return NextResponse.json({ error: "chapter is required" }, { status: 400 });
    }

    const pattern = `%${chapter}%`;
    const rows = unitCode
      ? await platformSql`
          SELECT
            q.id,
            q.paper_id,
            q.number AS question_number,
            q.chapter_title,
            q.total_marks,
            q.stem_md,
            p.unit_code,
            p.session,
            p.year,
            p.variant,
            p.paper_number
          FROM questions q
          INNER JOIN exam_papers p ON p.id = q.paper_id
          WHERE UPPER(COALESCE(p.status, '')) IN ('PUBLISHED', 'INGESTED')
            AND UPPER(COALESCE(p.unit_code, p.subject_code, '')) = ${unitCode}
            AND LOWER(COALESCE(q.chapter_title, '')) LIKE LOWER(${pattern})
          ORDER BY p.year DESC, p.session DESC, q.number ASC
          LIMIT 40
        `
      : await platformSql`
          SELECT
            q.id,
            q.paper_id,
            q.number AS question_number,
            q.chapter_title,
            q.total_marks,
            q.stem_md,
            p.unit_code,
            p.session,
            p.year,
            p.variant,
            p.paper_number
          FROM questions q
          INNER JOIN exam_papers p ON p.id = q.paper_id
          WHERE UPPER(COALESCE(p.status, '')) IN ('PUBLISHED', 'INGESTED')
            AND LOWER(COALESCE(q.chapter_title, '')) LIKE LOWER(${pattern})
          ORDER BY p.year DESC, p.session DESC, q.number ASC
          LIMIT 40
        `;

    // Check local source/qs and source/ms crops per unique paper_id
    const uniquePapers = Array.from(new Set(rows.map((r) => String(r.paper_id))));
    const qsCache = new Map<string, string[]>();
    const msCache = new Map<string, string[]>();
    await Promise.all(
      uniquePapers.map(async (pid) => {
        const [qsFiles, msFiles] = await Promise.all([
          findSourceSubdir(pid, "qs"),
          findSourceSubdir(pid, "ms"),
        ]);
        qsCache.set(pid, qsFiles);
        msCache.set(pid, msFiles);
      })
    );

    const items = rows.map((r) => {
      const pid = String(r.paper_id);
      const qNum = Number(r.question_number || 1);
      return {
        id: String(r.id),
        paper_id: pid,
        unit_code: String(r.unit_code || ""),
        session: String(r.session || ""),
        year: Number(r.year || 2025),
        variant: String(r.variant || "01"),
        paper_number: Number(r.paper_number || 1),
        question_number: qNum,
        chapter_title: String(r.chapter_title || chapter),
        total_marks: Number(r.total_marks || 0),
        stem_md: String(r.stem_md || ""),
        has_qs_crop: hasQuestionCrop(qsCache.get(pid) || [], qNum),
        has_ms_crop: hasQuestionCrop(msCache.get(pid) || [], qNum),
      };
    });

    return NextResponse.json({ chapter, count: items.length, questions: items });
  } catch (err) {
    console.error("GET /api/workspace/practice/chapter error:", err);
    return NextResponse.json({ error: "Failed to load chapter questions" }, { status: 500 });
  }
}
