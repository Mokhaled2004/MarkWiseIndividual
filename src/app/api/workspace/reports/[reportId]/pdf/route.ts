import { NextResponse } from "next/server";

const BACKEND_API_URL = process.env.BACKEND_API_URL || "http://127.0.0.1:8000";

export async function GET(
  _req: Request,
  context: { params: Promise<{ reportId: string }> }
) {
  try {
    const { reportId } = await context.params;
    const res = await fetch(
      `${BACKEND_API_URL}/api/corrections/reports/${encodeURIComponent(reportId)}/pdf`
    );

    if (!res.ok) {
      return NextResponse.json({ error: "Report PDF not found." }, { status: res.status });
    }

    const pdfBytes = await res.arrayBuffer();
    return new NextResponse(pdfBytes, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="MarkWise_Report_${reportId}.pdf"`,
      },
    });
  } catch (err) {
    console.error("GET /api/workspace/reports/[reportId]/pdf error:", err);
    return NextResponse.json({ error: "Failed to fetch diagnostic PDF." }, { status: 500 });
  }
}
