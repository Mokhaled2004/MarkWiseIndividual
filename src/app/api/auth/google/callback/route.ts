import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { db, ensureMainUsersTable, withDbRetry } from "@/db";
import { mainUsers } from "@/db/schema";
import { AUTH_COOKIE_NAME, signAuthToken } from "@/lib/auth";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = url.origin;
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const errorParam = url.searchParams.get("error");

  if (errorParam || !code || !state) {
    return NextResponse.redirect(new URL("/login?error=google_auth_cancelled", origin));
  }

  const cookieStore = await cookies();
  const expectedState = cookieStore.get("markwise_oauth_state")?.value;
  if (!expectedState || expectedState !== state) {
    return NextResponse.redirect(new URL("/login?error=google_state_mismatch", origin));
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(new URL("/login?error=google_not_configured", origin));
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(new URL("/login?error=google_token_failed", origin));
    }

    const tokenData = await tokenRes.json();
    const accessToken = tokenData?.access_token;
    if (!accessToken) {
      return NextResponse.redirect(new URL("/login?error=google_token_failed", origin));
    }

    const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!userInfoRes.ok) {
      return NextResponse.redirect(new URL("/login?error=google_profile_failed", origin));
    }

    const profile = await userInfoRes.json();
    const email = String(profile?.email || "").trim().toLowerCase();
    const fullName = String(profile?.name || email.split("@")[0] || "MarkWise User").trim();
    const googleSub = String(profile?.sub || "");
    const picture = profile?.picture ? String(profile.picture) : null;

    if (!email) {
      return NextResponse.redirect(new URL("/login?error=google_email_missing", origin));
    }

    await ensureMainUsersTable();

    const existing = await withDbRetry(() =>
      db.select().from(mainUsers).where(eq(mainUsers.email, email)).limit(1)
    );

    let userId: string;
    if (existing.length > 0) {
      userId = existing[0].id;
      await withDbRetry(() =>
        db
          .update(mainUsers)
          .set({
            provider_account_id: googleSub || existing[0].provider_account_id,
            avatar_url: picture || existing[0].avatar_url,
            auth_provider: existing[0].hashed_password ? existing[0].auth_provider : "google",
            updated_at: new Date(),
          })
          .where(eq(mainUsers.id, userId))
      );
    } else {
      userId = randomUUID();
      await withDbRetry(() =>
        db.insert(mainUsers).values({
          id: userId,
          email,
          full_name: fullName,
          hashed_password: null,
          auth_provider: "google",
          provider_account_id: googleSub || null,
          avatar_url: picture,
          plan: "free",
        })
      );
    }

    const jwt = signAuthToken(userId, email);
    const res = NextResponse.redirect(new URL("/", origin));
    res.cookies.set(AUTH_COOKIE_NAME, jwt, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    res.cookies.delete("markwise_oauth_state");
    return res;
  } catch (err) {
    console.error("GET /api/auth/google/callback error:", err);
    return NextResponse.redirect(new URL("/login?error=google_auth_failed", origin));
  }
}
