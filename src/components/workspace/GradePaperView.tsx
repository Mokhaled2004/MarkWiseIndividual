"use client";

import * as React from "react";
import {
  FileText,
  UploadCloud,
  CheckCircle2,
  ArrowUpRight,
  Download,
  AlertCircle,
  Sparkles,
  Trash2,
  Layers,
  Clock,
  Award,
  Wand2,
  Filter,
  FileEdit,
  X,
} from "lucide-react";
import { CatLoader } from "@/components/ui/CatLoader";
import { RoundedDropdown } from "@/components/ui/RoundedDropdown";
import { GradingAgentProgress, GradingAgentRun } from "./GradingAgentProgress";

export interface WorkspacePaper {
  id: string;
  board: string;
  qualification: string;
  subjectCode: string;
  subjectTitle: string;
  paperNumber: number;
  session: string;
  variant: number;
  year: number;
  totalMarks: number;
  durationMinutes: number;
  status: string;
  questionsCount: number;
  questionNumbers?: number[];
  paperTitle: string;
}

export interface WorkspaceSubject {
  id: string;
  code: string;
  name: string;
  board: string;
  qualification: string;
  totalMarks: number;
  durationMinutes: number;
  description: string;
  papersCount: number;
}

export interface GradedSubmission {
  id: string;
  paper_id: string;
  paper_title: string;
  subject_code: string;
  report_id: string;
  score: number;
  total_marks: number;
  status: string;
  created_at: string;
}

export type GradingMode = "paper" | "classified" | "blank";

interface GradePaperViewProps {
  isDark: boolean;
  mode: GradingMode;
  searchQuery: string;
  credits: number;
  onGraded: (submission: GradedSubmission, remainingCredits: number) => void;
}

