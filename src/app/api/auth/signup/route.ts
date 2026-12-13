import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { db, ensureMainUsersTable, withDbRetry } from "@/db";
import { mainUsers } from "@/db/schema";
import {
  AUTH_COOKIE_NAME,
  hashPassword,
  sanitizeUser,
  signAuthToken,
} from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const fullName = String(body?.full_name || "").trim();
    const email = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");

    if (!fullName || !email || !password) {
      return NextResponse.json(
        { error: "Full name, email, and password are required." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    await ensureMainUsersTable();

    const existing = await withDbRetry(() =>
      db.select({ id: mainUsers.id }).from(mainUsers).where(eq(mainUsers.email, email)).limit(1)
    );

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const id = randomUUID();
    const hashedPassword = await hashPassword(password);

    const inserted = await withDbRetry(() =>
      db
        .insert(mainUsers)
        .values({
          id,
          email,
          full_name: fullName,
          hashed_password: hashedPassword,
          auth_provider: "email",
          plan: "free",
        })
        .returning()
    );

    const user = inserted[0];
    const token = signAuthToken(user.id, user.email);

    const res = NextResponse.json({ user: sanitizeUser(user) }, { status: 201 });
    res.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    console.error("POST /api/auth/signup error:", err);
    return NextResponse.json(
      { error: "Failed to create account. Please try again." },
      { status: 500 }
    );
  }
}
