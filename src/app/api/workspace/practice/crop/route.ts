import { NextResponse } from "next/server";
import { readdir, readFile } from "fs/promises";
import path from "path";

const DATA_DIR = path.resolve(process.cwd(), "..", "AutoIGCSECorrector", "data");

async function findSourceSubdirPath(paperId: string, sub: "qs" | "ms"): Promise<string | null> {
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
          return path.join(chPath, "source", sub);
        }
        const grandChildren = await readdir(chPath, { withFileTypes: true }).catch(() => []);
        for (const gc of grandChildren) {
          if (gc.isDirectory() && gc.name.toLowerCase() === target) {
            return path.join(chPath, gc.name, "source", sub);
          }
        }
      }
    }
  } catch {}
  return null;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const paperId = (searchParams.get("paper_id") || "").trim();
  const qNum = Number(searchParams.get("q"));
  const kind = searchParams.get("type") === "ms" ? "ms" : "qs";

  if (!paperId || !Number.isFinite(qNum)) {
    return NextResponse.json({ error: "paper_id and q are required" }, { status: 400 });
  }

  const dir = await findSourceSubdirPath(paperId, kind);
  if (!dir) {
    return NextResponse.json({ error: "Crop directory not found" }, { status: 404 });
  }

  const files = (await readdir(dir).catch(() => [])).filter((f) =>
    /\.(png|jpg|jpeg|webp)$/i.test(f)
  );
  const re = new RegExp(`(?:^|[_-])q?0*${qNum}(?:[_.-]|\\.)`, "i");
  const match = files.find((f) => re.test(f));
  if (!match) {
    return NextResponse.json({ error: "Question crop image not found" }, { status: 404 });
  }

  const buf = await readFile(path.join(dir, match));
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
