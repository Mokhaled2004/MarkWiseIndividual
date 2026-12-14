"use client";

import * as React from "react";
import type { EChartsOption } from "echarts";
import { AnimatePresence, motion } from "framer-motion";
import { CatLoader } from "@/components/ui/CatLoader";
import { RoundedDropdown, type DropdownOption } from "@/components/ui/RoundedDropdown";
import type { MistakeTimelinePoint, TrackedMistake } from "@/lib/mistakeCategorizer";
import {
  type SortBy,
  type StatusFilter,
  truncate,
} from "@/components/mistakes/types";
import {
  buildCategoryBarOption,
  buildDonutOption,
  buildHeatmapOption,
  buildProgressionOption,
  buildQuestionOption,
  buildStudentOption,
  buildUnitOption,
} from "@/components/mistakes/mistakeChartOptions";
import { MistakeChartsGrid } from "@/components/mistakes/MistakeChartsGrid";
import { MistakeCard } from "@/components/mistakes/MistakeCard";
import { MistakeActionModal } from "@/components/mistakes/MistakeActionModal";

interface SyllabusTreeNode {
  subjectCode: string;
  chapterNumber: string;
  chapterLabel: string;
  subsections: Array<{ specRef: string; subNumber: string; title: string }>;
}

interface MistakeBankViewProps {
  isDark: boolean;
  searchQuery: string;
  onStartGrading: () => void;
}

