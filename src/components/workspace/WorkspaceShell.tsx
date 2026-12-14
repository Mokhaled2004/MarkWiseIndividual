"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  FileUp,
  FileCheck2,
  AlertTriangle,
  BookOpen,
  Layers,
  CreditCard,
  Settings,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  X,
  Coins,
  Award,
  TrendingUp,
  UploadCloud,
  ArrowUpRight,
  Home,
  Search,
  Wand2,
  FileEdit,
} from "lucide-react";
import { CatLoader } from "@/components/ui/CatLoader";
import { MarkWiseBotAvatar } from "@/components/ui/MarkWiseBotAvatar";
import { AnimatedThemeToggler } from "@/components/ui/AnimatedThemeToggler";
import { SupportedSubjectsView } from "./SupportedSubjectsView";
import { GradePaperView, GradedSubmission } from "./GradePaperView";
import { MyReportsView } from "./MyReportsView";
import { MistakeBankView } from "./MistakeBankView";

interface MainUser {
  id: string;
  email: string;
  full_name: string;
  auth_provider: string;
  avatar_url: string | null;
  plan: string;
  credits?: number;
}

type WorkspaceTab =
  | "overview"
  | "grade"
  | "reports"
  | "subjects"
  | "papers"
  | "mistakes"
  | "credits"
  | "settings";

interface NavItem {
  id: WorkspaceTab;
  label: string;
  icon: React.ReactNode;
}

