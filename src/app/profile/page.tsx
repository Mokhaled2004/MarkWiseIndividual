"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Mail, ShieldCheck, Sparkles, User } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { CatLoader } from "@/components/ui/CatLoader";

interface MainUser {
  id: string;
  email: string;
  full_name: string;
  auth_provider: string;
  avatar_url: string | null;
  plan: string;
  created_at: string;
}

export default function ProfilePage() {
  const [user, setUser] = React.useState<MainUser | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => setUser(d?.user || null))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="max-w-xl mx-auto px-4 py-12">
        {loading ? (
          <div className="py-16 flex justify-center">
            <CatLoader size={120} message="Loading profile..." />
          </div>
        ) : !user ? (
          <div className="rounded-3xl border border-border bg-surface p-8 text-center space-y-4">
            <p className="text-sm font-bold text-foreground">You are not signed in.</p>
            <Link
              href="/login"
              className="inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-secondary hover:bg-secondary-hover text-white text-xs font-bold"
            >
              Sign In
            </Link>
          </div>
        ) : (
          <div className="rounded-3xl border border-border bg-surface p-7 sm:p-8 shadow-sm space-y-6">
            <div className="flex items-center justify-between">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-muted hover:text-foreground transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </Link>
              <span className="px-3 py-1 rounded-full bg-primary-light text-primary text-[11px] font-bold uppercase tracking-wider">
                {user.plan} Plan
              </span>
            </div>

            <div className="flex items-center gap-4">
              {user.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.avatar_url}
                  alt={user.full_name}
                  className="w-14 h-14 rounded-full object-cover border border-border"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-secondary text-white text-xl font-black flex items-center justify-center">
                  {user.full_name.charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <h1 className="text-2xl font-black text-foreground font-title">
                  {user.full_name}
                </h1>
                <p className="text-xs text-muted">{user.email}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="rounded-2xl border border-border bg-background p-4 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                  <User className="w-3.5 h-3.5" />
                  <span>Account</span>
                </div>
                <p className="text-xs font-bold text-foreground">{user.full_name}</p>
              </div>

              <div className="rounded-2xl border border-border bg-background p-4 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                  <Mail className="w-3.5 h-3.5" />
                  <span>Email</span>
                </div>
                <p className="text-xs font-bold text-foreground truncate">{user.email}</p>
              </div>

              <div className="rounded-2xl border border-border bg-background p-4 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                  <ShieldCheck className="w-3.5 h-3.5 text-success" />
                  <span>Auth Provider</span>
                </div>
                <p className="text-xs font-bold text-foreground capitalize">
                  {user.auth_provider}
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-background p-4 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  <span>Plan</span>
                </div>
                <p className="text-xs font-bold text-foreground capitalize">{user.plan}</p>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
