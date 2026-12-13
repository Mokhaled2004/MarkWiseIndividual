import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db, ensureMainUsersTable, withDbRetry } from "@/db";
import { mainUsers } from "@/db/schema";
import { AUTH_COOKIE_NAME, sanitizeUser, verifyAuthToken } from "@/lib/auth";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
    if (!token) {
      return NextResponse.json({ user: null });
    }

    const verified = verifyAuthToken(token);
    if (!verified) {
      return NextResponse.json({ user: null });
    }

    await ensureMainUsersTable();
    const rows = await withDbRetry(() =>
      db.select().from(mainUsers).where(eq(mainUsers.id, verified.sub)).limit(1)
    );

    if (rows.length === 0) {
      return NextResponse.json({ user: null });
    }

    return NextResponse.json({ user: sanitizeUser(rows[0]) });
  } catch (err) {
    console.error("GET /api/auth/me error:", err);
    return NextResponse.json({ user: null });
  }
}
