import crypto from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, PDFName, PDFArray, StandardFonts, rgb } from "pdf-lib";
import { platformSql } from "@/db/platform";

const DATA_DIR = path.resolve(process.cwd(), "..", "AutoIGCSECorrector", "data");

export interface MatchedQuestionRow {
  id: string;
  paper_id: string;
  unit_code: string;
  session: string;
  year: number;
  variant: string;
  paper_number: number;
  question_number: number;
  chapter_title: string;
  total_marks: number;
}

/**
 * Resolves all spec_refs / topic tags in Neon `syllabus_chapters` that match
 * a human-readable chapter or subsection name (e.g. "Probability" -> ["WST01:3", "WST01:3.1", ...]).
 */
async function resolveMatchingTopicKeys(chapter: string, unitCode?: string): Promise<string[]> {
  const keys = new Set<string>([chapter.trim().toLowerCase()]);
  const unit = (unitCode || "").trim().toUpperCase();

  try {
    const rows = (unit
      ? await platformSql`
          SELECT subject_code, chapter_number, chapter_title, topics
          FROM syllabus_chapters
          WHERE UPPER(subject_code) = ${unit}
        `
      : await platformSql`
          SELECT subject_code, chapter_number, chapter_title, topics
          FROM syllabus_chapters
        `) as Array<{
      subject_code: string;
      chapter_number: string;
      chapter_title: string;
      topics: Array<{ spec_ref?: string; point?: string }> | null;
    }>;

    const needle = chapter.trim().toLowerCase();
    for (const row of rows) {
      const chTitle = String(row.chapter_title || "").trim().toLowerCase();
      const chMatch = chTitle.includes(needle) || needle.includes(chTitle);
      const topics = Array.isArray(row.topics) ? row.topics : [];
      for (const t of topics) {
        const ref = String(t?.spec_ref || "").trim().toLowerCase();
        const pt = String(t?.point || "").trim().toLowerCase();
        if (!ref) continue;
        if (chMatch || (pt && (pt.includes(needle) || needle.includes(pt))) || ref === needle) {
          keys.add(ref);
        }
      }
    }
  } catch {
    // Non-fatal if syllabus_chapters table is unavailable
  }

  return Array.from(keys).filter(Boolean);
}

async function findLocalQsPdf(paperId: string, qNum: number): Promise<Buffer | null> {
  const target = paperId.trim().toLowerCase();
  const qRe = new RegExp(`(?:^|[_-])q0*${qNum}(?:[_.-]|\\.pdf$)`, "i");

  const checkDir = async (qsDir: string): Promise<Buffer | null> => {
    const files = await readdir(qsDir).catch(() => []);
    const pdfs = files.filter((f) => f.toLowerCase().endsWith(".pdf"));
    const match = pdfs.find((f) => qRe.test(f));
    if (!match) return null;
    return await readFile(path.join(qsDir, match)).catch(() => null);
  };

  try {
    const subjects = await readdir(DATA_DIR, { withFileTypes: true });
    for (const s of subjects) {
      if (!s.isDirectory()) continue;
      const sPath = path.join(DATA_DIR, s.name);
      const children = await readdir(sPath, { withFileTypes: true }).catch(() => []);
      for (const ch of children) {
        if (!ch.isDirectory()) continue;
        const chPath = path.join(sPath, ch.name);
        if (ch.name.toLowerCase() === target) {
          const hit = await checkDir(path.join(chPath, "source", "qs"));
          if (hit) return hit;
        }
        const grandChildren = await readdir(chPath, { withFileTypes: true }).catch(() => []);
        for (const gc of grandChildren) {
          if (gc.isDirectory() && gc.name.toLowerCase() === target) {
            const hit = await checkDir(path.join(chPath, gc.name, "source", "qs"));
            if (hit) return hit;
          }
        }
      }
    }
  } catch {
    // Local data dir not present in cloud deployment
  }
  return null;
}

