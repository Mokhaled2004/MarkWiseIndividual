import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { desc, eq } from "drizzle-orm";
import { db, ensureMainUsersTable, withDbRetry } from "@/db";
import { mainSubmissions, mainUsers } from "@/db/schema";
import { AUTH_COOKIE_NAME, verifyAuthToken } from "@/lib/auth";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const verified = verifyAuthToken(token);
    if (!verified) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await ensureMainUsersTable();

    const [userRows, subRows] = await Promise.all([
      withDbRetry(() =>
        db.select({ credits: mainUsers.credits }).from(mainUsers).where(eq(mainUsers.id, verified.sub)).limit(1)
      ),
      withDbRetry(() =>
        db
          .select()
          .from(mainSubmissions)
          .where(eq(mainSubmissions.user_id, verified.sub))
          .orderBy(desc(mainSubmissions.created_at))
      ),
    ]);

    return NextResponse.json({
      credits: userRows[0]?.credits ?? 5,
      submissions: subRows,
    });
  } catch (err) {
    console.error("GET /api/workspace/submissions error:", err);
    return NextResponse.json({ error: "Failed to load submissions." }, { status: 500 });
  }
}