export function GradePaperView({
  isDark,
  mode,
  searchQuery,
  credits,
  onGraded,
}: GradePaperViewProps) {
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [subjects, setSubjects] = React.useState<WorkspaceSubject[]>([]);
  const [papers, setPapers] = React.useState<WorkspacePaper[]>([]);
  const [loadingData, setLoadingData] = React.useState(true);

  // Cascading filters
  const [selectedBoard, setSelectedBoard] = React.useState<string>("ALL");
  const [selectedSubjectCode, setSelectedSubjectCode] = React.useState<string>("");
  const [selectedYear, setSelectedYear] = React.useState<string>("ALL");
  const [selectedSession, setSelectedSession] = React.useState<string>("ALL");
  const [selectedPaperId, setSelectedPaperId] = React.useState<string>("");
  const [selectedQuestionNum, setSelectedQuestionNum] = React.useState<string>("ALL");

  // Multi-file upload & grading state
  const [selectedFiles, setSelectedFiles] = React.useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = React.useState<Record<number, string>>({});
  const [isProcessingFile, setIsProcessingFile] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);
  const [isGrading, setIsGrading] = React.useState(false);
  const [agentRun, setAgentRun] = React.useState<GradingAgentRun | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<GradedSubmission | null>(null);

  React.useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/workspace/subjects").then((r) => r.json()),
      fetch("/api/workspace/papers").then((r) => r.json()),
    ])
      .then(([subData, paperData]) => {
        if (!active) return;
        const subList: WorkspaceSubject[] = Array.isArray(subData?.subjects) ? subData.subjects : [];
        const paperList: WorkspacePaper[] = Array.isArray(paperData?.papers) ? paperData.papers : [];
        setSubjects(subList);
        setPapers(paperList);

        if (subList.length > 0) {
          setSelectedSubjectCode(subList[0].code);
        } else if (paperList.length > 0) {
          setSelectedSubjectCode(paperList[0].subjectCode);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingData(false);
      });
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    setError(null);
    setResult(null);
    if (mode === "blank" && selectedQuestionNum === "ALL") {
      setSelectedQuestionNum("1");
    }
  }, [mode, selectedQuestionNum]);

  // Unique boards from subjects & papers
  const boards = React.useMemo(() => {
    const set = new Set<string>();
    subjects.forEach((s) => s.board && set.add(s.board));
    papers.forEach((p) => p.board && set.add(p.board));
    return ["ALL", ...Array.from(set)];
  }, [subjects, papers]);

  // Filtered subjects by board + top search
  const filteredSubjects = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subjects.filter((s) => {
      if (selectedBoard !== "ALL" && s.board !== selectedBoard) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.board.toLowerCase().includes(q)
      );
    });
  }, [subjects, selectedBoard, searchQuery]);

  React.useEffect(() => {
    if (
      filteredSubjects.length > 0 &&
      !filteredSubjects.some((s) => s.code === selectedSubjectCode)
    ) {
      setSelectedSubjectCode(filteredSubjects[0].code);
    }
  }, [filteredSubjects, selectedSubjectCode]);

  const activeSubject = React.useMemo(
    () =>
      subjects.find((s) => s.code === selectedSubjectCode) ||
      filteredSubjects[0] ||
      null,
    [subjects, selectedSubjectCode, filteredSubjects]
  );

  // Papers belonging to the selected subject
  const subjectPapers = React.useMemo(() => {
    if (!activeSubject) return papers;
    return papers.filter(
      (p) => p.subjectCode.toUpperCase() === activeSubject.code.toUpperCase()
    );
  }, [papers, activeSubject]);

  const availableYears = React.useMemo(() => {
    const set = new Set<string>();
    subjectPapers.forEach((p) => set.add(String(p.year)));
    return ["ALL", ...Array.from(set).sort((a, b) => Number(b) - Number(a))];
  }, [subjectPapers]);

  const availableSessions = React.useMemo(() => {
    const set = new Set<string>();
    subjectPapers.forEach((p) => p.session && set.add(p.session));
    return ["ALL", ...Array.from(set)];
  }, [subjectPapers]);

  React.useEffect(() => {
    setSelectedYear("ALL");
    setSelectedSession("ALL");
  }, [selectedSubjectCode]);

  const filteredPapers = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subjectPapers.filter((p) => {
      if (selectedYear !== "ALL" && String(p.year) !== selectedYear) return false;
      if (selectedSession !== "ALL" && p.session !== selectedSession) return false;
      if (!q) return true;
      return (
        p.paperTitle.toLowerCase().includes(q) ||
        p.subjectCode.toLowerCase().includes(q) ||
        p.session.toLowerCase().includes(q) ||
        String(p.year).includes(q)
      );
    });
  }, [subjectPapers, selectedYear, selectedSession, searchQuery]);

  React.useEffect(() => {
    if (
      filteredPapers.length > 0 &&
      !filteredPapers.some((p) => p.id === selectedPaperId)
    ) {
      const readyPaper = filteredPapers.find((p) => p.questionsCount > 0) || filteredPapers[0];
      setSelectedPaperId(readyPaper.id);
    }
  }, [filteredPapers, selectedPaperId]);

  const selectedPaper = React.useMemo(
    () => filteredPapers.find((p) => p.id === selectedPaperId) || filteredPapers[0] || null,
    [filteredPapers, selectedPaperId]
  );

  // Exact question options based on the selected exam paper
  const questionOptions = React.useMemo(() => {
    const nums =
      selectedPaper?.questionNumbers && selectedPaper.questionNumbers.length > 0
        ? selectedPaper.questionNumbers
        : selectedPaper && selectedPaper.questionsCount > 0
        ? Array.from({ length: selectedPaper.questionsCount }, (_, i) => i + 1)
        : [];

    const qList = nums.map((n) => ({
      value: String(n),
      label: `Question ${n}`,
    }));

    if (mode === "paper") {
      return [{ value: "ALL", label: "Full Exam (All Questions)" }, ...qList];
    }
    return qList.length > 0
      ? qList
      : [{ value: "", label: "No questions ingested" }];
  }, [selectedPaper, mode]);

  // Keep selectedQuestionNum valid when switching papers or modes
  React.useEffect(() => {
    if (questionOptions.length === 0) return;
    if (!questionOptions.some((o) => o.value === selectedQuestionNum)) {
      setSelectedQuestionNum(questionOptions[0].value);
    }
  }, [questionOptions, selectedQuestionNum]);

  const handleFilesPick = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);
    setError(null);
    setResult(null);
    setIsProcessingFile(true);

    setTimeout(() => {
      setSelectedFiles((prev) => {
        const nextFiles = mode === "paper" ? [incoming[0]] : [...prev, ...incoming];
        const nextUrls: Record<number, string> = {};
        nextFiles.forEach((f, idx) => {
          if (f.type.startsWith("image/")) {
            nextUrls[idx] = URL.createObjectURL(f);
          }
        });
        setPreviewUrls(nextUrls);
        return nextFiles;
      });
      setIsProcessingFile(false);
    }, 1500);
  };

  const removeFileAt = (idx: number) => {
    setSelectedFiles((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      const nextUrls: Record<number, string> = {};
      next.forEach((f, i) => {
        if (f.type.startsWith("image/")) {
          nextUrls[i] = URL.createObjectURL(f);
        }
      });
      setPreviewUrls(nextUrls);
      return next;
    });
  };

  const handleSubmit = async () => {
    if (!activeSubject || selectedFiles.length === 0 || isGrading) return;
    if ((mode === "paper" || mode === "blank") && !selectedPaper) return;

    setError(null);
    setResult(null);
    setIsGrading(true);

    const steps =
      mode === "classified"
        ? [
            "Uploading classified image(s)",
            `Searching ${activeSubject.code} question bank`,
            "Transcribing handwritten working",
            "Applying official mark scheme",
            "Generating diagnostic report",
          ]
        : [
            "Uploading script document",
            "Slicing pages & aligning questions",
            "Transcribing handwritten working",
            "Applying official mark scheme",
            "Generating diagnostic PDF",
          ];

    const startedAt = Date.now();
    let stepStartedAt = startedAt;
    const controller = new AbortController();
    abortRef.current = controller;

    setAgentRun({
      id: `run-${startedAt}`,
      title:
        mode === "classified"
          ? `${activeSubject.name} (${activeSubject.code})`
          : selectedPaper?.paperTitle || activeSubject.code,
      subtitle:
        mode === "classified"
          ? "Classified Auto-Match"
          : mode === "blank"
          ? `Blank Paper · Q${selectedQuestionNum}`
          : selectedQuestionNum === "ALL"
          ? "Full Paper"
          : `Question ${selectedQuestionNum}`,
      steps,
      activeStep: 0,
      status: "running",
      startedAt,
      stepDurations: {},
    });

    const stepTimer = setInterval(() => {
      const now = Date.now();
      setAgentRun((prev) => {
        if (!prev || prev.status !== "running") return prev;
        if (prev.activeStep >= prev.steps.length - 1) return prev;
        const dur = now - stepStartedAt;
        stepStartedAt = now;
        return {
          ...prev,
          activeStep: prev.activeStep + 1,
          stepDurations: { ...prev.stepDurations, [prev.activeStep]: dur },
        };
      });
    }, 2200);

    try {
      const formData = new FormData();
      formData.append("mode", mode);
      formData.append("paper_code", activeSubject.code);

      if (mode === "classified") {
        for (const f of selectedFiles) {
          formData.append("files", f);
        }
      } else if (selectedPaper) {
        formData.append("files", selectedFiles[0]);
        formData.append("paper_id", selectedPaper.id);
        formData.append("paper_title", selectedPaper.paperTitle);
        formData.append("question_number", selectedQuestionNum);
      }

      const res = await fetch("/api/workspace/grade", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });
      const data = await res.json();
      clearInterval(stepTimer);

      if (!res.ok) {
        const msg = data?.error || "Failed to grade script.";
        setError(msg);
        setAgentRun((prev) =>
          prev
            ? {
                ...prev,
                status: "error",
                errorMessage: msg,
                finishedAt: Date.now(),
              }
            : null
        );
        return;
      }

      const finishedAt = Date.now();
      setAgentRun((prev) =>
        prev
          ? {
              ...prev,
              activeStep: prev.steps.length,
              status: "done",
              finishedAt,
              stepDurations: {
                ...prev.stepDurations,
                [prev.activeStep]: finishedAt - stepStartedAt,
              },
            }
          : null
      );

      setResult(data.submission);
      onGraded(data.submission, data.credits);
    } catch (err) {
      clearInterval(stepTimer);
      if (err instanceof Error && err.name === "AbortError") {
        setAgentRun((prev) =>
          prev ? { ...prev, status: "cancelled", finishedAt: Date.now() } : null
        );
      } else {
        const msg = "Network error while grading script.";
        setError(msg);
        setAgentRun((prev) =>
          prev ? { ...prev, status: "error", errorMessage: msg, finishedAt: Date.now() } : null
        );
      }
    } finally {
      abortRef.current = null;
      setIsGrading(false);
    }
  };

  if (loadingData) {
    return (
      <div className="py-16 flex justify-center">
        <CatLoader
          size={130}
          message="Loading Subjects & Papers..."
          submessage="Syncing curriculum catalog and available past papers"
        />
      </div>
    );
  }

  const requiresExamPaper = mode === "paper" || mode === "blank";

  return (
    <div className="flex-1 flex flex-col gap-4 min-h-0">
      {/* Main 12-Col Grading Studio */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-0">
        {/* Left Column: Cascading Filtration (Board -> Subject -> Paper) */}
        <div
          className={`lg:col-span-6 rounded-3xl border p-6 flex flex-col gap-4 min-h-0 ${
            isDark
              ? "border-white/10 bg-[#1a1320]"
              : "border-border bg-surface shadow-2xs"
          }`}
        >
          {/* Step 1: Board Filter Pills */}
          <div className="space-y-2">
            <span
              className={`text-xs font-bold flex items-center gap-1.5 ${
                isDark ? "text-white/75" : "text-foreground"
              }`}
            >
              <Filter className="w-3.5 h-3.5 text-primary" />
              1. Exam Board
            </span>
            <div className="flex flex-wrap gap-2">
              {boards.map((board) => {
                const active = selectedBoard === board;
                return (
                  <button
                    key={board}
                    type="button"
                    onClick={() => setSelectedBoard(board)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                      active
                        ? "bg-primary text-white"
                        : isDark
                        ? "bg-white/[0.06] text-white/70 hover:text-white"
                        : "bg-background border border-border text-muted hover:text-foreground"
                    }`}
                  >
                    {board === "ALL" ? "All Boards" : board}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Subject Selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span
                className={`text-xs font-bold flex items-center gap-1.5 ${
                  isDark ? "text-white/75" : "text-foreground"
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-primary" />
                2. Select Subject
              </span>
              <span className={`text-[11px] font-mono ${isDark ? "text-white/50" : "text-muted"}`}>
                {filteredSubjects.length} subject{filteredSubjects.length === 1 ? "" : "s"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredSubjects.map((sub) => {
                const isSelected = activeSubject?.code === sub.code;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setSelectedSubjectCode(sub.code)}
                    className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? "border-primary bg-primary/10"
                        : isDark
                        ? "border-white/10 bg-white/[0.02] hover:bg-white/[0.05]"
                        : "border-border bg-background hover:bg-muted-light"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded bg-primary/15 text-primary font-mono font-bold text-[11px]">
                        {sub.code}
                      </span>
                      <span className={`text-[10px] font-mono ${isDark ? "text-white/55" : "text-muted"}`}>
                        {sub.papersCount} paper{sub.papersCount === 1 ? "" : "s"}
                      </span>
                    </div>
                    <p
                      className={`text-xs font-bold mt-2 truncate ${
                        isDark ? "text-white" : "text-foreground"
                      }`}
                    >
                      {sub.name}
                    </p>
                    <p className={`text-[10px] truncate mt-0.5 ${isDark ? "text-white/50" : "text-muted"}`}>
                      {sub.board}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 3: Exam Paper Selection (Past Paper & Blank Paper modes) */}
          {requiresExamPaper ? (
            <div className="flex-1 flex flex-col gap-3 pt-1 min-h-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`text-xs font-bold ${
                    isDark ? "text-white/75" : "text-foreground"
                  }`}
                >
                  3. Select Exam Paper
                </span>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <div className="w-28">
                    <RoundedDropdown
                      isDark={isDark}
                      value={selectedYear}
                      onChange={setSelectedYear}
                      options={availableYears.map((y) => ({
                        value: y,
                        label: y === "ALL" ? "All Years" : y,
                      }))}
                    />
                  </div>

                  <div className="w-32">
                    <RoundedDropdown
                      isDark={isDark}
                      value={selectedSession}
                      onChange={setSelectedSession}
                      options={availableSessions.map((sess) => ({
                        value: sess,
                        label: sess === "ALL" ? "All Sessions" : sess,
                      }))}
                    />
                  </div>
                </div>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto no-scrollbar pr-1 min-h-0">
                {filteredPapers.length === 0 ? (
                  <p className={`text-xs py-6 text-center ${isDark ? "text-white/55" : "text-muted"}`}>
                    No papers match this filter.
                  </p>
                ) : (
                  filteredPapers.map((p) => {
                    const isSelected = selectedPaper?.id === p.id;
                    const hasQuestions = p.questionsCount > 0;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPaperId(p.id)}
                        className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                          isSelected
                            ? "border-primary bg-primary/10"
                            : isDark
                            ? "border-white/10 bg-white/[0.02] hover:bg-white/[0.05]"
                            : "border-border bg-background hover:bg-muted-light"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs font-bold ${
                              isDark ? "text-white" : "text-foreground"
                            }`}
                          >
                            {p.session} {p.year} — Paper {p.paperNumber}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                              hasQuestions
                                ? "bg-emerald-500/15 text-emerald-500"
                                : "bg-amber-500/15 text-amber-500"
                            }`}
                          >
                            {hasQuestions ? `${p.questionsCount} Qs ready` : "0 Qs ingested"}
                          </span>
                        </div>
                        <div
                          className={`flex items-center gap-3 text-[11px] font-mono mt-1.5 ${
                            isDark ? "text-white/55" : "text-muted"
                          }`}
                        >
                          <span>{p.totalMarks} marks</span>
                          <span>•</span>
                          <span>{p.durationMinutes} min</span>
                          <span>•</span>
                          <span>{p.status}</span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            /* Classified Mode Info */
            <div
              className={`rounded-2xl border p-5 space-y-2 ${
                isDark
                  ? "border-primary/25 bg-primary/10"
                  : "border-primary/25 bg-primary-light"
              }`}
            >
              <p className={`text-xs font-bold flex items-center gap-2 ${isDark ? "text-white" : "text-foreground"}`}>
                <Wand2 className="w-4 h-4 text-primary" />
                Classified Auto-Match Mode
              </p>
              <p className={`text-xs leading-relaxed ${isDark ? "text-white/75" : "text-muted"}`}>
                You selected <strong>{activeSubject?.name || activeSubject?.code}</strong>. Upload
                one or more images of your classified question &amp; working — MarkWise will search
                across all <strong>{activeSubject?.papersCount || 0}</strong> indexed papers to
                identify the exact mark scheme and grade it.
              </p>
            </div>
          )}
        </div>

        {/* Right Column: Spec + Question Scope Dropdown + Upload */}
        <div className="lg:col-span-6 flex flex-col gap-4 min-h-0">
          {/* Specification & Question Scope Card */}
          <div
            className={`rounded-3xl border p-6 space-y-4 ${
              isDark
                ? "border-white/10 bg-[#1a1320]"
                : "border-border bg-surface shadow-2xs"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-widest text-primary font-bold flex items-center gap-1.5">
                  {mode === "classified" ? (
                    <>
                      <Wand2 className="w-3 h-3" /> Classified Auto-Match
                    </>
                  ) : mode === "blank" ? (
                    <>
                      <FileEdit className="w-3 h-3" /> Blank Paper (Known Question)
                    </>
                  ) : (
                    "Selected Paper Spec"
                  )}
                </p>
                <h3
                  className={`text-lg font-black font-title mt-0.5 ${
                    isDark ? "text-white" : "text-foreground"
                  }`}
                >
                  {mode === "classified"
                    ? `${activeSubject?.name || "Select Subject"} (${activeSubject?.code || "—"})`
                    : selectedPaper?.paperTitle || "Select an Exam Paper"}
                </h3>
                <p className={`text-xs mt-0.5 ${isDark ? "text-white/60" : "text-muted"}`}>
                  {mode === "classified"
                    ? `${activeSubject?.board || ""} • ${activeSubject?.qualification || ""}`
                    : selectedPaper
                    ? `${selectedPaper.board} • ${selectedPaper.qualification}`
                    : "Choose a paper on the left"}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-primary/15 text-primary text-[11px] font-bold shrink-0">
                <Sparkles className="w-3 h-3" />
                1 Credit
              </span>
            </div>

            {/* Question Scope / Question Number Dropdown for Past Paper & Blank Paper */}
            {requiresExamPaper && (
              <div
                className={`pt-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isDark ? "border-white/10" : "border-border"
                }`}
              >
                <div>
                  <p className={`text-xs font-bold ${isDark ? "text-white" : "text-foreground"}`}>
                    {mode === "blank" ? "Which Question Did You Solve?" : "Grading Scope"}
                  </p>
                  <p className={`text-[11px] ${isDark ? "text-white/55" : "text-muted"}`}>
                    {mode === "blank"
                      ? "Pick the exact question number from this exam paper."
                      : "Grade the full exam or target a single question."}
                  </p>
                </div>
                <div className="w-full sm:w-56 shrink-0">
                  <RoundedDropdown
                    isDark={isDark}
                    value={selectedQuestionNum}
                    onChange={setSelectedQuestionNum}
                    options={questionOptions}
                  />
                </div>
              </div>
            )}

            <div
              className={`grid grid-cols-3 gap-3 pt-3 border-t text-xs ${
                isDark ? "border-white/10" : "border-border"
              }`}
            >
              <div>
                <p className={`text-[10px] uppercase font-bold ${isDark ? "text-white/45" : "text-muted"}`}>
                  Total Marks
                </p>
                <p className={`font-mono font-bold mt-0.5 flex items-center gap-1 ${isDark ? "text-white" : "text-foreground"}`}>
                  <Award className="w-3.5 h-3.5 text-primary" />
                  {mode === "classified"
                    ? "Auto"
                    : `${selectedPaper?.totalMarks ?? "—"}m`}
                </p>
              </div>
              <div>
                <p className={`text-[10px] uppercase font-bold ${isDark ? "text-white/45" : "text-muted"}`}>
                  Duration
                </p>
                <p className={`font-mono font-bold mt-0.5 flex items-center gap-1 ${isDark ? "text-white" : "text-foreground"}`}>
                  <Clock className="w-3.5 h-3.5 text-primary" />
                  {mode === "classified"
                    ? "Auto-Match"
                    : `${selectedPaper?.durationMinutes ?? "—"} min`}
                </p>
              </div>
              <div>
                <p className={`text-[10px] uppercase font-bold ${isDark ? "text-white/45" : "text-muted"}`}>
                  Indexed
                </p>
                <p className={`font-mono font-bold mt-0.5 ${isDark ? "text-white" : "text-foreground"}`}>
                  {mode === "classified"
                    ? `${activeSubject?.papersCount ?? 0} papers`
                    : `${selectedPaper?.questionsCount ?? 0} Qs`}
                </p>
              </div>
            </div>
          </div>

          {/* Upload Dropzone (stretches to fill remaining right column height) */}
          <div
            className={`flex-1 rounded-3xl border p-6 flex flex-col gap-4 min-h-0 ${
              isDark
                ? "border-white/10 bg-[#1a1320]"
                : "border-border bg-surface shadow-2xs"
            }`}
          >
            <div className="flex items-center justify-between">
              <h2
                className={`text-sm font-bold font-title ${
                  isDark ? "text-white" : "text-foreground"
                }`}
              >
                {mode === "classified"
                  ? "Upload Classified Image(s) or PDF"
                  : mode === "blank"
                  ? `Upload Blank Paper Solution (Q${selectedQuestionNum})`
                  : selectedQuestionNum === "ALL"
                  ? "Upload Full Exam Script"
                  : `Upload Question ${selectedQuestionNum} Script`}
              </h2>
              <span className={`text-[11px] font-mono ${isDark ? "text-white/55" : "text-muted"}`}>
                {credits} credits left
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,application/pdf,image/*"
              multiple={mode !== "paper"}
              className="hidden"
              onChange={(e) => {
                handleFilesPick(e.target.files);
                e.target.value = "";
              }}
            />

            {isProcessingFile ? (
              /* CatLoader Scan Animation State (matching platform) */
              <div
                className={`flex-1 min-h-[160px] p-8 rounded-3xl border-2 flex flex-col items-center justify-center text-center animate-in fade-in duration-200 ${
                  isDark
                    ? "border-primary/30 bg-primary/10"
                    : "border-secondary/20 bg-secondary-light/40"
                }`}
              >
                <CatLoader
                  size={95}
                  message="Scanning & Preparing File..."
                  submessage="Analyzing document structure"
                />
              </div>
            ) : selectedFiles.length > 0 ? (
              /* Uploaded File Preview Card(s) (matching platform) */
              <div className="flex-1 flex flex-col justify-center space-y-2.5 overflow-y-auto no-scrollbar">
                {selectedFiles.map((file, idx) => (
                  <div
                    key={`${file.name}-${idx}`}
                    className={`p-4 sm:p-5 rounded-3xl border-2 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-4 ${
                      isDark
                        ? "border-emerald-500/40 bg-emerald-500/10"
                        : "border-emerald-500/40 bg-emerald-50/30"
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0 w-full sm:w-auto">
                      {previewUrls[idx] ? (
                        <div className="relative w-14 h-14 rounded-2xl overflow-hidden border border-border shadow-xs shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={previewUrls[idx]}
                            alt="Preview"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="w-14 h-14 rounded-2xl bg-secondary text-white flex items-center justify-center shrink-0 shadow-xs">
                          <FileText className="w-7 h-7 text-primary" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p
                            className={`text-xs font-extrabold truncate max-w-[190px] sm:max-w-[260px] ${
                              isDark ? "text-white" : "text-foreground"
                            }`}
                          >
                            {file.name}
                          </p>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                            Ready
                          </span>
                        </div>
                        <p className={`text-[11px] mt-0.5 ${isDark ? "text-white/60" : "text-muted"}`}>
                          {(file.size / (1024 * 1024)).toFixed(2)} MB &bull; {file.type || "Document"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className={`px-3.5 py-1.5 rounded-full border text-[11px] font-bold transition-all cursor-pointer shadow-2xs ${
                          isDark
                            ? "bg-white/10 border-white/15 hover:bg-white/20 text-white"
                            : "bg-surface border-border hover:bg-surface-hover text-foreground"
                        }`}
                      >
                        {mode === "paper" ? "Replace" : "Add More"}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFileAt(idx)}
                        className="w-8 h-8 rounded-full bg-destructive/10 hover:bg-destructive/20 text-destructive flex items-center justify-center transition-all cursor-pointer"
                        title="Remove file"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* Animated Empty Dropzone (matching platform) */
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleFilesPick(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`flex-1 flex flex-col items-center justify-center min-h-[160px] rounded-3xl border-2 border-dashed p-8 text-center transition-all cursor-pointer ${
                  isDragging
                    ? isDark
                      ? "border-primary bg-primary/15 scale-[1.01]"
                      : "border-secondary bg-secondary-light/60 scale-[1.01]"
                    : isDark
                    ? "border-white/15 bg-white/[0.02] hover:border-primary/50"
                    : "border-border hover:border-secondary/40 bg-background/50 hover:bg-background"
                }`}
              >
                <div
                  className={`w-14 h-14 rounded-full flex items-center justify-center mb-3 shadow-2xs ${
                    isDark
                      ? "bg-primary/15 text-primary"
                      : "bg-secondary-light text-secondary"
                  }`}
                >
                  <UploadCloud className="w-6 h-6" />
                </div>
                <p className={`text-xs font-bold ${isDark ? "text-white" : "text-foreground"}`}>
                  {mode === "classified"
                    ? "Drag and drop classified question image(s) or PDF here"
                    : mode === "blank"
                    ? "Drag and drop scanned image(s) or PDF of your blank-paper solution"
                    : "Drag and drop your scanned exam script or PDF here"}
                </p>
                <p className={`text-[11px] mt-1 ${isDark ? "text-white/55" : "text-muted"}`}>
                  Click to browse • Supports PDF, PNG, JPG up to 50MB
                </p>
              </div>
            )}

            {requiresExamPaper && selectedPaper && selectedPaper.questionsCount === 0 && (
              <div
                className={`rounded-xl border px-4 py-2.5 text-xs flex items-center gap-2 ${
                  isDark
                    ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
                    : "border-amber-300 bg-amber-50 text-amber-800"
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  This paper has 0 ingested questions in the database yet — pick a paper with{" "}
                  <strong>Qs ready</strong> for grading.
                </span>
              </div>
            )}

            {error && (
              <div
                className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center gap-2 ${
                  isDark
                    ? "border-rose-500/30 bg-rose-500/10 text-rose-200"
                    : "border-destructive/30 bg-destructive-light text-destructive"
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              {selectedFiles.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setSelectedFiles([])}
                  className={`inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer ${
                    isDark ? "text-white/60 hover:text-rose-300" : "text-muted hover:text-destructive"
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              ) : (
                <span />
              )}

              <button
                type="button"
                disabled={
                  !activeSubject ||
                  selectedFiles.length === 0 ||
                  credits <= 0 ||
                  isGrading ||
                  (requiresExamPaper && !selectedPaper)
                }
                onClick={handleSubmit}
                className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-xs font-bold transition-all shadow-md active:scale-95 disabled:opacity-50 cursor-pointer ${
                  isDark
                    ? "bg-white hover:bg-white/90 text-[#120d16]"
                    : "bg-secondary hover:bg-secondary-hover text-white"
                }`}
              >
                <span>
                  {isGrading
                    ? "Grading..."
                    : mode === "classified"
                    ? "Auto-Match & Grade"
                    : mode === "blank"
                    ? `Grade Q${selectedQuestionNum}`
                    : selectedQuestionNum === "ALL"
                    ? "Grade Full Paper"
                    : `Grade Question ${selectedQuestionNum}`}
                </span>
                <ArrowUpRight className="w-4 h-4 text-primary" />
              </button>
            </div>
          </div>

          {/* Grading Result Banner */}
          {result && (
            <div
              className={`rounded-3xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                isDark
                  ? "border-emerald-500/30 bg-emerald-500/10"
                  : "border-success/30 bg-success-light"
              }`}
            >
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-500 shrink-0 mt-0.5" />
                <div>
                  <p className={`text-sm font-black font-title ${isDark ? "text-white" : "text-foreground"}`}>
                    {result.paper_title} Graded!
                  </p>
                  <p className={`text-xs mt-0.5 ${isDark ? "text-white/75" : "text-muted"}`}>
                    Score:{" "}
                    <strong className="font-mono text-primary">
                      {result.score} / {result.total_marks}
                    </strong>
                  </p>
                </div>
              </div>

              <a
                href={`/api/workspace/reports/${encodeURIComponent(result.report_id)}/pdf`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-secondary hover:bg-secondary-hover text-white text-xs font-bold shrink-0"
              >
                <Download className="w-4 h-4 text-primary" />
                <span>Diagnostic PDF</span>
              </a>
            </div>
          )}
        </div>
      </div>

      <GradingAgentProgress
        run={agentRun}
        isDark={isDark}
        onDismiss={() => setAgentRun(null)}
        onCancel={() => abortRef.current?.abort()}
      />
    </div>
  );
}
