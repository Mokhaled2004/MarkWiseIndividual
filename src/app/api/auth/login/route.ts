import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, ensureMainUsersTable, withDbRetry } from "@/db";
import { mainUsers } from "@/db/schema";
import {
  AUTH_COOKIE_NAME,
  sanitizeUser,
  signAuthToken,
  verifyPassword,
} from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const email = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    await ensureMainUsersTable();

    const rows = await withDbRetry(() =>
      db.select().from(mainUsers).where(eq(mainUsers.email, email)).limit(1)
    );

    const user = rows[0];
    if (!user) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (!user.hashed_password) {
      return NextResponse.json(
        { error: "This account uses Google Sign-In. Please continue with Google." },
        { status: 401 }
      );
    }

    if (!(await verifyPassword(password, user.hashed_password))) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const token = signAuthToken(user.id, user.email);
    const res = NextResponse.json({ user: sanitizeUser(user) });
    res.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    console.error("POST /api/auth/login error:", err);
    return NextResponse.json(
      { error: "Failed to sign in. Please try again." },
      { status: 500 }
    );
  }
}