export function MistakeBankView({
  isDark,
  searchQuery,
  onStartGrading,
}: MistakeBankViewProps) {
  const [mistakes, setMistakes] = React.useState<TrackedMistake[]>([]);
  const [timeline, setTimeline] = React.useState<MistakeTimelinePoint[]>([]);
  const [syllabusTree, setSyllabusTree] = React.useState<SyllabusTreeNode[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [subjectFilter, setSubjectFilter] = React.useState("ALL");
  const [paperFilter, setPaperFilter] = React.useState("ALL");
  const [unitFilter, setUnitFilter] = React.useState("ALL");
  const [categoryFilter, setCategoryFilter] = React.useState("ALL");
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("ALL");
  const [modeFilter, setModeFilter] = React.useState("ALL");
  const [sortBy, setSortBy] = React.useState<SortBy>("recent");
  const [localSearch, setLocalSearch] = React.useState("");
  const [filterOpen, setFilterOpen] = React.useState(false);
  const filterRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const [showCharts, setShowCharts] = React.useState(true);
  const [expandedIds, setExpandedIds] = React.useState<Set<string>>(new Set());
  const [conqueredIds, setConqueredIds] = React.useState<Set<string>>(new Set());
  const [actionModalTarget, setActionModalTarget] = React.useState<TrackedMistake | null>(null);
  const [visibleCount, setVisibleCount] = React.useState(12);

  React.useEffect(() => {
    let active = true;
    setIsLoading(true);
    fetch("/api/workspace/mistakes")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Failed to load Mistake Bank.");
        if (!active) return;
        const list: TrackedMistake[] = Array.isArray(data?.mistakes) ? data.mistakes : [];
        setMistakes(list);
        setTimeline(Array.isArray(data?.timeline) ? data.timeline : []);
        setSyllabusTree(Array.isArray(data?.syllabusTree) ? data.syllabusTree : []);
        setConqueredIds(new Set(list.filter((m) => m.status === "CONQUERED").map((m) => m.id)));
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load Mistake Bank.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const enriched = React.useMemo(
    () =>
      mistakes.map((m) =>
        conqueredIds.has(m.id) ? { ...m, status: "CONQUERED" as const } : m
      ),
    [mistakes, conqueredIds]
  );

  const subjectUnitTree = React.useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const m of enriched) {
      const s = (m.subjectCode || "").toUpperCase();
      const u = (m.unitCode || m.subjectCode || "").toUpperCase();
      if (!s) continue;
      if (!map.has(s)) map.set(s, new Set());
      if (u) map.get(s)!.add(u);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([subject, units]) => ({ subject, units: Array.from(units).sort() }));
  }, [enriched]);
  const unitCodeNames = React.useMemo(
    () => Array.from(new Set(enriched.map((m) => (m.unitCode || m.subjectCode || "").toUpperCase()).filter(Boolean))).sort(),
    [enriched]
  );
  const paperNames = React.useMemo(
    () => Array.from(new Set(enriched.map((m) => m.paperTitle).filter(Boolean))).sort(),
    [enriched]
  );
  const unitNames = React.useMemo(
    () => Array.from(new Set(enriched.map((m) => m.unitTitle).filter(Boolean))).sort(),
    [enriched]
  );
  const categoryList = React.useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    for (const m of enriched) {
      const e = map.get(m.category) || { label: m.categoryLabel, count: 0 };
      e.count += 1;
      map.set(m.category, e);
    }
    return Array.from(map.entries()).map(([key, v]) => ({ key, label: v.label, count: v.count }));
  }, [enriched]);

  const subjectOptions: DropdownOption[] = React.useMemo(() => {
    const opts: DropdownOption[] = [
      { value: "ALL", label: `All Subjects (${subjectUnitTree.length})` },
    ];
    for (const { subject, units } of subjectUnitTree) {
      const subCount = enriched.filter((m) => m.subjectCode.toUpperCase() === subject).length;
      opts.push({
        value: `SUBJECT:${subject}`,
        label: subject,
        isGroup: true,
        depth: 0,
        badge: subCount > 0 ? String(subCount) : undefined,
      });
      for (const u of units) {
        const uCount = enriched.filter(
          (m) => m.subjectCode.toUpperCase() === subject && (m.unitCode || m.subjectCode).toUpperCase() === u
        ).length;
        opts.push({
          value: `UNIT:${u}`,
          label: u,
          depth: 1,
          badge: uCount > 0 ? String(uCount) : undefined,
        });
      }
    }
    return opts;
  }, [subjectUnitTree, enriched]);
  const paperOptions: DropdownOption[] = React.useMemo(
    () => [
      { value: "ALL", label: `All Papers (${paperNames.length})` },
      ...paperNames.map((p) => ({ value: p, label: p })),
    ],
    [paperNames]
  );
  const unitOptions: DropdownOption[] = React.useMemo(() => {
    let activeUnitCodes: Set<string>;
    if (subjectFilter.startsWith("UNIT:")) {
      activeUnitCodes = new Set([subjectFilter.slice(5).toUpperCase()]);
    } else if (subjectFilter.startsWith("SUBJECT:")) {
      const s = subjectFilter.slice(8).toUpperCase();
      const entry = subjectUnitTree.find((x) => x.subject === s);
      activeUnitCodes = new Set(entry ? entry.units : []);
    } else {
      activeUnitCodes = new Set(unitCodeNames);
    }

    const relevantChapters = syllabusTree.filter(
      (ch) => activeUnitCodes.size === 0 || activeUnitCodes.has(ch.subjectCode.toUpperCase())
    );
    const multiUnit = new Set(relevantChapters.map((c) => c.subjectCode)).size > 1;

    const opts: DropdownOption[] = [
      {
        value: "ALL",
        label: `All Chapters / Units (${relevantChapters.length || unitNames.length})`,
      },
    ];

    const coveredUnits = new Set<string>();
    const matchesUnitCode = (m: TrackedMistake, uCode: string) =>
      (m.unitCode || m.subjectCode || "").toUpperCase() === uCode.toUpperCase();

    for (const ch of relevantChapters) {
      const subTitleSet = new Set(ch.subsections.map((s) => s.title));
      const chapterMistakes = enriched.filter(
        (m) =>
          matchesUnitCode(m, ch.subjectCode) &&
          (m.unitTitle === ch.chapterLabel ||
            subTitleSet.has(m.unitTitle) ||
            m.unitTitle.startsWith(`${ch.chapterNumber}.`))
      );
      coveredUnits.add(ch.chapterLabel);

      opts.push({
        value: `CHAPTER:${ch.subjectCode}:${ch.chapterNumber}`,
        label: multiUnit ? `[${ch.subjectCode}] ${ch.chapterLabel}` : ch.chapterLabel,
        isGroup: true,
        depth: 0,
        badge: chapterMistakes.length > 0 ? String(chapterMistakes.length) : undefined,
      });

      for (const sub of ch.subsections) {
        coveredUnits.add(sub.title);
        const subCount = enriched.filter(
          (m) => matchesUnitCode(m, ch.subjectCode) && m.unitTitle === sub.title
        ).length;
        opts.push({
          value: sub.title,
          label: sub.title,
          depth: 1,
          badge: subCount > 0 ? String(subCount) : undefined,
        });
      }
    }

    for (const u of unitNames) {
      if (!coveredUnits.has(u)) {
        const count = enriched.filter((m) => m.unitTitle === u).length;
        opts.push({
          value: u,
          label: u,
          isGroup: true,
          depth: 0,
          badge: count > 0 ? String(count) : undefined,
        });
      }
    }

    return opts;
  }, [syllabusTree, subjectFilter, subjectUnitTree, unitCodeNames, unitNames, enriched]);
  const categoryOptions: DropdownOption[] = React.useMemo(
    () => [
      { value: "ALL", label: `All Mistake Types (${categoryList.length})` },
      ...categoryList.map((c) => ({ value: c.key, label: `${c.label} (${c.count})` })),
    ],
    [categoryList]
  );
  const modeOptions: DropdownOption[] = React.useMemo(
    () => [
      { value: "ALL", label: "All Modes" },
      { value: "pastpaper", label: "Past Paper" },
      { value: "classified", label: "Classified" },
      { value: "blank", label: "Blank Paper" },
    ],
    []
  );
  const sortOptions: DropdownOption[] = React.useMemo(
    () => [
      { value: "recent", label: "Sort: Most Recent" },
      { value: "lost", label: "Sort: Highest Marks Lost" },
      { value: "repeated", label: "Sort: Repeated First" },
    ],
    []
  );

  const q = (localSearch || searchQuery).trim().toLowerCase();
  const filtered = React.useMemo(() => {
    const list = enriched.filter((m) => {
      if (subjectFilter !== "ALL") {
        if (subjectFilter.startsWith("UNIT:")) {
          const u = subjectFilter.slice(5).toUpperCase();
          if ((m.unitCode || m.subjectCode || "").toUpperCase() !== u) return false;
        } else if (subjectFilter.startsWith("SUBJECT:")) {
          const s = subjectFilter.slice(8).toUpperCase();
          if (m.subjectCode.toUpperCase() !== s) return false;
        } else if (m.subjectCode !== subjectFilter) {
          return false;
        }
      }
      if (paperFilter !== "ALL" && m.paperTitle !== paperFilter) return false;
      if (unitFilter !== "ALL") {
        if (unitFilter.startsWith("CHAPTER:")) {
          const [, uCode, chNum] = unitFilter.split(":");
          const ch = syllabusTree.find(
            (c) => c.subjectCode === uCode && c.chapterNumber === chNum
          );
          const subTitles = new Set(ch?.subsections.map((s) => s.title) || []);
          const belongs =
            (m.unitCode || m.subjectCode || "").toUpperCase() === uCode &&
            (m.unitTitle === ch?.chapterLabel ||
              subTitles.has(m.unitTitle) ||
              m.unitTitle.startsWith(`${chNum}.`));
          if (!belongs) return false;
        } else if (m.unitTitle !== unitFilter) {
          return false;
        }
      }
      if (categoryFilter !== "ALL" && m.category !== categoryFilter) return false;
      if (modeFilter !== "ALL" && m.assignmentType !== modeFilter) return false;
      if (statusFilter !== "ALL" && m.status !== statusFilter) return false;
      if (q) {
        const hay = `${m.categoryLabel} ${m.paperTitle} ${m.examinerReason} ${m.unitTitle} ${m.subjectCode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === "recent") sorted.sort((a, b) => b.timestamp - a.timestamp);
    else if (sortBy === "lost") sorted.sort((a, b) => b.marksLost - a.marksLost);
    else
      sorted.sort((a, b) => {
        const ra = a.status === "REPEATED" ? 1 : 0;
        const rb = b.status === "REPEATED" ? 1 : 0;
        return rb - ra || b.marksLost - a.marksLost;
      });
    return sorted;
  }, [enriched, subjectFilter, paperFilter, unitFilter, categoryFilter, modeFilter, statusFilter, q, sortBy, syllabusTree]);

  const filteredTimeline = React.useMemo(
    () =>
      timeline.filter((t) => {
        if (modeFilter !== "ALL" && t.assignmentType !== modeFilter) return false;
        return true;
      }),
    [timeline, modeFilter]
  );

  const totalCount = filtered.length;
  const repeatedCount = filtered.filter((m) => m.status === "REPEATED").length;
  const conqueredCount = filtered.filter((m) => m.status === "CONQUERED").length;
  const monitoredCount = totalCount - repeatedCount - conqueredCount;
  const totalLost = filtered.reduce((s, m) => s + m.marksLost, 0);

  const categoryStats = React.useMemo(() => {
    const map = new Map<string, { label: string; lost: number; count: number; repeated: number }>();
    for (const m of filtered) {
      const e = map.get(m.category) || { label: m.categoryLabel, lost: 0, count: 0, repeated: 0 };
      e.lost += m.marksLost;
      e.count += 1;
      if (m.status === "REPEATED") e.repeated += 1;
      map.set(m.category, e);
    }
    return Array.from(map.values()).sort((a, b) => b.lost - a.lost);
  }, [filtered]);

  const unitStats = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const m of filtered) map.set(m.unitTitle, (map.get(m.unitTitle) || 0) + m.marksLost);
    return Array.from(map.entries()).map(([unit, lost]) => ({ unit, lost }));
  }, [filtered]);

  const progressionOption: EChartsOption = React.useMemo(
    () => buildProgressionOption(filteredTimeline, false),
    [filteredTimeline]
  );
  const donutOption: EChartsOption = React.useMemo(
    () => buildDonutOption(repeatedCount, monitoredCount, conqueredCount, totalCount),
    [repeatedCount, monitoredCount, conqueredCount, totalCount]
  );
  const categoryBarOption: EChartsOption = React.useMemo(
    () => buildCategoryBarOption(categoryStats),
    [categoryStats]
  );
  const unitOption: EChartsOption = React.useMemo(() => buildUnitOption(unitStats), [unitStats]);
  const questionOption: EChartsOption = React.useMemo(() => buildQuestionOption(filtered), [filtered]);
  const heatmapOption: EChartsOption = React.useMemo(
    () => buildHeatmapOption(filtered, unitNames, categoryList),
    [filtered, unitNames, categoryList]
  );
  const studentOption: EChartsOption = React.useMemo(() => buildStudentOption(filtered), [filtered]);

  const toggleExpand = (id: string) =>
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleConquered = async (id: string) => {
    const nextConquered = !conqueredIds.has(id);
    setConqueredIds((prev) => {
      const next = new Set(prev);
      if (nextConquered) next.add(id);
      else next.delete(id);
      return next;
    });
    try {
      await fetch("/api/workspace/mistakes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mistakeKey: id, resolved: nextConquered }),
      });
    } catch {
      // keep optimistic UI
    }
  };

  const activeFilterCount =
    (subjectFilter !== "ALL" ? 1 : 0) +
    (paperFilter !== "ALL" ? 1 : 0) +
    (unitFilter !== "ALL" ? 1 : 0) +
    (categoryFilter !== "ALL" ? 1 : 0) +
    (modeFilter !== "ALL" ? 1 : 0) +
    (statusFilter !== "ALL" ? 1 : 0) +
    (localSearch.trim() ? 1 : 0);

  const clearAllFilters = () => {
    setSubjectFilter("ALL");
    setPaperFilter("ALL");
    setUnitFilter("ALL");
    setCategoryFilter("ALL");
    setModeFilter("ALL");
    setStatusFilter("ALL");
    setLocalSearch("");
  };

  if (isLoading) {
    return (
      <div className="py-16 flex justify-center">
        <CatLoader
          size={130}
          message="Loading Your Mistake Bank..."
          submessage="Analyzing your graded papers & error patterns"
        />
      </div>
    );
  }

  if (error) {
    return (
      <div
        className={`rounded-3xl border p-8 text-center ${
          isDark ? "border-rose-500/30 bg-rose-500/10 text-rose-200" : "border-destructive/30 bg-destructive-light text-destructive"
        }`}
      >
        <p className="text-sm font-bold">{error}</p>
      </div>
    );
  }

  if (enriched.length === 0) {
    return (
      <div
        className={`rounded-3xl border border-dashed p-12 text-center space-y-3 ${
          isDark ? "border-white/15 bg-[#1a1320]" : "border-border bg-surface"
        }`}
      >
        <p className={`text-base font-bold ${isDark ? "text-white" : "text-foreground"}`}>
          No mistakes recorded yet
        </p>
        <p className={`text-xs max-w-md mx-auto ${isDark ? "text-white/55" : "text-muted"}`}>
          Grade a past paper or classified question first — every lost mark will automatically appear here with examiner diagnostics and an action plan.
        </p>
        <button
          type="button"
          onClick={onStartGrading}
          className="px-5 py-2.5 rounded-full bg-[#26192e] hover:bg-[#3a2747] text-white text-xs font-bold cursor-pointer"
        >
          Grade a Paper
        </button>
      </div>
    );
  }

  const visible = filtered.slice(0, visibleCount);

  return (
    <div className="space-y-6">
      {/* Top Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-widest text-primary">
            Adaptive Error Memory
          </p>
          <p className={`text-xs mt-0.5 ${isDark ? "text-white/60" : "text-muted"}`}>
            Track repeated mistakes across your graded papers and mark them conquered as you improve.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCharts((v) => !v)}
          className={`h-9 px-4 rounded-full border text-xs font-bold cursor-pointer ${
            isDark
              ? "border-white/15 bg-white/5 text-white hover:bg-white/10"
              : "border-border bg-surface text-foreground hover:bg-surface-hover"
          }`}
        >
          {showCharts ? "Hide Charts" : "Show Charts"}
        </button>
      </div>

      {/* KPI Strip (Platform Style) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0 }}
          className={`p-4 rounded-3xl border shadow-2xs flex items-center justify-between gap-3 ${
            isDark ? "border-white/10 bg-[#1a1320]" : "bg-surface border-border/80"
          }`}
        >
          <div>
            <p className={`text-[10px] font-extrabold uppercase tracking-wider ${isDark ? "text-white/55" : "text-muted"}`}>
              Tracked Pitfalls
            </p>
            <p className={`text-2xl font-black font-title mt-1 ${isDark ? "text-white" : "text-foreground"}`}>
              {totalCount}
            </p>
          </div>
          <span className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
            isDark ? "bg-white/10 text-white" : "bg-secondary/10 text-secondary"
          }`}>
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          </span>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.05 }}
          className={`p-4 rounded-3xl border shadow-2xs flex items-center justify-between gap-3 ${
            isDark ? "border-white/10 bg-[#1a1320]" : "bg-surface border-border/80"
          }`}
        >
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-rose-600">
              Repeated Patterns
            </p>
            <p className="text-2xl font-black font-title text-rose-600 mt-1">{repeatedCount}</p>
          </div>
          <span className="w-10 h-10 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center shrink-0">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </span>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.1 }}
          className={`p-4 rounded-3xl border shadow-2xs flex items-center justify-between gap-3 ${
            isDark ? "border-white/10 bg-[#1a1320]" : "bg-surface border-border/80"
          }`}
        >
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-primary">
              Recoverable Marks
            </p>
            <p className="text-2xl font-black font-title text-primary mt-1">-{totalLost} pts</p>
          </div>
          <span className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </span>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.15 }}
          className={`p-4 rounded-3xl border shadow-2xs flex items-center justify-between gap-3 ${
            isDark ? "border-white/10 bg-[#1a1320]" : "bg-surface border-border/80"
          }`}
        >
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600">
              Conquered / Improved
            </p>
            <p className="text-2xl font-black font-title text-emerald-600 mt-1">{conqueredCount}</p>
          </div>
          <span className="w-10 h-10 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </span>
        </motion.div>
      </div>

      {/* Unified Search + Filter Card (Platform Style, Single-User Scoped) */}
      <div
        className={`p-4 rounded-3xl border shadow-2xs space-y-3 ${
          isDark ? "border-white/10 bg-[#1a1320]" : "bg-surface border-border/80"
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          {/* Search input */}
          <div className="relative flex-1">
            <span className={`absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none ${isDark ? "text-white/45" : "text-muted"}`}>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </span>
            <input
              type="text"
              value={localSearch}
              placeholder="Search mistake types, chapters, papers…"
              onChange={(e) => {
                setLocalSearch(e.target.value);
                setVisibleCount(12);
              }}
              className={`w-full h-10 pl-11 pr-9 rounded-full border text-xs outline-hidden transition-all ${
                isDark
                  ? "bg-[#120d16] border-white/15 text-white placeholder:text-white/40 focus:border-primary"
                  : "bg-background border-border text-foreground placeholder:text-muted/60 focus:border-secondary focus:ring-2 focus:ring-secondary/10"
              }`}
            />
            {localSearch && (
              <button
                type="button"
                onClick={() => setLocalSearch("")}
                className="absolute inset-y-0 right-3 my-auto w-6 h-6 rounded-full hover:bg-surface-hover flex items-center justify-center text-muted cursor-pointer"
                aria-label="Clear search"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          {/* Filter popover button */}
          <div ref={filterRef} className="relative">
            <button
              type="button"
              onClick={() => setFilterOpen((v) => !v)}
              className={`h-10 px-4 rounded-full border text-xs font-bold flex items-center gap-2 cursor-pointer transition-all ${
                filterOpen || activeFilterCount > 0
                  ? "bg-secondary text-white border-secondary"
                  : isDark
                  ? "bg-[#120d16] text-white border-white/15 hover:bg-white/10"
                  : "bg-background text-foreground border-border hover:bg-surface-hover"
              }`}
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h18l-7 8.5V19l-4 2v-8.5L3 4z" />
              </svg>
              Filters
              {activeFilterCount > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-white text-[10px] font-extrabold flex items-center justify-center">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {filterOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.98 }}
                  transition={{ duration: 0.16 }}
                  className={`absolute left-0 lg:right-0 lg:left-auto mt-2 z-40 w-[min(92vw,380px)] rounded-3xl border shadow-2xl p-4 space-y-4 ${
                    isDark ? "bg-[#1a1320] border-white/15" : "bg-surface border-border"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <p className={`text-sm font-extrabold ${isDark ? "text-white" : "text-foreground"}`}>
                      Filter mistakes
                    </p>
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="text-[11px] font-bold text-muted hover:text-foreground underline cursor-pointer"
                    >
                      Clear all
                    </button>
                  </div>

                  {/* Mistake Type */}
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted mb-1.5">
                      Mistake Type
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {categoryList.map((c) => (
                        <button
                          key={c.key}
                          type="button"
                          onClick={() => setCategoryFilter((prev) => (prev === c.key ? "ALL" : c.key))}
                          className={`px-3 py-1.5 rounded-full text-[11px] font-bold border cursor-pointer transition-all ${
                            categoryFilter === c.key
                              ? "bg-rose-600 text-white border-rose-600"
                              : isDark
                              ? "bg-[#120d16] text-white/75 border-white/15 hover:text-white"
                              : "bg-background text-muted border-border hover:text-foreground"
                          }`}
                        >
                          {c.label} · {c.count}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => setFilterOpen(false)}
                      className="px-5 py-2 rounded-full bg-secondary text-white text-xs font-bold cursor-pointer"
                    >
                      Show {filtered.length} result{filtered.length === 1 ? "" : "s"}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Inline Pill Dropdowns (Subjects, Papers, Chapters Tree) */}
          <div className="min-w-[160px]">
            <RoundedDropdown
              isDark={isDark}
              options={subjectOptions}
              value={subjectFilter}
              onChange={setSubjectFilter}
              className="[&>button]:h-10 [&>button]:py-0 [&>button]:rounded-full [&>button]:text-xs"
            />
          </div>
          <div className="min-w-[190px]">
            <RoundedDropdown
              isDark={isDark}
              options={paperOptions}
              value={paperFilter}
              onChange={setPaperFilter}
              className="[&>button]:h-10 [&>button]:py-0 [&>button]:rounded-full [&>button]:text-xs"
            />
          </div>
          <div className="min-w-[210px]">
            <RoundedDropdown
              isDark={isDark}
              alignRight
              options={unitOptions}
              value={unitFilter}
              onChange={setUnitFilter}
              className="[&>button]:h-10 [&>button]:py-0 [&>button]:rounded-full [&>button]:text-xs"
            />
          </div>
        </div>

        {/* Quick Mode Pills */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { id: "ALL", label: "All Types" },
            { id: "pastpaper", label: "Past Paper" },
            { id: "classified", label: "Classified" },
            { id: "blank", label: "Blank Paper" },
          ].map((m) => {
            const active = modeFilter === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setModeFilter(m.id)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition-all ${
                  active
                    ? m.id === "ALL"
                      ? "bg-secondary text-white border-secondary"
                      : "bg-primary text-white border-primary"
                    : isDark
                    ? "bg-[#120d16] text-white/70 border-white/15 hover:text-white"
                    : "bg-background text-muted border-border hover:text-foreground"
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Bottom row: active chips + segmented Sort & Status pills */}
        <div
          className={`pt-3 border-t flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
            isDark ? "border-white/10" : "border-border/60"
          }`}
        >
          <div className="flex items-center gap-2 flex-wrap">
            {activeFilterCount === 0 && (
              <span className={`text-[11px] font-semibold ${isDark ? "text-white/55" : "text-muted"}`}>
                Showing all tracked mistakes
              </span>
            )}
            {subjectFilter !== "ALL" && (
              <FilterChip label={subjectFilter.replace(/^(SUBJECT|UNIT):/, "")} onClear={() => setSubjectFilter("ALL")} isDark={isDark} />
            )}
            {paperFilter !== "ALL" && (
              <FilterChip label={truncate(paperFilter, 24)} onClear={() => setPaperFilter("ALL")} isDark={isDark} />
            )}
            {unitFilter !== "ALL" && (
              <FilterChip label={truncate(unitFilter.replace(/^CHAPTER:[^:]+:/, "Chapter "), 26)} onClear={() => setUnitFilter("ALL")} isDark={isDark} />
            )}
            {categoryFilter !== "ALL" && (
              <FilterChip
                label={categoryList.find((c) => c.key === categoryFilter)?.label || categoryFilter}
                onClear={() => setCategoryFilter("ALL")}
                isDark={isDark}
              />
            )}
            {modeFilter !== "ALL" && (
              <FilterChip label={modeFilter} onClear={() => setModeFilter("ALL")} isDark={isDark} />
            )}
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-[11px] font-bold text-muted hover:text-foreground underline cursor-pointer"
              >
                Clear all
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Segmented Sort */}
            <div
              className={`flex items-center h-10 border rounded-full p-1 gap-1 ${
                isDark ? "bg-[#120d16] border-white/15" : "bg-background border-border"
              }`}
            >
              {(
                [
                  { id: "recent", label: "Recent" },
                  { id: "lost", label: "Most Lost" },
                  { id: "repeated", label: "Repeated First" },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSortBy(s.id)}
                  className={`h-full px-3 rounded-full text-[11px] font-bold cursor-pointer transition-all ${
                    sortBy === s.id
                      ? "bg-primary text-white shadow-2xs"
                      : isDark
                      ? "text-white/65 hover:text-white"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* Segmented Status */}
            <div
              className={`flex items-center h-10 border rounded-full p-1 gap-1 ${
                isDark ? "bg-[#120d16] border-white/15" : "bg-background border-border"
              }`}
            >
              {(
                [
                  { id: "ALL", label: "All" },
                  { id: "REPEATED", label: "Repeated" },
                  { id: "MONITORED", label: "Monitored" },
                  { id: "CONQUERED", label: "Conquered" },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className={`h-full px-3 rounded-full text-[11px] font-bold cursor-pointer transition-all ${
                    statusFilter === st.id
                      ? "bg-secondary text-white shadow-2xs"
                      : isDark
                      ? "text-white/65 hover:text-white"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ECharts Analytics Grid (same charts as Platform, single-user scoped) */}
      <MistakeChartsGrid
        show={showCharts}
        filteredTimeline={filteredTimeline}
        showStudentChart={false}
        progressionOption={progressionOption}
        donutOption={donutOption}
        categoryBarOption={categoryBarOption}
        unitOption={unitOption}
        questionOption={questionOption}
        heatmapOption={heatmapOption}
        studentOption={studentOption}
      />

      {/* Mistake Cards List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <p className={`text-xs font-bold ${isDark ? "text-white/70" : "text-muted"}`}>
            Showing {visible.length} of {filtered.length} mistake{filtered.length === 1 ? "" : "s"}
          </p>
        </div>

        {visible.length === 0 ? (
          <div
            className={`rounded-3xl border border-dashed p-8 text-center ${
              isDark ? "border-white/15 bg-[#1a1320]" : "border-border bg-surface"
            }`}
          >
            <p className={`text-sm font-bold ${isDark ? "text-white" : "text-foreground"}`}>
              No mistakes match the current filters
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visible.map((m) => (
              <MistakeCard
                key={m.id}
                mistake={m}
                isExpanded={expandedIds.has(m.id)}
                isConquered={conqueredIds.has(m.id)}
                isStudent={true}
                searchQuery={searchQuery}
                onToggleExpand={() => toggleExpand(m.id)}
                onToggleConquered={() => toggleConquered(m.id)}
                onOpenPlan={() => setActionModalTarget(m)}
              />
            ))}
          </div>
        )}

        {filtered.length > visibleCount && (
          <div className="pt-2 flex justify-center">
            <button
              type="button"
              onClick={() => setVisibleCount((c) => c + 12)}
              className="px-5 py-2 rounded-full bg-[#26192e] hover:bg-[#3a2747] text-white text-xs font-bold cursor-pointer"
            >
              Load More ({filtered.length - visibleCount} remaining)
            </button>
          </div>
        )}
      </div>

      <MistakeActionModal mistake={actionModalTarget} onClose={() => setActionModalTarget(null)} />
    </div>
  );
}

function FilterChip({
  label,
  onClear,
  isDark,
}: {
  label: string;
  onClear: () => void;
  isDark: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
        isDark
          ? "bg-white/10 border-white/15 text-white"
          : "bg-secondary-light border-secondary/20 text-secondary"
      }`}
    >
      {label}
      <button
        type="button"
        onClick={onClear}
        className="hover:opacity-70 cursor-pointer"
        aria-label={`Remove ${label} filter`}
      >
        ×
      </button>
    </span>
  );
}
