"use client";

import * as React from "react";
import * as echarts from "echarts";
import { ArrowUpRight, Target } from "lucide-react";

export interface ChapterQuestionStat {
  question_number: number;
  chapter_title: string;
  marks_awarded: number;
  total_marks: number;
}

export interface MistakeDetailItem {
  label: string; // e.g. "Q3(e)"
  chapter: string;
  detail: string;
  category: "procedure" | "silly" | "blank";
}

interface S1AnalyticsChartsProps {
  isDark: boolean;
  questions: ChapterQuestionStat[];
  errorCounts: { blank: number; procedure: number; silly: number };
  mistakeDetails?: MistakeDetailItem[];
  onPracticeChapter: (chapterTitle: string) => void;
}

export function S1AnalyticsCharts({
  isDark,
  questions,
  errorCounts,
  mistakeDetails,
  onPracticeChapter,
}: S1AnalyticsChartsProps) {
  const radarRef = React.useRef<HTMLDivElement>(null);
  const donutRef = React.useRef<HTMLDivElement>(null);
  const onPracticeRef = React.useRef(onPracticeChapter);
  onPracticeRef.current = onPracticeChapter;

  const [activeCategory, setActiveCategory] = React.useState<"procedure" | "silly" | "blank" | null>(null);

  const sorted = React.useMemo(() => {
    return [...questions].sort((a, b) => {
      const pa = a.total_marks > 0 ? a.marks_awarded / a.total_marks : 0;
      const pb = b.total_marks > 0 ? b.marks_awarded / b.total_marks : 0;
      return pa - pb;
    });
  }, [questions]);

  const sortedKey = React.useMemo(
    () => sorted.map((q) => `${q.question_number}:${q.marks_awarded}/${q.total_marks}:${q.chapter_title}`).join("|"),
    [sorted]
  );

  const resolvedMistakes = React.useMemo(() => {
    return mistakeDetails ?? [];
  }, [mistakeDetails]);

  const filteredMistakes = React.useMemo(() => {
    if (!activeCategory) return [];
    return resolvedMistakes.filter((m) => m.category === activeCategory);
  }, [activeCategory, resolvedMistakes]);

  const weakest = sorted[0] || null;

  // Apache ECharts: Radar Chart (distinct from PDF's horizontal bar chart!)
  React.useEffect(() => {
    if (!radarRef.current || sorted.length === 0) return;
    const chart = echarts.init(radarRef.current);

    const indicators = sorted.map((q) => ({
      name: `Q${q.question_number} · ${q.chapter_title}`,
      max: 100,
    }));
    const pctValues = sorted.map((q) =>
      q.total_marks > 0 ? Math.round((q.marks_awarded / q.total_marks) * 100) : 0
    );

    chart.setOption({
      animationDuration: 450,
      tooltip: {
        trigger: "item",
        confine: true,
        backgroundColor: isDark ? "#26192e" : "#ffffff",
        borderColor: isDark ? "rgba(255,255,255,0.12)" : "#e5e0d8",
        textStyle: { color: isDark ? "#fff" : "#26192e", fontSize: 12 },
        formatter: () => {
          const lines = sorted.map((q, idx) => {
            const pct = pctValues[idx];
            return `<div style="display:flex;justify-content:space-between;gap:14px;line-height:1.6"><span><b>Q${q.question_number}</b> ${q.chapter_title}</span><span style="font-weight:700">${q.marks_awarded}/${q.total_marks} (${pct}%)</span></div>`;
          });
          return `<div style="font-weight:800;margin-bottom:4px">Chapter Mastery</div>${lines.join("")}`;
        },
      },
      radar: {
        radius: "58%",
        indicator: indicators,
        axisName: {
          color: isDark ? "rgba(255,255,255,0.85)" : "#26192e",
          fontSize: 10,
          fontWeight: 600,
          width: 115,
          overflow: "break",
        },
        splitArea: {
          areaStyle: {
            color: isDark
              ? ["rgba(255,255,255,0.03)", "rgba(255,255,255,0.01)"]
              : ["rgba(38,25,46,0.03)", "rgba(255,140,18,0.02)"],
          },
        },
        splitLine: {
          lineStyle: { color: isDark ? "rgba(255,255,255,0.1)" : "rgba(38,25,46,0.1)" },
        },
        axisLine: {
          lineStyle: { color: isDark ? "rgba(255,255,255,0.1)" : "rgba(38,25,46,0.1)" },
        },
      },
      series: [
        {
          name: "Chapter Mastery (%)",
          type: "radar",
          symbol: "circle",
          symbolSize: 6,
          lineStyle: { width: 2.5, color: "#ff8c12" },
          itemStyle: { color: "#ff8c12" },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: "rgba(255,140,18,0.38)" },
              { offset: 1, color: "rgba(38,25,46,0.12)" },
            ]),
          },
          data: [{ value: pctValues, name: "Score %" }],
        },
      ],
    });

    const onResize = () => chart.resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      chart.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortedKey, isDark]);

  // Apache ECharts: Clickable Mistake Category Donut Chart
  React.useEffect(() => {
    if (!donutRef.current) return;
    const chart = echarts.init(donutRef.current);
    const totalErr = errorCounts.blank + errorCounts.procedure + errorCounts.silly;

    chart.setOption({
      animationDuration: 450,
      tooltip: {
        trigger: "item",
        backgroundColor: isDark ? "#26192e" : "#ffffff",
        borderColor: isDark ? "rgba(255,255,255,0.12)" : "#e5e0d8",
        textStyle: { color: isDark ? "#fff" : "#26192e", fontSize: 12 },
        formatter: "{b}: <b>{c}</b><br/><span style='opacity:0.65;font-size:10px'>Click to inspect questions</span>",
      },
      title: {
        text: String(totalErr),
        subtext: "lost",
        left: "center",
        top: "33%",
        itemGap: 2,
        textStyle: { color: isDark ? "#ffffff" : "#26192e", fontSize: 16, fontWeight: 800 },
        subtextStyle: { color: isDark ? "rgba(255,255,255,0.5)" : "#8c8279", fontSize: 9, fontWeight: 600 },
      },
      series: [
        {
          type: "pie",
          radius: ["60%", "84%"],
          center: ["50%", "50%"],
          itemStyle: { borderRadius: 8, borderColor: isDark ? "#1a1320" : "#ffffff", borderWidth: 3 },
          label: { show: false },
          data:
            totalErr > 0
              ? [
                  { value: errorCounts.procedure, name: "Wrong Procedure", cat: "procedure", itemStyle: { color: isDark ? "#9f7aea" : "#26192e" } },
                  { value: errorCounts.silly, name: "Silly Slips", cat: "silly", itemStyle: { color: "#ff8c12" } },
                  { value: errorCounts.blank, name: "Blank Parts", cat: "blank", itemStyle: { color: isDark ? "#64748b" : "#cfc6bc" } },
                ]
              : [{ value: 1, name: "No Errors", itemStyle: { color: "#5b3a70" } }],
        },
      ],
    });

    chart.on("click", (params: any) => {
      const cat = params?.data?.cat as "procedure" | "silly" | "blank" | undefined;
      if (cat) setActiveCategory((prev) => (prev === cat ? null : cat));
    });

    const onResize = () => chart.resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      chart.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errorCounts.blank, errorCounts.procedure, errorCounts.silly, isDark]);

  const catMeta: Array<{
    key: "procedure" | "silly" | "blank";
    label: string;
    count: number;
    dot: string;
    text: string;
  }> = [
    { key: "procedure", label: "Wrong Procedure", count: errorCounts.procedure, dot: isDark ? "bg-[#9f7aea]" : "bg-[#26192e]", text: isDark ? "text-white/90" : "text-[#26192e]" },
    { key: "silly", label: "Silly Slips", count: errorCounts.silly, dot: "bg-[#ff8c12]", text: isDark ? "text-amber-300" : "text-[#c96a00]" },
    { key: "blank", label: "Blank Parts", count: errorCounts.blank, dot: isDark ? "bg-slate-500" : "bg-[#cfc6bc]", text: isDark ? "text-white/60" : "text-[#8c8279]" },
  ];

  return (
    <div
      className={`rounded-3xl border p-5 space-y-4 ${
        isDark ? "border-white/10 bg-[#1a1320]" : "border-border bg-surface shadow-2xs"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className={`text-xs font-bold ${isDark ? "text-white" : "text-foreground"}`}>
            S1 Topic Mastery Radar &amp; Mistake Explorer
          </p>
          <p className={`text-[10px] mt-0.5 ${isDark ? "text-white/50" : "text-muted"}`}>
            Live analytics · click any mistake type below to inspect questions
          </p>
        </div>
        {weakest && (
          <button
            type="button"
            onClick={() => onPracticeRef.current(weakest.chapter_title)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#ff8c12] hover:bg-[#e57a08] text-white text-[11px] font-bold shadow-xs transition-colors cursor-pointer shrink-0"
          >
            <Target className="w-3.5 h-3.5" />
            Practice Weakest
          </button>
        )}
      </div>

      {/* Radar Chart (unique visual — not duplicating the PDF bar chart!) */}
      <div ref={radarRef} className="w-full h-[225px]" />

      {/* Clickable Mistake Donut + Legend */}
      <div
        className={`pt-3 border-t grid grid-cols-12 gap-3 items-center ${
          isDark ? "border-white/10" : "border-border"
        }`}
      >
        <div className="col-span-5">
          <div ref={donutRef} className="w-full h-[115px]" />
        </div>
        <div className="col-span-7 space-y-1.5">
          {catMeta.map((c) => {
            const selected = activeCategory === c.key;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => setActiveCategory((prev) => (prev === c.key ? null : c.key))}
                className={`w-full flex items-center justify-between text-xs px-2.5 py-1.5 rounded-xl border transition-all cursor-pointer ${
                  selected
                    ? isDark
                      ? "border-[#ff8c12]/60 bg-[#ff8c12]/15"
                      : "border-[#ff8c12]/50 bg-[#ff8c12]/10"
                    : "border-transparent hover:bg-black/5 dark:hover:bg-white/5"
                }`}
              >
                <span className={`flex items-center gap-2 font-semibold ${c.text}`}>
                  <span className={`w-2.5 h-2.5 rounded-full ${c.dot}`} />
                  {c.label}
                </span>
                <span className="font-mono font-bold">{c.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Expandable Mistake Details (shown when clicking a mistake category) */}
      {activeCategory && (
        <div
          className={`rounded-2xl border p-3 space-y-2 ${
            isDark ? "border-white/10 bg-white/[0.03]" : "border-[#26192e]/10 bg-[#fbf9f5]"
          }`}
        >
          <div className="flex items-center justify-between">
            <p className={`text-[11px] font-bold ${isDark ? "text-white" : "text-[#26192e]"}`}>
              {activeCategory === "procedure"
                ? "Wrong Procedure Details"
                : activeCategory === "silly"
                ? "Silly Slips Details"
                : "Blank Parts Details"}
            </p>
            <button
              type="button"
              onClick={() => setActiveCategory(null)}
              className="text-[10px] font-bold text-primary cursor-pointer"
            >
              Close
            </button>
          </div>
          {filteredMistakes.length === 0 ? (
            <p className="text-[11px] text-muted py-1">No items in this category.</p>
          ) : (
            <div className="space-y-1.5">
              {filteredMistakes.map((m, idx) => (
                <div
                  key={`${m.label}-${idx}`}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                    isDark ? "border-white/10 bg-white/[0.03]" : "border-border bg-white"
                  }`}
                >
                  <div className="min-w-0">
                    <p className={`text-xs font-bold ${isDark ? "text-white" : "text-[#26192e]"}`}>
                      {m.label}{" "}
                      <span className={`font-normal text-[11px] ${isDark ? "text-white/55" : "text-muted"}`}>
                        · {m.chapter}
                      </span>
                    </p>
                    <p className={`text-[11px] truncate ${isDark ? "text-white/65" : "text-muted"}`}>
                      {m.detail}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPracticeRef.current(m.chapter)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ff8c12]/15 hover:bg-[#ff8c12] text-[#b85800] hover:text-white text-[10px] font-bold shrink-0 transition-colors cursor-pointer"
                  >
                    Practice
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Per-Question Rows with inline Practice button beside each question */}
      <div className="space-y-1.5 pt-1">
        {sorted.map((q) => {
          const pct = q.total_marks > 0 ? Math.round((q.marks_awarded / q.total_marks) * 100) : 0;
          const badge =
            pct >= 80
              ? isDark
                ? "bg-purple-500/20 text-purple-200"
                : "bg-[#26192e]/10 text-[#26192e]"
              : pct >= 50
              ? "bg-[#ff8c12]/15 text-[#c26300]"
              : "bg-rose-500/15 text-rose-600";
          return (
            <div
              key={q.question_number}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                isDark ? "border-white/10 bg-white/[0.02]" : "border-border bg-white"
              }`}
            >
              <div className="min-w-0">
                <p className={`text-xs font-bold truncate ${isDark ? "text-white/90" : "text-[#26192e]"}`}>
                  Q{q.question_number} · {q.chapter_title}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-full ${badge}`}>
                  {q.marks_awarded}/{q.total_marks} · {pct}%
                </span>
                <button
                  type="button"
                  onClick={() => onPracticeRef.current(q.chapter_title)}
                  className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-full bg-[#ff8c12]/15 hover:bg-[#ff8c12] text-[#b85800] hover:text-white text-[10px] font-bold transition-colors cursor-pointer"
                >
                  Practice
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
