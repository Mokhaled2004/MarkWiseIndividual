"use client";

import * as React from "react";
import { Download, FileCheck2, ArrowUpRight } from "lucide-react";
import { GradedSubmission } from "./GradePaperView";

interface MyReportsViewProps {
  isDark: boolean;
  submissions: GradedSubmission[];
  searchQuery: string;
  onStartGrading: () => void;
}

export function MyReportsView({
  isDark,
  submissions,
  searchQuery,
  onStartGrading,
}: MyReportsViewProps) {
  const filtered = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return submissions;
    return submissions.filter(
      (s) =>
        s.paper_title.toLowerCase().includes(q) ||
        s.subject_code.toLowerCase().includes(q)
    );
  }, [submissions, searchQuery]);

  if (filtered.length === 0) {
    return (
      <div
        className={`rounded-3xl border border-dashed p-12 text-center space-y-4 ${
          isDark ? "border-white/15 bg-[#1a1320]" : "border-border bg-surface"
        }`}
      >
        <FileCheck2 className="w-8 h-8 text-primary mx-auto" />
        <div className="space-y-1">
          <p className={`text-sm font-bold ${isDark ? "text-white" : "text-foreground"}`}>
            {submissions.length === 0 ? "No graded reports yet" : "No matching reports"}
          </p>
          <p className={`text-xs max-w-sm mx-auto ${isDark ? "text-white/55" : "text-muted"}`}>
            {submissions.length === 0
              ? "Grade your first exam script to unlock your score history and downloadable diagnostic PDFs."
              : "Try another subject or paper title in the search bar."}
          </p>
        </div>
        {submissions.length === 0 && (
          <button
            type="button"
            onClick={onStartGrading}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-bold cursor-pointer"
          >
            <span>Grade a Paper</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className={`rounded-3xl border overflow-hidden ${
        isDark ? "border-white/10 bg-[#1a1320]" : "border-border bg-surface shadow-2xs"
      }`}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr
              className={`border-b text-[11px] uppercase tracking-wider ${
                isDark
                  ? "border-white/10 text-white/50 bg-white/[0.02]"
                  : "border-border text-muted bg-background"
              }`}
            >
              <th className="py-3.5 px-5 font-semibold">Subject</th>
              <th className="py-3.5 px-4 font-semibold">Paper</th>
              <th className="py-3.5 px-4 font-semibold">Score</th>
              <th className="py-3.5 px-4 font-semibold">Date</th>
              <th className="py-3.5 px-5 font-semibold text-right">Diagnostic PDF</th>
            </tr>
          </thead>
          <tbody className={`divide-y ${isDark ? "divide-white/10" : "divide-border/70"}`}>
            {filtered.map((sub) => {
              const pct =
                sub.total_marks > 0 ? Math.round((sub.score / sub.total_marks) * 100) : 0;
              return (
                <tr
                  key={sub.id}
                  className={isDark ? "hover:bg-white/[0.02]" : "hover:bg-background/60"}
                >
                  <td className="py-3.5 px-5 whitespace-nowrap">
                    <span className="px-2.5 py-1 rounded-lg bg-primary/15 text-primary font-mono font-bold text-[11px]">
                      {sub.subject_code}
                    </span>
                  </td>
                  <td
                    className={`py-3.5 px-4 font-bold ${
                      isDark ? "text-white" : "text-foreground"
                    }`}
                  >
                    {sub.paper_title}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap font-mono">
                    <span className="font-black text-primary">
                      {sub.score} / {sub.total_marks}
                    </span>
                    <span className={`ml-2 ${isDark ? "text-white/50" : "text-muted"}`}>
                      ({pct}%)
                    </span>
                  </td>
                  <td
                    className={`py-3.5 px-4 whitespace-nowrap ${
                      isDark ? "text-white/60" : "text-muted"
                    }`}
                  >
                    {new Date(sub.created_at).toLocaleDateString()}
                  </td>
                  <td className="py-3.5 px-5 text-right whitespace-nowrap">
                    <a
                      href={`/api/workspace/reports/${encodeURIComponent(sub.report_id)}/pdf`}
                      target="_blank"
                      rel="noreferrer"
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                        isDark
                          ? "bg-white/10 hover:bg-primary text-white"
                          : "bg-background hover:bg-secondary hover:text-white border border-border text-foreground"
                      }`}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download PDF</span>
                    </a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
