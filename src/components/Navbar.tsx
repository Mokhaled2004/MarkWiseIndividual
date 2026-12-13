"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X, ArrowUpRight, LogOut, ChevronDown, User } from "lucide-react";

const TOP_LINKS = [
  { id: "overview", label: "Overview" },
  { id: "features", label: "Features" },
  { id: "subjects", label: "Subjects" },
  { id: "pricing", label: "Pricing" },
];

interface MainUser {
  id: string;
  email: string;
  full_name: string;
  auth_provider: string;
  avatar_url: string | null;
  plan: string;
}

export function Navbar({ overlay = false }: { overlay?: boolean }) {
  const [activeSection, setActiveSection] = React.useState("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [userMenuOpen, setUserMenuOpen] = React.useState(false);
  const [user, setUser] = React.useState<MainUser | null>(null);
  const [authLoaded, setAuthLoaded] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data) => {
        if (active) setUser(data?.user || null);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setAuthLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    document.body.style.overflow = mobileMenuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileMenuOpen]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
  };

  return (
    <>
      <header
        className={
          overlay
            ? "absolute top-0 left-0 right-0 z-30 w-full bg-transparent"
            : "sticky top-0 z-40 w-full bg-background/90 backdrop-blur-md border-b border-border/70"
        }
      >
        <div className="max-w-[1600px] mx-auto px-5 sm:px-8 lg:px-14 h-20 lg:h-24 flex items-center justify-between gap-4">
          {/* Left: Brand Logo from /public/logo.png + MarkWise */}
          <Link
            href="/"
            onClick={() => setActiveSection("overview")}
            className="flex items-center gap-2.5 group shrink-0"
          >
            <Image
              src="/logo.png"
              alt="MarkWise Logo"
              width={36}
              height={36}
              priority
              className={`w-9 h-9 object-contain ${overlay ? "brightness-0 invert" : ""}`}
            />
            <div className="flex items-baseline gap-1.5">
              <span
                className={`text-lg sm:text-xl lg:text-2xl font-black tracking-tight font-title ${
                  overlay ? "text-white" : "text-foreground"
                }`}
              >
                MarkWise
              </span>
              <span className="hidden sm:inline-block w-1.5 h-1.5 rounded-full bg-primary" />
            </div>
          </Link>

          {/* Center: Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-8 lg:gap-10">
            {TOP_LINKS.map((link) => {
              const isActive = activeSection === link.id;
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => setActiveSection(link.id)}
                  className={`text-xs lg:text-sm font-bold tracking-wide transition-colors cursor-pointer ${
                    overlay
                      ? isActive
                        ? "text-white"
                        : "text-white/70 hover:text-white"
                      : isActive
                      ? "text-primary"
                      : "text-foreground/75 hover:text-foreground"
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          {/* Right: Auth State or Sign In / Get Started */}
          <div className="flex items-center gap-2.5">
            {authLoaded && user ? (
              <div
                className="relative hidden sm:block"
                onMouseEnter={() => setUserMenuOpen(true)}
                onMouseLeave={() => setUserMenuOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  className={`inline-flex items-center gap-2.5 pl-2 pr-3.5 py-1.5 rounded-full border transition-all cursor-pointer ${
                    overlay
                      ? "bg-white/10 backdrop-blur-md border-white/15 hover:border-white/30 text-white"
                      : "bg-surface border-border hover:border-primary/40 shadow-2xs text-foreground"
                  }`}
                >
                  {user.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.avatar_url}
                      alt={user.full_name}
                      className="w-7 h-7 rounded-full object-cover"
                    />
                  ) : (
                    <span
                      className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center ${
                        overlay ? "bg-white text-secondary" : "bg-secondary text-white"
                      }`}
                    >
                      {user.full_name.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="text-xs font-bold max-w-[180px] truncate">
                    Hi, {user.full_name}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                      overlay ? "text-white/70" : "text-muted"
                    } ${userMenuOpen ? "rotate-180 text-primary" : ""}`}
                  />
                </button>

                {/* Animated Desktop Hover Dropdown */}
                <AnimatePresence>
                  {userMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.97 }}
                      transition={{ duration: 0.15, ease: "easeOut" }}
                      className="absolute right-0 top-full pt-2 w-52 z-50"
                    >
                      <div className="rounded-2xl border border-border bg-surface text-foreground shadow-lg p-1.5 space-y-1">
                        <div className="px-3 py-2 border-b border-border/70">
                          <p className="text-xs font-bold text-foreground truncate">
                            {user.full_name}
                          </p>
                          <p className="text-[11px] text-muted truncate">{user.email}</p>
                        </div>

                        <Link
                          href="/profile"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center gap-2.5 w-full px-3 py-2 rounded-xl text-xs font-bold text-foreground hover:bg-muted-light transition-colors"
                        >
                          <User className="w-3.5 h-3.5 text-muted" />
                          <span>Profile</span>
                        </Link>

                        <button
                          type="button"
                          onClick={handleLogout}
                          className="flex items-center gap-2.5 w-full px-3 py-2 rounded-xl text-xs font-bold text-destructive hover:bg-destructive-light transition-colors cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Log Out</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <>
                <Link
                  href="/login"
                  className={`hidden sm:inline-block px-4 sm:px-5 py-2.5 rounded-full text-xs font-bold transition-colors ${
                    overlay
                      ? "text-white/80 hover:text-white"
                      : "text-foreground hover:text-primary"
                  }`}
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  className={`inline-flex items-center gap-1.5 px-4 sm:px-6 py-2 sm:py-2.5 rounded-full text-xs font-bold transition-all shadow-md active:scale-95 whitespace-nowrap ${
                    overlay
                      ? "bg-white text-secondary hover:bg-white/90"
                      : "bg-secondary hover:bg-secondary-hover text-white"
                  }`}
                >
                  <span>Get Started</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-primary" />
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              className={`md:hidden p-2 rounded-xl transition-colors cursor-pointer ${
                overlay
                  ? "text-white hover:bg-white/10"
                  : "text-foreground hover:bg-muted-light"
              }`}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Side Drawer (slides in from right using Framer Motion) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 z-40 bg-secondary/50 backdrop-blur-xs md:hidden"
            />
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 280 }}
              className="fixed top-0 right-0 bottom-0 z-50 w-72 bg-background text-foreground border-l border-border shadow-2xl md:hidden flex flex-col justify-between p-5"
            >
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Image
                      src="/logo.png"
                      alt="MarkWise Logo"
                      width={28}
                      height={28}
                      className="w-7 h-7 object-contain"
                    />
                    <span className="text-lg font-black text-foreground font-title">
                      MarkWise
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close menu"
                    className="p-2 rounded-xl text-muted hover:text-foreground hover:bg-muted-light transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <nav className="space-y-1.5">
                  {TOP_LINKS.map((link, idx) => {
                    const isActive = activeSection === link.id;
                    return (
                      <motion.button
                        key={link.id}
                        type="button"
                        initial={{ opacity: 0, x: 16 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.04 * idx }}
                        onClick={() => {
                          setActiveSection(link.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`block w-full text-left px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                          isActive
                            ? "bg-secondary text-white shadow-xs"
                            : "text-foreground/80 hover:bg-muted-light"
                        }`}
                      >
                        {link.label}
                      </motion.button>
                    );
                  })}
                </nav>
              </div>

              <div className="pt-4 border-t border-border/70 space-y-2">
                {user ? (
                  <>
                    <div className="flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-surface border border-border">
                      {user.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={user.avatar_url}
                          alt={user.full_name}
                          className="w-8 h-8 rounded-full object-cover"
                        />
                      ) : (
                        <span className="w-8 h-8 rounded-full bg-secondary text-white text-xs font-bold flex items-center justify-center">
                          {user.full_name.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-foreground truncate">
                          Hi, {user.full_name}
                        </p>
                        <p className="text-[11px] text-muted truncate">{user.email}</p>
                      </div>
                    </div>

                    <Link
                      href="/profile"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 rounded-full border border-border bg-surface hover:bg-muted-light text-xs font-bold text-foreground transition-colors"
                    >
                      <User className="w-3.5 h-3.5 text-muted" />
                      <span>Profile</span>
                    </Link>

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex items-center gap-2.5 w-full px-4 py-2.5 rounded-full bg-destructive-light hover:bg-destructive/15 text-xs font-bold text-destructive transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Log Out</span>
                    </button>
                  </>
                ) : (
                  <div className="space-y-2">
                    <Link
                      href="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className="block w-full text-center px-4 py-2.5 rounded-full border border-border text-xs font-bold text-foreground hover:bg-muted-light transition-colors"
                    >
                      Sign In
                    </Link>
                    <Link
                      href="/signup"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center justify-center gap-1.5 w-full px-4 py-2.5 rounded-full bg-secondary hover:bg-secondary-hover text-white text-xs font-bold transition-all"
                    >
                      <span>Get Started</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-primary" />
                    </Link>
                  </div>
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
