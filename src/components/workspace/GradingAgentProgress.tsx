"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CatLoader } from "@/components/ui/CatLoader";

export interface GradingAgentRun {
  id: string;
  title: string;
  subtitle?: string;
  steps: string[];
  activeStep: number;
  status: "running" | "done" | "error" | "cancelled";
  errorMessage?: string;
  startedAt: number;
  finishedAt?: number;
  stepDurations: Record<number, number>;
}

interface GradingAgentProgressProps {
  run: GradingAgentRun | null;
  isDark: boolean;
  onDismiss: () => void;
  onCancel: () => void;
}

function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatStepMs(ms: number): string {
  if (ms < 1000) return `${Math.max(100, Math.round(ms))}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function GradingAgentProgress({
  run,
  isDark,
  onDismiss,
  onCancel,
}: GradingAgentProgressProps) {
  const [minimized, setMinimized] = useState(false);
  const [now, setNow] = useState<number>(0);

  useEffect(() => {
    if (!run) return;
    setNow(Date.now());
    if (run.status !== "running") return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [run]);

  if (!run) return null;

  const elapsedMs = Math.max(0, (run.finishedAt ?? (now || run.startedAt)) - run.startedAt);
  const remainingCount =
    run.status === "done"
      ? 0
      : Math.max(1, run.steps.length - run.activeStep);

  const headerLabel =
    run.status === "done"
      ? "Grading complete"
      : run.status === "cancelled"
      ? "Grading cancelled"
      : run.status === "error"
      ? "Grading paused"
      : `${remainingCount} step${remainingCount === 1 ? "" : "s"} left`;

  const currentStepText =
    run.status === "done"
      ? run.steps[run.steps.length - 1]
      : run.steps[Math.min(run.activeStep, run.steps.length - 1)] || "Processing...";

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.96 }}
        transition={{ duration: 0.2 }}
        className="fixed bottom-5 right-5 z-50"
      >
        {minimized ? (
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className={`flex items-center gap-2.5 px-3.5 py-2 rounded-full border shadow-xl text-xs font-semibold transition-all cursor-pointer ${
              isDark
                ? "bg-[#1a1320] border-white/15 text-white hover:bg-[#231a2b]"
                : "bg-surface border-border/90 text-foreground hover:bg-surface-hover"
            }`}
          >
            {run.status === "running" ? (
              <CatLoader inline size={22} speed={2} />
            ) : run.status === "done" ? (
              <span className="w-4 h-4 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.8} d="M5 13l4 4L19 7" />
                </svg>
              </span>
            ) : (
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
            )}
            <span className="max-w-[170px] truncate">{currentStepText}</span>
            <span className={`text-[11px] font-mono font-bold ${isDark ? "text-white/55" : "text-muted"}`}>
              {formatElapsed(elapsedMs)}
            </span>
          </button>
        ) : (
          <div
            className={`w-[332px] sm:w-[360px] rounded-2xl border shadow-2xl p-4 space-y-3 ${
              isDark
                ? "bg-[#1a1320] border-white/15 text-white"
                : "bg-surface border-border/80 text-foreground"
            }`}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {run.status === "running" ? (
                  <CatLoader inline size={24} speed={2} />
                ) : run.status === "done" ? (
                  <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                    </svg>
                  </span>
                ) : (
                  <span className="w-5 h-5 rounded-full bg-rose-500 text-white flex items-center justify-center shrink-0">
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </span>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold leading-tight">{headerLabel}</p>
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md border ${
                        isDark
                          ? "text-white/65 bg-white/[0.04] border-white/10"
                          : "text-muted bg-background border-border/60"
                      }`}
                    >
                      {formatElapsed(elapsedMs)}
                    </span>
                  </div>
                  <p className={`text-[11px] truncate ${isDark ? "text-white/55" : "text-muted"}`}>
                    {run.title}
                    {run.subtitle ? ` · ${run.subtitle}` : ""}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {run.status === "running" && (
                  <button
                    type="button"
                    onClick={onCancel}
                    title="Cancel grading"
                    className="px-2 py-1 rounded-md bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-[10px] font-bold transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMinimized(true)}
                  aria-label="Minimize progress"
                  className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                    isDark
                      ? "bg-white/[0.06] hover:bg-white/15 text-white/60 hover:text-white"
                      : "bg-surface-hover hover:bg-muted-light text-muted hover:text-foreground"
                  }`}
                >
                  <span className="w-2.5 h-0.5 bg-current rounded-full translate-y-0.5" />
                </button>
                {run.status !== "running" && (
                  <button
                    type="button"
                    onClick={onDismiss}
                    aria-label="Dismiss progress"
                    className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                      isDark
                        ? "bg-white/[0.06] hover:bg-white/15 text-white/60 hover:text-white"
                        : "bg-surface-hover hover:bg-muted-light text-muted hover:text-foreground"
                    }`}
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>
            </div>

            {/* Steps */}
            <div className="space-y-1.5">
              {run.steps.map((label, idx) => {
                const isDone = run.status === "done" || idx < run.activeStep;
                const isActive = run.status === "running" && idx === run.activeStep;
                const isErrorStep =
                  (run.status === "error" || run.status === "cancelled") && idx === run.activeStep;
                const stepDur = run.stepDurations[idx];

                if (isActive) {
                  return (
                    <motion.div
                      key={label}
                      layout
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-full border shadow-2xs ${
                        isDark
                          ? "border-white/15 bg-white/[0.04]"
                          : "border-border bg-background/80"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <CatLoader inline size={20} speed={2} />
                        <span className="text-xs font-semibold truncate">{label}</span>
                      </div>
                    </motion.div>
                  );
                }

                if (isErrorStep) {
                  return (
                    <div
                      key={label}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-2xl border border-rose-500/40 bg-rose-500/10"
                    >
                      <span className="w-4 h-4 rounded-full bg-rose-500 text-white flex items-center justify-center shrink-0">
                        <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </span>
                      <span className="text-xs font-semibold text-rose-500 truncate">{label}</span>
                    </div>
                  );
                }

                return (
                  <div key={label} className="flex items-center justify-between gap-2 px-3 py-1.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isDone ? (
                        <span className="w-4 h-4 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                          <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                          </svg>
                        </span>
                      ) : (
                        <span
                          className={`w-4 h-4 rounded-full border border-dashed shrink-0 ${
                            isDark ? "border-white/25" : "border-muted/45"
                          }`}
                        />
                      )}
                      <span
                        className={`text-xs truncate ${
                          isDone
                            ? isDark
                              ? "text-white/80 font-medium"
                              : "text-foreground/75 font-medium"
                            : isDark
                            ? "text-white/45"
                            : "text-muted"
                        }`}
                      >
                        {label}
                      </span>
                    </div>
                    {isDone && stepDur !== undefined && (
                      <span className={`text-[10px] font-mono shrink-0 ${isDark ? "text-white/45" : "text-muted"}`}>
                        {formatStepMs(stepDur)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {run.status === "error" && run.errorMessage && (
              <p className="text-[11px] font-medium text-rose-500 bg-rose-500/10 rounded-xl px-3 py-2">
                {run.errorMessage}
              </p>
            )}
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
