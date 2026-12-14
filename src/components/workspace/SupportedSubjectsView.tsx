"use client";

import * as React from "react";
import { BookOpen, Clock, Award, FileText, ArrowUpRight } from "lucide-react";
import { CatLoader } from "@/components/ui/CatLoader";

interface SubjectUnitItem {
  unitCode: string;
  label: string;
  papersCount: number;
}

interface SupportedSubject {
  id: string;
  code: string;
  name: string;
  board: string;
  qualification: string;
  totalMarks: number;
  durationMinutes: number;
  description: string;
  papersCount: number;
  units?: SubjectUnitItem[];
}

interface SupportedSubjectsViewProps {
  isDark: boolean;
  searchQuery: string;
  onSelectGrade: (subjectCode: string, unitCode?: string) => void;
}

export function SupportedSubjectsView({
  isDark,
  searchQuery,
  onSelectGrade,
}: SupportedSubjectsViewProps) {
  const [subjects, setSubjects] = React.useState<SupportedSubject[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    fetch("/api/workspace/subjects")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Failed to load subjects");
        if (active) setSubjects(Array.isArray(data?.subjects) ? data.subjects : []);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load subjects");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return subjects;
    return subjects.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.board.toLowerCase().includes(q) ||
        s.qualification.toLowerCase().includes(q)
    );
  }, [subjects, searchQuery]);

  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <CatLoader
          size={130}
          message="Loading Supported Subjects..."
          submessage="Fetching curriculum catalog from shared database"
        />
      </div>
    );
  }

  if (error) {
    return (
      <div
        className={`rounded-3xl border p-8 text-center space-y-2 ${
          isDark
            ? "border-rose-500/30 bg-rose-500/10 text-rose-200"
            : "border-destructive/30 bg-destructive-light text-destructive"
        }`}
      >
        <p className="text-sm font-bold">{error}</p>
      </div>
    );
  }

  if (filtered.length === 0) {
    return (
      <div
        className={`rounded-3xl border border-dashed p-12 text-center space-y-2 ${
          isDark ? "border-white/15 bg-[#1a1320]" : "border-border bg-surface"
        }`}
      >
        <BookOpen className="w-7 h-7 text-primary mx-auto" />
        <p className={`text-sm font-bold ${isDark ? "text-white" : "text-foreground"}`}>
          No matching subjects found
        </p>
        <p className={`text-xs ${isDark ? "text-white/55" : "text-muted"}`}>
          Try a different subject code or exam board in the search bar above.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
      {filtered.map((sub) => (
        <div
          key={sub.id}
          className={`rounded-2xl border p-6 flex flex-col justify-between gap-5 transition-all ${
            isDark
              ? "border-white/10 bg-[#1a1320] hover:border-primary/40"
              : "border-border bg-surface hover:border-primary/40 shadow-2xs"
          }`}
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <span className="px-2.5 py-1 rounded-lg bg-primary/15 border border-primary/25 text-primary text-xs font-black font-mono">
                {sub.code}
              </span>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                  isDark
                    ? "border-white/10 bg-white/[0.04] text-white/75"
                    : "border-border bg-background text-muted"
                }`}
              >
                {sub.papersCount} Paper{sub.papersCount === 1 ? "" : "s"}
              </span>
            </div>

            <div>
              <h3
                className={`text-lg font-black font-title leading-snug ${
                  isDark ? "text-white" : "text-foreground"
                }`}
              >
                {sub.name}
              </h3>
              <p className={`text-xs mt-0.5 ${isDark ? "text-white/60" : "text-muted"}`}>
                {sub.board} • {sub.qualification}
              </p>
            </div>

            {sub.units && sub.units.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {sub.units.map((u) => (
                  <button
                    key={u.unitCode}
                    type="button"
                    onClick={() => onSelectGrade(sub.code, u.unitCode)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      isDark
                        ? "border-white/15 bg-white/[0.05] text-white hover:border-primary hover:text-primary"
                        : "border-border bg-background text-foreground hover:border-primary hover:text-primary"
                    }`}
                  >
                    <span>{u.label}</span>
                    {u.label !== u.unitCode && (
                      <span className="font-mono text-[10px] opacity-60">{u.unitCode}</span>
                    )}
                    <span className="opacity-50">({u.papersCount})</span>
                  </button>
                ))}
              </div>
            )}

            {sub.description &&
              !sub.description.toLowerCase().includes(sub.name.toLowerCase()) && (
              <p
                className={`text-xs leading-relaxed line-clamp-3 ${
                  isDark ? "text-white/65" : "text-muted"
                }`}
              >
                {sub.description}
              </p>
            )}
          </div>

          <div className="space-y-4">
            <div
              className={`flex items-center justify-between text-[11px] font-mono pt-3 border-t ${
                isDark ? "border-white/10 text-white/60" : "border-border text-muted"
              }`}
            >
              <span className="inline-flex items-center gap-1">
                <Award className="w-3.5 h-3.5 text-primary" />
                {sub.totalMarks} marks
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {sub.durationMinutes} min
              </span>
              <span className="inline-flex items-center gap-1">
                <FileText className="w-3.5 h-3.5" />
                {sub.papersCount} ready
              </span>
            </div>

            {sub.units && sub.units.length > 0 ? (
              <div className="flex flex-col gap-2">
                {sub.units.map((u) => (
                  <button
                    key={u.unitCode}
                    type="button"
                    onClick={() => onSelectGrade(sub.code, u.unitCode)}
                    className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      isDark
                        ? "bg-white/[0.07] hover:bg-primary text-white"
                        : "bg-background hover:bg-secondary hover:text-white border border-border text-foreground"
                    }`}
                  >
                    <span>
                      Grade {u.label}
                      {u.label !== u.unitCode ? ` (${u.unitCode})` : ""}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onSelectGrade(sub.code)}
                className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  isDark
                    ? "bg-white/[0.07] hover:bg-primary text-white"
                    : "bg-background hover:bg-secondary hover:text-white border border-border text-foreground"
                }`}
              >
                <span>Grade {sub.code} Script</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