interface NavGroup {
  group: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    group: "Grading",
    items: [
      { id: "overview", label: "Overview", icon: <LayoutDashboard className="w-4 h-4 shrink-0" /> },
      { id: "grade", label: "Grade Paper", icon: <FileUp className="w-4 h-4 shrink-0" /> },
      { id: "reports", label: "My Reports", icon: <FileCheck2 className="w-4 h-4 shrink-0" /> },
    ],
  },
  {
    group: "Practice & Revision",
    items: [
      { id: "subjects", label: "Supported Subjects", icon: <Layers className="w-4 h-4 shrink-0" /> },
      { id: "papers", label: "Past Papers", icon: <BookOpen className="w-4 h-4 shrink-0" /> },
      { id: "mistakes", label: "Mistake Bank", icon: <AlertTriangle className="w-4 h-4 shrink-0" /> },
    ],
  },
  {
    group: "Account",
    items: [
      { id: "credits", label: "Credits & Plan", icon: <CreditCard className="w-4 h-4 shrink-0" /> },
      { id: "settings", label: "Settings", icon: <Settings className="w-4 h-4 shrink-0" /> },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

const THEME_STORAGE_KEY = "markwise_workspace_theme";

export function WorkspaceShell() {
  const router = useRouter();
  const [user, setUser] = React.useState<MainUser | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [activeTab, setActiveTab] = React.useState<WorkspaceTab>("overview");
  const [gradeFilter, setGradeFilter] = React.useState<{
    subjectCode?: string;
    unitCode?: string;
    key: number;
  }>({ key: 0 });
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [theme, setTheme] = React.useState<"dark" | "light">("dark");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [submissions, setSubmissions] = React.useState<GradedSubmission[]>([]);
  const [credits, setCredits] = React.useState<number>(5);
  const [agentActive, setAgentActive] = React.useState(false);
  const [hasGradedResult, setHasGradedResult] = React.useState(false);
  const [resetResultTick, setResetResultTick] = React.useState(0);
  const [botMenuOpen, setBotMenuOpen] = React.useState(false);
  const [botHovered, setBotHovered] = React.useState(false);
  const [gradingMode, setGradingMode] = React.useState<"paper" | "classified" | "blank">("paper");

  const isDark = theme === "dark";

  React.useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === "light" || saved === "dark") {
        setTheme(saved);
      }
    }
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      if (typeof window !== "undefined") {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      }
      return next;
    });
  };

  React.useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (!data?.user) {
          router.replace("/login");
          return;
        }
        setUser(data.user);
        setCredits(data.user.credits ?? 5);

        fetch("/api/workspace/submissions")
          .then((r) => r.json())
          .then((subData) => {
            if (!active) return;
            if (Array.isArray(subData?.submissions)) {
              setSubmissions(subData.submissions);
            }
            if (typeof subData?.credits === "number") {
              setCredits(subData.credits);
            }
          })
          .catch(() => {});
      })
      .catch(() => {
        if (active) router.replace("/login");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
  };

  if (loading || !user) {
    return (
      <div
        className={`min-h-screen w-full flex items-center justify-center ${
          isDark ? "bg-[#0e0912] text-white" : "bg-background text-foreground"
        }`}
      >
        <CatLoader
          size={140}
          message="Opening your workspace..."
          submessage="Verifying your personal MarkWise session"
        />
      </div>
    );
  }

  const firstName = user.full_name.split(" ")[0] || user.full_name;
  const activeNavLabel = ALL_NAV_ITEMS.find((n) => n.id === activeTab)?.label || "Overview";

  const renderSidebarContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full justify-between p-4 overflow-y-auto thin-scrollbar">
      <div className="space-y-6">
        {/* Brand + Collapse Toggle */}
        <div className="flex items-center justify-between px-1.5">
          {(!collapsed || isMobile) && (
            <Link href="/" className="flex items-center gap-2.5">
              <Image
                src="/logo.png"
                alt="MarkWise Logo"
                width={30}
                height={30}
                className={`w-7 h-7 object-contain ${isDark ? "brightness-0 invert" : ""}`}
              />
              <div className="flex items-baseline gap-1.5">
                <span
                  className={`text-lg font-black tracking-tight font-title ${
                    isDark ? "text-white" : "text-foreground"
                  }`}
                >
                  MarkWise
                </span>
                <span className="text-[10px] font-mono uppercase tracking-wider text-primary font-bold">
                  Personal
                </span>
              </div>
            </Link>
          )}

          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close sidebar"
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                isDark
                  ? "text-white/60 hover:text-white hover:bg-white/10"
                  : "text-muted hover:text-foreground hover:bg-muted-light"
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                collapsed ? "mx-auto" : ""
              } ${
                isDark
                  ? "text-white/60 hover:text-white hover:bg-white/10"
                  : "text-muted hover:text-foreground hover:bg-muted-light"
              }`}
            >
              {collapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Grouped Navigation Links */}
        <nav className="space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.group} className="space-y-1.5">
              {(!collapsed || isMobile) && (
                <p
                  className={`px-3 text-[10px] font-bold uppercase tracking-widest ${
                    isDark ? "text-white/40" : "text-muted/80"
                  }`}
                >
                  {group.group}
                </p>
              )}
              <div className="space-y-1">
                {group.items.map((item) => {
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        if (isMobile) setMobileOpen(false);
                      }}
                      title={collapsed && !isMobile ? item.label : undefined}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        isActive
                          ? isDark
                            ? "bg-white text-[#120d16] shadow-md"
                            : "bg-secondary text-white shadow-md"
                          : isDark
                          ? "text-white/70 hover:text-white hover:bg-white/[0.06]"
                          : "text-foreground/75 hover:text-foreground hover:bg-surface/70"
                      } ${collapsed && !isMobile ? "justify-center px-2" : ""}`}
                    >
                      <span
                        className={
                          isActive
                            ? "text-primary"
                            : isDark
                            ? "text-white/55"
                            : "text-muted"
                        }
                      >
                        {item.icon}
                      </span>
                      {(!collapsed || isMobile) && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Bottom User Card */}
      <div className="pt-4">
        {(!collapsed || isMobile) && (
          <div
            className={`rounded-2xl border p-3.5 space-y-3 ${
              isDark
                ? "border-white/10 bg-white/[0.04]"
                : "border-border bg-surface/80"
            }`}
          >
            <div className="flex items-center gap-2.5">
              {user.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.avatar_url}
                  alt={user.full_name}
                  className="w-8 h-8 rounded-full object-cover"
                />
              ) : (
                <span className="w-8 h-8 rounded-full bg-primary text-white text-xs font-black flex items-center justify-center shrink-0">
                  {user.full_name.charAt(0).toUpperCase()}
                </span>
              )}
              <div className="min-w-0">
                <p
                  className={`text-xs font-bold truncate ${
                    isDark ? "text-white" : "text-foreground"
                  }`}
                >
                  {user.full_name}
                </p>
                <p
                  className={`text-[11px] truncate ${
                    isDark ? "text-white/55" : "text-muted"
                  }`}
                >
                  {user.email}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <Link
                href="/"
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
                  isDark
                    ? "border-white/10 bg-white/[0.03] hover:bg-white/[0.08] text-white/80"
                    : "border-border bg-background hover:bg-muted-light text-foreground"
                }`}
              >
                <Home className="w-3 h-3" />
                <span>Home</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                  isDark
                    ? "border-rose-500/20 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300"
                    : "border-destructive/20 bg-destructive-light hover:bg-destructive/15 text-destructive"
                }`}
              >
                <LogOut className="w-3 h-3" />
                <span>Log Out</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div
      className={`min-h-screen lg:h-screen lg:overflow-hidden flex transition-colors duration-200 ${
        isDark ? "bg-[#0e0912] text-white" : "bg-[#f2ede4] text-foreground"
      }`}
    >
      {/* Desktop Sticky Sidebar (no harsh divider line) */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? "w-20" : "w-64"
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 280 }}
              className={`fixed top-0 left-0 bottom-0 z-50 w-72 shadow-2xl lg:hidden ${
                isDark ? "bg-[#0e0912]" : "bg-[#f2ede4]"
              }`}
            >
              {renderSidebarContent(true)}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content Area: Inset Surface with Rounded Top-Left Corner */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 lg:pt-3 lg:pr-3 lg:pb-3">
        <div
          className={`flex-1 flex flex-col min-w-0 min-h-0 lg:rounded-3xl lg:rounded-tl-[28px] border overflow-hidden transition-colors duration-200 ${
            isDark
              ? "bg-[#140e1a] border-white/10 shadow-[0_0_50px_rgba(0,0,0,0.45)]"
              : "bg-background border-border shadow-sm"
          }`}
        >
          {/* Top Bar: Title Left + Search Center + Actions Right */}
          <header className="sticky top-0 z-30 min-h-18 py-3 px-4 sm:px-6 lg:px-8 backdrop-blur-md flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open sidebar"
                className={`lg:hidden p-2 rounded-xl transition-colors cursor-pointer ${
                  isDark
                    ? "text-white/80 hover:bg-white/10"
                    : "text-foreground hover:bg-muted-light"
                }`}
              >
                <Menu className="w-5 h-5" />
              </button>
              <h1
                className={`text-xl sm:text-2xl font-black tracking-tight font-title ${
                  isDark ? "text-white" : "text-foreground"
                }`}
              >
                {activeTab === "overview" ? `Welcome back, ${firstName}` : activeNavLabel}
              </h1>
            </div>

            {/* Center Search Bar + Compact Grade Mode Switcher */}
            <div className="order-3 md:order-2 w-full md:w-auto md:flex-1 flex flex-wrap items-center justify-center gap-2.5">
              <div className="relative flex-1 min-w-[200px] max-w-md">
                <Search
                  className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${
                    isDark ? "text-white/45" : "text-muted"
                  }`}
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search subjects, papers, or reports..."
                  className={`w-full pl-10 pr-4 py-2 rounded-full border text-xs font-medium focus:outline-none focus:border-primary transition-colors ${
                    isDark
                      ? "border-white/15 bg-white/[0.04] text-white placeholder:text-white/40"
                      : "border-border bg-surface text-foreground placeholder:text-muted/60"
                  }`}
                />
              </div>

              {activeTab === "grade" && (
                <div
                  className={`inline-flex items-center rounded-full border p-0.5 shrink-0 ${
                    isDark
                      ? "border-white/15 bg-white/[0.04]"
                      : "border-border bg-surface"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setGradingMode("paper")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                      gradingMode === "paper"
                        ? "bg-primary text-white shadow-2xs"
                        : isDark
                        ? "text-white/65 hover:text-white"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    <BookOpen className="w-3 h-3" />
                    <span>Past Paper</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGradingMode("classified")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                      gradingMode === "classified"
                        ? "bg-primary text-white shadow-2xs"
                        : isDark
                        ? "text-white/65 hover:text-white"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    <Wand2 className="w-3 h-3" />
                    <span>Classified</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGradingMode("blank")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                      gradingMode === "blank"
                        ? "bg-primary text-white shadow-2xs"
                        : isDark
                        ? "text-white/65 hover:text-white"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    <FileEdit className="w-3 h-3" />
                    <span>Blank Paper</span>
                  </button>
                </div>
              )}
              {activeTab === "grade" && hasGradedResult && (
                <button
                  type="button"
                  onClick={() => setResetResultTick((t) => t + 1)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#26192e] hover:bg-[#3a2846] text-white text-[11px] font-bold shadow-xs transition-all cursor-pointer shrink-0"
                >
                  <span>+ Grade Another</span>
                </button>
              )}
            </div>

            <div className="order-2 md:order-3 flex items-center gap-2 sm:gap-3 shrink-0">
              <div className="hidden xl:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-primary/30 bg-primary/10 text-primary text-xs font-bold">
                <Coins className="w-3.5 h-3.5" />
                <span>{credits} Credits Left</span>
              </div>

              <AnimatedThemeToggler isDark={isDark} onToggle={toggleTheme} />
            </div>
          </header>

          {/* Full-Width Responsive Workspace Body (fills remaining viewport height) */}
          <main className="flex-1 flex flex-col min-h-0 overflow-y-auto no-scrollbar px-4 sm:px-6 lg:px-8 pt-2 pb-5 w-full space-y-6">
            {activeTab === "overview" ? (
              <>
                {/* 4 Full-Width Responsive KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div
                    className={`rounded-2xl border p-5 space-y-2 transition-colors ${
                      isDark
                        ? "border-white/10 bg-[#1a1320]"
                        : "border-border bg-surface shadow-2xs"
                    }`}
                  >
                    <div
                      className={`flex items-center justify-between text-xs font-bold ${
                        isDark ? "text-white/60" : "text-muted"
                      }`}
                    >
                      <span>Papers Graded</span>
                      <FileCheck2 className="w-4 h-4 text-primary" />
                    </div>
                    <p
                      className={`text-3xl font-black font-title ${
                        isDark ? "text-white" : "text-foreground"
                      }`}
                    >
                      {submissions.length}
                    </p>
                    <p className={`text-[11px] ${isDark ? "text-white/50" : "text-muted"}`}>
                      {submissions.length === 0
                        ? "No scripts submitted yet"
                        : `Latest: ${submissions[0].subject_code}`}
                    </p>
                  </div>

                  <div
                    className={`rounded-2xl border p-5 space-y-2 transition-colors ${
                      isDark
                        ? "border-white/10 bg-[#1a1320]"
                        : "border-border bg-surface shadow-2xs"
                    }`}
                  >
                    <div
                      className={`flex items-center justify-between text-xs font-bold ${
                        isDark ? "text-white/60" : "text-muted"
                      }`}
                    >
                      <span>Average Score</span>
                      <TrendingUp className="w-4 h-4 text-emerald-500" />
                    </div>
                    <p
                      className={`text-3xl font-black font-title ${
                        isDark ? "text-white" : "text-foreground"
                      }`}
                    >
                      {submissions.length > 0
                        ? `${Math.round(
                            submissions.reduce(
                              (acc, s) =>
                                acc + (s.total_marks > 0 ? (s.score / s.total_marks) * 100 : 0),
                              0
                            ) / submissions.length
                          )}%`
                        : "—"}
                    </p>
                    <p className={`text-[11px] ${isDark ? "text-white/50" : "text-muted"}`}>
                      {submissions.length === 0
                        ? "Appears after your first paper"
                        : `Across ${submissions.length} paper${submissions.length === 1 ? "" : "s"}`}
                    </p>
                  </div>

                  <div
                    className={`rounded-2xl border p-5 space-y-2 transition-colors ${
                      isDark
                        ? "border-white/10 bg-[#1a1320]"
                        : "border-border bg-surface shadow-2xs"
                    }`}
                  >
                    <div
                      className={`flex items-center justify-between text-xs font-bold ${
                        isDark ? "text-white/60" : "text-muted"
                      }`}
                    >
                      <span>Mistakes Tracked</span>
                      <AlertTriangle className="w-4 h-4 text-amber-500" />
                    </div>
                    <p
                      className={`text-3xl font-black font-title ${
                        isDark ? "text-white" : "text-foreground"
                      }`}
                    >
                      0
                    </p>
                    <p className={`text-[11px] ${isDark ? "text-white/50" : "text-muted"}`}>
                      Auto-logged from graded papers
                    </p>
                  </div>

                  <div
                    className={`rounded-2xl border p-5 space-y-2 transition-colors ${
                      isDark
                        ? "border-white/10 bg-[#1a1320]"
                        : "border-border bg-surface shadow-2xs"
                    }`}
                  >
                    <div
                      className={`flex items-center justify-between text-xs font-bold ${
                        isDark ? "text-white/60" : "text-muted"
                      }`}
                    >
                      <span>Credits Remaining</span>
                      <Award className="w-4 h-4 text-primary" />
                    </div>
                    <p className="text-3xl font-black font-title text-primary">{credits}</p>
                    <p
                      className={`text-[11px] capitalize ${
                        isDark ? "text-white/50" : "text-muted"
                      }`}
                    >
                      {user.plan} plan active
                    </p>
                  </div>
                </div>

                {/* Full-Width 12-Col Action Area */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Quick Upload Card */}
                  <div
                    className={`lg:col-span-7 rounded-3xl border border-dashed p-7 sm:p-8 flex flex-col justify-between gap-6 transition-colors ${
                      isDark
                        ? "border-white/15 bg-[#1a1320]"
                        : "border-border bg-surface shadow-2xs"
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="w-11 h-11 rounded-2xl bg-primary/15 border border-primary/25 text-primary flex items-center justify-center">
                        <UploadCloud className="w-5 h-5" />
                      </div>
                      <h3
                        className={`text-xl font-black font-title ${
                          isDark ? "text-white" : "text-foreground"
                        }`}
                      >
                        Grade a New Exam Script
                      </h3>
                      <p
                        className={`text-sm leading-relaxed max-w-xl ${
                          isDark ? "text-white/65" : "text-muted"
                        }`}
                      >
                        Select any supported IGCSE or IAL past paper, upload your scanned PDF script,
                        and receive mark-by-mark feedback with a downloadable diagnostic report.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setActiveTab("grade")}
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-bold transition-all shadow-lg active:scale-95 cursor-pointer"
                      >
                        <span>Start Grading</span>
                        <ArrowUpRight className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveTab("papers")}
                        className={`inline-flex items-center gap-2 px-5 py-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                          isDark
                            ? "border-white/15 bg-white/[0.04] hover:bg-white/[0.08] text-white"
                            : "border-border bg-background hover:bg-muted-light text-foreground"
                        }`}
                      >
                        <BookOpen className="w-4 h-4 text-primary" />
                        <span>Browse Past Papers</span>
                      </button>
                    </div>
                  </div>

                  {/* Recent Submissions Card */}
                  <div
                    className={`lg:col-span-5 rounded-3xl border p-7 flex flex-col justify-between gap-4 transition-colors ${
                      isDark
                        ? "border-white/10 bg-[#1a1320]"
                        : "border-border bg-surface shadow-2xs"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <h3
                        className={`text-base font-bold font-title ${
                          isDark ? "text-white" : "text-foreground"
                        }`}
                      >
                        Recent Graded Papers
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab("reports")}
                        className="text-xs font-bold text-primary hover:underline cursor-pointer"
                      >
                        View all
                      </button>
                    </div>

                    {submissions.length === 0 ? (
                      <div
                        className={`py-12 text-center space-y-2 border border-dashed rounded-2xl ${
                          isDark
                            ? "border-white/10 bg-white/[0.02]"
                            : "border-border bg-background"
                        }`}
                      >
                        <p
                          className={`text-xs font-bold ${
                            isDark ? "text-white/80" : "text-foreground"
                          }`}
                        >
                          No graded papers yet
                        </p>
                        <p
                          className={`text-[11px] max-w-xs mx-auto ${
                            isDark ? "text-white/50" : "text-muted"
                          }`}
                        >
                          Your scored scripts and downloadable diagnostic PDFs will appear here.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {submissions.slice(0, 4).map((sub) => (
                          <div
                            key={sub.id}
                            className={`flex items-center justify-between px-4 py-3 rounded-2xl border ${
                              isDark
                                ? "border-white/10 bg-white/[0.02]"
                                : "border-border bg-background"
                            }`}
                          >
                            <div className="min-w-0">
                              <p
                                className={`text-xs font-bold truncate ${
                                  isDark ? "text-white" : "text-foreground"
                                }`}
                              >
                                {sub.paper_title}
                              </p>
                              <p
                                className={`text-[11px] font-mono ${
                                  isDark ? "text-white/55" : "text-muted"
                                }`}
                              >
                                {sub.subject_code}
                              </p>
                            </div>
                            <span className="text-xs font-mono font-black text-primary shrink-0 ml-3">
                              {sub.score} / {sub.total_marks}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : activeTab === "grade" ? (
              <GradePaperView
                isDark={isDark}
                mode={gradingMode}
                searchQuery={searchQuery}
                credits={credits}
                initialSubjectCode={gradeFilter.subjectCode}
                initialUnitCode={gradeFilter.unitCode}
                filterKey={gradeFilter.key}
                onGraded={(newSub, remainingCredits) => {
                  setSubmissions((prev) => [newSub, ...prev]);
                  setCredits(remainingCredits);
                }}
                onAgentActiveChange={setAgentActive}
                onResultStateChange={setHasGradedResult}
                resetResultSignal={resetResultTick}
              />
            ) : activeTab === "reports" ? (
              <MyReportsView
                isDark={isDark}
                submissions={submissions}
                searchQuery={searchQuery}
                onStartGrading={() => setActiveTab("grade")}
              />
            ) : activeTab === "subjects" ? (
              <SupportedSubjectsView
                isDark={isDark}
                searchQuery={searchQuery}
                onSelectGrade={(subjectCode, unitCode) => {
                  setGradeFilter({ subjectCode, unitCode, key: Date.now() });
                  setActiveTab("grade");
                }}
              />
            ) : activeTab === "mistakes" ? (
              <MistakeBankView
                isDark={isDark}
                searchQuery={searchQuery}
                onStartGrading={() => setActiveTab("grade")}
              />
            ) : (
              /* Step 2/3 Preview Placeholder for other tabs */
              <div
                className={`rounded-3xl border p-10 text-center space-y-4 transition-colors ${
                  isDark
                    ? "border-white/10 bg-[#1a1320]"
                    : "border-border bg-surface shadow-2xs"
                }`}
              >
                <p className="text-xs font-mono uppercase tracking-widest text-primary font-bold">
                  Next Step
                </p>
                <h2
                  className={`text-2xl font-black font-title ${
                    isDark ? "text-white" : "text-foreground"
                  }`}
                >
                  {activeNavLabel}
                </h2>
                <p
                  className={`text-sm max-w-md mx-auto ${
                    isDark ? "text-white/65" : "text-muted"
                  }`}
                >
                  Ready to wire this tab next — just tell me when you want to build{" "}
                  <strong>{activeNavLabel}</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("overview")}
                  className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    isDark
                      ? "bg-white/10 hover:bg-white/15 text-white"
                      : "bg-muted-light hover:bg-border text-foreground"
                  }`}
                >
                  Back to Overview
                </button>
              </div>
            )}
          </main>
        </div>
      </div>
      {/* Floating Bot Assistant with interactive Quick Actions menu */}
      {!agentActive && (
        <div
          className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5"
          onMouseEnter={() => setBotHovered(true)}
          onMouseLeave={() => {
            setBotHovered(false);
            setBotMenuOpen(false);
          }}
        >
          {(botMenuOpen || botHovered) && (
            <div
              className={`w-60 rounded-2xl border p-2 shadow-2xl backdrop-blur-md space-y-1 transition-all ${
                isDark
                  ? "border-white/15 bg-[#1e1625]/95 text-white"
                  : "border-[#26192e]/12 bg-white/95 text-[#26192e]"
              }`}
            >
              <p className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${isDark ? "text-white/45" : "text-[#26192e]/45"}`}>
                Quick Actions
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("grade");
                  setBotMenuOpen(false);
                  setBotHovered(false);
                }}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  isDark ? "hover:bg-white/10" : "hover:bg-[#ff8c12]/10"
                }`}
              >
                Grade Another Paper
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("mistakes");
                  setBotMenuOpen(false);
                  setBotHovered(false);
                }}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  isDark ? "hover:bg-white/10" : "hover:bg-[#ff8c12]/10"
                }`}
              >
                Open Mistake Bank
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("reports");
                  setBotMenuOpen(false);
                  setBotHovered(false);
                }}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  isDark ? "hover:bg-white/10" : "hover:bg-[#ff8c12]/10"
                }`}
              >
                View My Reports
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("papers");
                  setBotMenuOpen(false);
                  setBotHovered(false);
                }}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  isDark ? "hover:bg-white/10" : "hover:bg-[#ff8c12]/10"
                }`}
              >
                Browse Past Papers
              </button>
            </div>
          )}

          <motion.button
            type="button"
            onClick={() => setBotMenuOpen((o) => !o)}
            animate={
              botHovered || botMenuOpen
                ? {
                    rotate: [0, -10, 10, -8, 8, -4, 4, 0],
                    y: [0, -8, 0, -6, 0, -4, 0],
                    scale: [1, 1.07, 1.02, 1.06, 1.02, 1],
                  }
                : { rotate: 0, y: 0, scale: 1 }
            }
            transition={
              botHovered || botMenuOpen
                ? { duration: 0.9, repeat: Infinity, ease: "easeInOut" }
                : { duration: 0.25 }
            }
            className="drop-shadow-lg cursor-pointer"
            aria-label="MarkWise Assistant Quick Actions"
          >
            <MarkWiseBotAvatar
              state="idle"
              mood="happy"
              size={84}
            />
          </motion.button>
        </div>
      )}
    </div>
  );
}
