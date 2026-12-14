import { NextResponse } from "next/server";
import { buildChapterPracticeBookletPdf } from "@/lib/practice-booklet";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const chapter = (searchParams.get("chapter") || "").trim();
    const unitCode = (searchParams.get("unit_code") || "").trim().toUpperCase();

    if (!chapter) {
      return NextResponse.json({ error: "chapter is required" }, { status: 400 });
    }

    const { pdfBytes, includedCount, totalMatched } = await buildChapterPracticeBookletPdf(
      chapter,
      unitCode || undefined
    );

    if (includedCount === 0) {
      return NextResponse.json(
        {
          error:
            totalMatched === 0
              ? `No categorized questions found for "${chapter}".`
              : `Found ${totalMatched} question(s) for "${chapter}", but no PDFs exist in source/qs/ yet.`,
        },
        { status: 404 }
      );
    }

    const safeName = chapter.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "Practice";
    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="MarkWise_Practice_${safeName}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to build practice booklet" },
      { status: 500 }
    );
  }
}
