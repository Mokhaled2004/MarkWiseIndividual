"use client";

import * as React from "react";
import type { EChartsOption } from "echarts";
import { CatLoader } from "@/components/ui/CatLoader";
import { RoundedDropdown, type DropdownOption } from "@/components/ui/RoundedDropdown";
import type { MistakeTimelinePoint, TrackedMistake } from "@/lib/mistakeCategorizer";
import {
  type SortBy,
  type StatusFilter,
  TYPE_LABELS,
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
  const [unitFilter, setUnitFilter] = React.useState("ALL");
  const [categoryFilter, setCategoryFilter] = React.useState("ALL");
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("ALL");
  const [modeFilter, setModeFilter] = React.useState("ALL");
  const [sortBy, setSortBy] = React.useState<SortBy>("recent");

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

  const subjectNames = React.useMemo(
    () => Array.from(new Set(enriched.map((m) => m.subjectCode).filter(Boolean))).sort(),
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

  const subjectOptions: DropdownOption[] = React.useMemo(
    () => [
      { value: "ALL", label: `All Subjects (${subjectNames.length})` },
      ...subjectNames.map((s) => ({ value: s, label: s })),
    ],
    [subjectNames]
  );
  const unitOptions: DropdownOption[] = React.useMemo(() => {
    const activeSubjects = new Set(
      subjectFilter !== "ALL"
        ? [subjectFilter.toUpperCase()]
        : subjectNames.map((s) => s.toUpperCase())
    );
    const relevantChapters = syllabusTree.filter(
      (ch) => activeSubjects.size === 0 || activeSubjects.has(ch.subjectCode.toUpperCase())
    );
    const multiSubject = new Set(relevantChapters.map((c) => c.subjectCode)).size > 1;

    const opts: DropdownOption[] = [
      {
        value: "ALL",
        label: `All Chapters / Units (${relevantChapters.length || unitNames.length})`,
      },
    ];

    const coveredUnits = new Set<string>();
    const matchesSubFilter = (m: TrackedMistake, subCode: string) =>
      m.subjectCode.toUpperCase() === subCode.toUpperCase();

    for (const ch of relevantChapters) {
      const subTitleSet = new Set(ch.subsections.map((s) => s.title));
      const chapterMistakes = enriched.filter(
        (m) =>
          matchesSubFilter(m, ch.subjectCode) &&
          (m.unitTitle === ch.chapterLabel ||
            subTitleSet.has(m.unitTitle) ||
            m.unitTitle.startsWith(`${ch.chapterNumber}.`))
      );
      coveredUnits.add(ch.chapterLabel);

      opts.push({
        value: `CHAPTER:${ch.subjectCode}:${ch.chapterNumber}`,
        label: multiSubject ? `[${ch.subjectCode}] ${ch.chapterLabel}` : ch.chapterLabel,
        isGroup: true,
        depth: 0,
        badge: chapterMistakes.length > 0 ? String(chapterMistakes.length) : undefined,
      });

      for (const sub of ch.subsections) {
        coveredUnits.add(sub.title);
        const subCount = enriched.filter(
          (m) => matchesSubFilter(m, ch.subjectCode) && m.unitTitle === sub.title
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
  }, [syllabusTree, subjectFilter, subjectNames, unitNames, enriched]);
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

  const q = searchQuery.trim().toLowerCase();
  const filtered = React.useMemo(() => {
    const list = enriched.filter((m) => {
      if (subjectFilter !== "ALL" && m.subjectCode !== subjectFilter) return false;
      if (unitFilter !== "ALL") {
        if (unitFilter.startsWith("CHAPTER:")) {
          const [, subCode, chNum] = unitFilter.split(":");
          const ch = syllabusTree.find(
            (c) => c.subjectCode === subCode && c.chapterNumber === chNum
          );
          const subTitles = new Set(ch?.subsections.map((s) => s.title) || []);
          const belongs =
            m.subjectCode.toUpperCase() === subCode &&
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
  }, [enriched, subjectFilter, unitFilter, categoryFilter, modeFilter, statusFilter, q, sortBy, syllabusTree]);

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
    (unitFilter !== "ALL" ? 1 : 0) +
    (categoryFilter !== "ALL" ? 1 : 0) +
    (modeFilter !== "ALL" ? 1 : 0) +
    (statusFilter !== "ALL" ? 1 : 0);

  const clearAllFilters = () => {
    setSubjectFilter("ALL");
    setUnitFilter("ALL");
    setCategoryFilter("ALL");
    setModeFilter("ALL");
    setStatusFilter("ALL");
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

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Mistakes", value: totalCount, accent: isDark ? "text-white" : "text-foreground" },
          { label: "Repeated Patterns", value: repeatedCount, accent: "text-rose-500" },
          { label: "Conquered", value: conqueredCount, accent: "text-emerald-500" },
          { label: "Total Marks Lost", value: totalLost, accent: "text-primary" },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className={`rounded-2xl border p-4 ${
              isDark ? "border-white/10 bg-[#1a1320]" : "border-border/80 bg-surface shadow-2xs"
            }`}
          >
            <p className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? "text-white/50" : "text-muted"}`}>
              {kpi.label}
            </p>
            <p className={`text-2xl font-black font-mono mt-1 ${kpi.accent}`}>{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Single-user Filter Bar */}
      <div
        className={`rounded-3xl border p-4 space-y-3 ${
          isDark ? "border-white/10 bg-[#1a1320]" : "border-border/80 bg-surface shadow-2xs"
        }`}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <RoundedDropdown options={subjectOptions} value={subjectFilter} onChange={setSubjectFilter} />
          <RoundedDropdown options={unitOptions} value={unitFilter} onChange={setUnitFilter} />
          <RoundedDropdown options={categoryOptions} value={categoryFilter} onChange={setCategoryFilter} />
          <RoundedDropdown options={modeOptions} value={modeFilter} onChange={setModeFilter} />
          <RoundedDropdown options={sortOptions} value={sortBy} onChange={(v) => setSortBy(v as SortBy)} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(["ALL", "REPEATED", "MONITORED", "CONQUERED"] as StatusFilter[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                  statusFilter === st
                    ? "bg-[#26192e] text-white"
                    : isDark
                    ? "bg-white/5 text-white/70 hover:bg-white/10"
                    : "bg-background text-muted hover:text-foreground border border-border"
                }`}
              >
                {st === "ALL"
                  ? "All Statuses"
                  : st === "REPEATED"
                  ? "Repeated"
                  : st === "MONITORED"
                  ? "Monitored"
                  : "Conquered"}
              </button>
            ))}
          </div>

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
            >
              Clear {activeFilterCount} filter{activeFilterCount === 1 ? "" : "s"}
            </button>
          )}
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