function signB2DataGet(objectKey: string): { url: string; headers: Record<string, string> } | null {
  const endpoint = (process.env.B2_DATA_ENDPOINT || "").trim().replace(/\/+$/, "");
  const region = (process.env.B2_DATA_REGION || "eu-central-003").trim();
  const bucket = (process.env.B2_DATA_BUCKET || "").trim();
  const keyId = (process.env.B2_DATA_KEY_ID || "").trim();
  const appKey = (process.env.B2_DATA_APP_KEY || "").trim();
  if (!endpoint || !bucket || !keyId || !appKey) return null;

  const parsed = new URL(endpoint);
  const encodedKey = objectKey
    .replace(/^\/+/, "")
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  const canonicalUri = `/${encodeURIComponent(bucket)}/${encodedKey}`;
  const url = `${endpoint}${canonicalUri}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = crypto.createHash("sha256").update("").digest("hex");

  const canonicalHeaders = `host:${parsed.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = ["GET", canonicalUri, "", canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const scope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    crypto.createHash("sha256").update(canonicalRequest).digest("hex"),
  ].join("\n");

  const hmac = (key: Buffer | string, data: string) =>
    crypto.createHmac("sha256", key).update(data).digest();
  const kDate = hmac(`AWS4${appKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(stringToSign).digest("hex");

  return {
    url,
    headers: {
      "x-amz-date": amzDate,
      "x-amz-content-sha256": payloadHash,
      Authorization: `AWS4-HMAC-SHA256 Credential=${keyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
  };
}

async function findB2QsPdf(paperId: string, unitCode: string, qNum: number): Promise<Buffer | null> {
  const qPad = String(qNum).padStart(2, "0");
  const filename = `${paperId}_Q${qPad}.pdf`;
  const candidates = [
    `IAL_Mathematics_YMA01/${unitCode}_S1/${paperId}/source/qs/${filename}`,
    `IAL_Mathematics_YMA01/${unitCode}/${paperId}/source/qs/${filename}`,
    `${unitCode}/${paperId}/source/qs/${filename}`,
  ];

  for (const key of candidates) {
    const signed = signB2DataGet(key);
    if (!signed) return null;
    try {
      const res = await fetch(signed.url, { headers: signed.headers, cache: "no-store" });
      if (res.ok) {
        return Buffer.from(await res.arrayBuffer());
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

export async function findQuestionPdfBytes(
  paperId: string,
  unitCode: string,
  qNum: number
): Promise<Buffer | null> {
  const local = await findLocalQsPdf(paperId, qNum);
  if (local) return local;
  return await findB2QsPdf(paperId, unitCode, qNum);
}

export async function queryCategorizedQuestions(
  chapter: string,
  unitCode?: string
): Promise<MatchedQuestionRow[]> {
  const keys = await resolveMatchingTopicKeys(chapter, unitCode);
  const unit = (unitCode || "").trim().toUpperCase();

  const rows = (unit
    ? await platformSql`
        SELECT
          q.id,
          q.paper_id,
          q.number AS question_number,
          q.chapter_title,
          q.total_marks,
          p.unit_code,
          p.session,
          p.year,
          p.variant,
          p.paper_number
        FROM questions q
        INNER JOIN exam_papers p ON p.id = q.paper_id
        WHERE UPPER(COALESCE(p.status, '')) IN ('PUBLISHED', 'INGESTED')
          AND UPPER(COALESCE(p.unit_code, p.subject_code, '')) = ${unit}
        ORDER BY p.year DESC, p.session DESC, q.number ASC
      `
    : await platformSql`
        SELECT
          q.id,
          q.paper_id,
          q.number AS question_number,
          q.chapter_title,
          q.total_marks,
          p.unit_code,
          p.session,
          p.year,
          p.variant,
          p.paper_number
        FROM questions q
        INNER JOIN exam_papers p ON p.id = q.paper_id
        WHERE UPPER(COALESCE(p.status, '')) IN ('PUBLISHED', 'INGESTED')
        ORDER BY p.year DESC, p.session DESC, q.number ASC
      `) as Array<Record<string, unknown>>;

  return rows
    .filter((r) => {
      const ch = String(r.chapter_title || "").trim().toLowerCase();
      if (!ch) return false;
      return keys.some((k) => ch === k || ch.includes(k) || k.includes(ch));
    })
    .map((r) => ({
      id: String(r.id),
      paper_id: String(r.paper_id),
      unit_code: String(r.unit_code || ""),
      session: String(r.session || ""),
      year: Number(r.year || 2025),
      variant: String(r.variant || "01"),
      paper_number: Number(r.paper_number || 1),
      question_number: Number(r.question_number || 1),
      chapter_title: String(r.chapter_title || chapter),
      total_marks: Number(r.total_marks || 0),
    }));
}

export async function buildChapterPracticeBookletPdf(
  chapter: string,
  unitCode?: string
): Promise<{ pdfBytes: Uint8Array; includedCount: number; totalMatched: number }> {
  const matched = await queryCategorizedQuestions(chapter, unitCode);

  const loadedDocs: Array<{ row: MatchedQuestionRow; src: PDFDocument; pageCount: number }> = [];
  for (const row of matched) {
    const buf = await findQuestionPdfBytes(row.paper_id, row.unit_code, row.question_number);
    if (!buf || buf.length === 0) continue;
    try {
      const src = await PDFDocument.load(buf);
      const pageCount = src.getPageCount();
      if (pageCount > 0) {
        loadedDocs.push({ row, src, pageCount });
      }
    } catch {
      // Skip malformed PDF
    }
  }

  const merged = await PDFDocument.create();
  const fontBold = await merged.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await merged.embedFont(StandardFonts.Helvetica);

  // Compute exact index page count before rendering so page numbers are 100% accurate
  const FIRST_PAGE_ROWS = Math.floor((684 - 52) / 20) + 1; // 32 rows
  const EXTRA_PAGE_ROWS = Math.floor((795 - 52) / 20) + 1; // 38 rows
  const indexPageCount =
    1 + (loadedDocs.length > FIRST_PAGE_ROWS ? Math.ceil((loadedDocs.length - FIRST_PAGE_ROWS) / EXTRA_PAGE_ROWS) : 0);

  let nextQuestionPage = indexPageCount + 1;
  const indexedEntries = loadedDocs.map((item) => {
    const startPage = nextQuestionPage;
    nextQuestionPage += item.pageCount;
    return { ...item, startPage };
  });

  // Cover page
  const cover = merged.addPage([595.28, 841.89]);
  cover.drawRectangle({ x: 0, y: 0, width: 595.28, height: 841.89, color: rgb(1, 1, 1) });
  cover.drawRectangle({ x: 0, y: 745, width: 595.28, height: 96.89, color: rgb(0.149, 0.098, 0.18) });

  // Stamp white MarkWise logo on the dark banner
  try {
    const logoBytes = await readFile(path.resolve(process.cwd(), "public", "logo-white.png"));
    const logoImg = await merged.embedPng(logoBytes);
    const logoH = 48;
    const logoW = (logoImg.width / logoImg.height) * logoH;
    cover.drawImage(logoImg, {
      x: 595.28 - 40 - logoW,
      y: 745 + (96.89 - logoH) / 2,
      width: logoW,
      height: logoH,
    });
  } catch {
    // Non-fatal if logo asset is missing
  }

  cover.drawText("MarkWise Revision Practice Booklet", {
    x: 40,
    y: 800,
    size: 20,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  cover.drawText(`${unitCode ? `${unitCode} · ` : ""}${chapter}`, {
    x: 40,
    y: 774,
    size: 12,
    font: fontReg,
    color: rgb(1, 0.85, 0.65),
  });

  const totalMarks = indexedEntries.reduce((acc, it) => acc + it.row.total_marks, 0);
  const totalPages = nextQuestionPage - 1;
  cover.drawText(
    `${indexedEntries.length} Past-Paper Question${indexedEntries.length === 1 ? "" : "s"} · ${totalMarks} Total Marks · ${totalPages} Pages`,
    {
      x: 40,
      y: 716,
      size: 11,
      font: fontBold,
      color: rgb(0.15, 0.1, 0.18),
    }
  );
  cover.drawText("INDEX", {
    x: 44,
    y: 699,
    size: 8.5,
    font: fontBold,
    color: rgb(0.45, 0.45, 0.52),
  });
  cover.drawText("PAGE", {
    x: 522,
    y: 699,
    size: 8.5,
    font: fontBold,
    color: rgb(0.45, 0.45, 0.52),
  });

  const indexRowsMeta: Array<{
    page: ReturnType<typeof merged.addPage>;
    y: number;
    startPage: number;
  }> = [];

  let indexPage = cover;
  let y = 684;
  indexedEntries.forEach(({ row, pageCount, startPage }, idx) => {
    if (y < 52) {
      indexPage = merged.addPage([595.28, 841.89]);
      indexPage.drawRectangle({ x: 0, y: 0, width: 595.28, height: 841.89, color: rgb(1, 1, 1) });
      y = 795;
    }
    const leftText = `${idx + 1}.  ${row.paper_id}  (${row.session} ${row.year})  —  Q${row.question_number}  [${row.total_marks} marks]`;
    const pageLabel =
      pageCount > 1 ? `p. ${startPage}-${startPage + pageCount - 1}` : `p. ${startPage}`;
    indexPage.drawText(leftText, {
      x: 44,
      y,
      size: 10,
      font: fontReg,
      color: rgb(0.22, 0.25, 0.32),
    });
    const labelW = fontBold.widthOfTextAtSize(pageLabel, 10);
    indexPage.drawText(pageLabel, {
      x: 551 - labelW,
      y,
      size: 10,
      font: fontBold,
      color: rgb(0.15, 0.1, 0.18),
    });
    indexRowsMeta.push({ page: indexPage, y, startPage });
    y -= 20;
  });

  // Append every question PDF's pages and record the first PDFPage object for each question
  const targetPagesByStart = new Map<number, ReturnType<typeof merged.addPage>>();
  for (const { src, startPage } of indexedEntries) {
    const pages = await merged.copyPages(src, src.getPageIndices());
    pages.forEach((p, pIdx) => {
      const added = merged.addPage(p);
      if (pIdx === 0) {
        targetPagesByStart.set(startPage, added);
      }
    });
  }

  // Add clickable GoTo link annotations on each index row
  for (const meta of indexRowsMeta) {
    const destPage = targetPagesByStart.get(meta.startPage);
    if (!destPage) continue;
    const linkAnnot = merged.context.obj({
      Type: "Annot",
      Subtype: "Link",
      Rect: [40, meta.y - 4, 555, meta.y + 12],
      Border: [0, 0, 0],
      Dest: [destPage.ref, PDFName.of("XYZ"), null, null, null],
    });
    const linkRef = merged.context.register(linkAnnot);
    const annots = meta.page.node.lookupMaybe(PDFName.of("Annots"), PDFArray);
    if (annots) {
      annots.push(linkRef);
    } else {
      meta.page.node.set(PDFName.of("Annots"), merged.context.obj([linkRef]));
    }
  }

  const pdfBytes = await merged.save();
  return {
    pdfBytes,
    includedCount: indexedEntries.length,
    totalMatched: matched.length,
  };
}
