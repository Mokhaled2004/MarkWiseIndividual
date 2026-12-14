import { NextResponse } from "next/server";
import { readdir, readFile } from "fs/promises";
import path from "path";

const DATA_DIR = path.resolve(process.cwd(), "..", "AutoIGCSECorrector", "data");

async function findPaperImagesDir(paperId: string): Promise<string | null> {
  const target = paperId.trim().toLowerCase();
  try {
    const subjects = await readdir(DATA_DIR, { withFileTypes: true });
    for (const sub of subjects) {
      if (!sub.isDirectory()) continue;
      const subPath = path.join(DATA_DIR, sub.name);
      const children = await readdir(subPath, { withFileTypes: true });
      for (const ch of children) {
        if (!ch.isDirectory()) continue;
        const chPath = path.join(subPath, ch.name);
        if (ch.name.toLowerCase() === target) {
          return path.join(chPath, "images");
        }
        const grandChildren = await readdir(chPath, { withFileTypes: true }).catch(() => []);
        for (const gc of grandChildren) {
          if (gc.isDirectory() && gc.name.toLowerCase() === target) {
            return path.join(chPath, gc.name, "images");
          }
        }
      }
    }
  } catch {}
  return null;
}

function extractQNum(filename: string): number | null {
  const m = filename.match(/_Q0*(\d+)\.(?:jpg|jpeg|png|webp)$/i) || filename.match(/Q0*(\d+)\.(?:jpg|jpeg|png|webp)$/i);
  return m ? Number(m[1]) : null;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const paperId = (searchParams.get("paper_id") || "").trim();
  const listMode = searchParams.get("list") === "1";
  const qParam = searchParams.get("q");

  if (!paperId) {
    return NextResponse.json({ error: "paper_id is required" }, { status: 400 });
  }

  const imagesDir = await findPaperImagesDir(paperId);
  if (!imagesDir) {
    return listMode
      ? NextResponse.json({ paper_id: paperId, questions: [] })
      : NextResponse.json({ error: "Solution images not found" }, { status: 404 });
  }

  const files = (await readdir(imagesDir).catch(() => [])).filter((f) =>
    /\.(jpg|jpeg|png|webp)$/i.test(f)
  );

  if (listMode) {
    const qNums = Array.from(
      new Set(files.map(extractQNum).filter((n): n is number => n !== null))
    ).sort((a, b) => a - b);
    return NextResponse.json({ paper_id: paperId, questions: qNums });
  }

  const targetQ = Number(qParam);
  if (!Number.isFinite(targetQ)) {
    return NextResponse.json({ error: "Invalid question number" }, { status: 400 });
  }

  const match = files.find((f) => extractQNum(f) === targetQ);
  if (!match) {
    return NextResponse.json({ error: "Question solution image not found" }, { status: 404 });
  }

  const buf = await readFile(path.join(imagesDir, match));
  const ext = path.extname(match).toLowerCase();
  const contentType =
    ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";

  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=3600",
    },
  });
}
