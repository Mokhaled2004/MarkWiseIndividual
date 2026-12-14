"use client";

import * as React from "react";
import {
  FileText,
  UploadCloud,
  CheckCircle2,
  ArrowUpRight,
  Download,
  AlertCircle,
  Coins,
  Trash2,
  Layers,
  Clock,
  Award,
  Wand2,
  ChevronDown,
  ChevronRight,
  FileEdit,
  X,
} from "lucide-react";
import { CatLoader } from "@/components/ui/CatLoader";
import { RoundedDropdown } from "@/components/ui/RoundedDropdown";
import { GradingAgentProgress, GradingAgentRun } from "./GradingAgentProgress";
import { WorkedSolutionsModal } from "./WorkedSolutionsModal";
import { GradeBoundariesViewModal } from "./GradeBoundariesViewModal";
import { S1AnalyticsCharts } from "./S1AnalyticsCharts";
import { ChapterPracticeModal } from "./ChapterPracticeModal";
import { annotateMarkedPaperPdf } from "@/lib/marked-paper";
import { DEFAULT_STAMP_CONFIG } from "@/lib/stamper";

export interface WorkspacePaper {
  id: string;
  board: string;
  qualification: string;
  subjectCode: string;
  unitCode?: string;
  unitName?: string;
  subjectTitle: string;
  paperNumber: number;
  session: string;
  variant: string;
  year: number;
  totalMarks: number;
  durationMinutes: number;
  status: string;
  questionsCount: number;
  questionNumbers?: number[];
  gradeBoundaries?: Record<string, number | null> | null;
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
  onAgentActiveChange?: (active: boolean) => void;
  onResultStateChange?: (hasResult: boolean) => void;
  resetResultSignal?: number;
  initialSubjectCode?: string;
  initialUnitCode?: string;
  filterKey?: number;
}

export function GradePaperView({
  isDark,
  mode,
  searchQuery,
  credits,
  onGraded,
  onAgentActiveChange,
  onResultStateChange,
  resetResultSignal,
  initialSubjectCode,
  initialUnitCode,
  filterKey,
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
  const [selectedUnitCode, setSelectedUnitCode] = React.useState<string>("ALL");
  const [sessionMenuOpen, setSessionMenuOpen] = React.useState(false);
  const [hoveredSessionKey, setHoveredSessionKey] = React.useState<string | null>(null);
  const sessionMenuRef = React.useRef<HTMLDivElement>(null);
  const [selectedQuestionNum, setSelectedQuestionNum] = React.useState<string>("ALL");

  React.useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (sessionMenuRef.current && !sessionMenuRef.current.contains(e.target as Node)) {
        setSessionMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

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
  const [resultReport, setResultReport] = React.useState<Record<string, any> | null>(null);
  const [markedPdfUrl, setMarkedPdfUrl] = React.useState<string | null>(null);
  const [buildingMarkedPdf, setBuildingMarkedPdf] = React.useState(false);
  const [solutionsOpen, setSolutionsOpen] = React.useState(false);
  const [boundariesOpen, setBoundariesOpen] = React.useState(false);
  const [practiceChapter, setPracticeChapter] = React.useState<string | null>(null);

  React.useEffect(() => {
    onAgentActiveChange?.(Boolean(agentRun));
  }, [agentRun, onAgentActiveChange]);

  React.useEffect(() => {
    onResultStateChange?.(Boolean(result));
  }, [result, onResultStateChange]);

  React.useEffect(() => {
    if (!resetResultSignal) return;
    setMarkedPdfUrl((prev) => {
      if (prev) window.URL.revokeObjectURL(prev);
      return null;
    });
    setResult(null);
    setResultReport(null);
    setSelectedFiles([]);
    setAgentRun(null);
  }, [resetResultSignal]);

  // Build the full Marked Paper PDF (Red Ink + Unified MarkWise Stamp + Diagnostic Cover Page)
  React.useEffect(() => {
    if (!result || !resultReport || selectedFiles.length === 0) {
      return;
    }
    let cancelled = false;
    let createdUrl: string | null = null;
    setBuildingMarkedPdf(true);

    (async () => {
      try {
        const primaryFile = selectedFiles[0];
        const sourceBytes = new Uint8Array(await primaryFile.arrayBuffer());
        const sourceMime = primaryFile.type || "application/pdf";
        const awarded = Number(resultReport.total_marks_awarded ?? result.score ?? 0);
        const available = Number(resultReport.total_marks_available ?? result.total_marks ?? 75);
        const grade = String(resultReport.grade || "—");

        const finalBytes = await annotateMarkedPaperPdf({
          sourceBytes,
          sourceMime,
          reportData: resultReport,
          marks: awarded,
          total: available,
          grade,
          stampConfig: DEFAULT_STAMP_CONFIG,
          paperId: result.paper_id,
          studentName: String(resultReport.student_name || "Candidate"),
          candidateNumber: resultReport.candidate_number ? String(resultReport.candidate_number) : null,
          assignmentTitle: result.paper_title,
          subjectCode: result.subject_code,
        });

        if (cancelled) return;
        const pdfBlob = new Blob([new Uint8Array(finalBytes)], { type: "application/pdf" });
        createdUrl = window.URL.createObjectURL(pdfBlob);
        setMarkedPdfUrl((prev) => {
          if (prev) window.URL.revokeObjectURL(prev);
          return createdUrl;
        });
      } catch (err) {
        console.error("Failed to build stamped Marked PDF:", err);
      } finally {
        if (!cancelled) setBuildingMarkedPdf(false);
      }
    })();

    return () => {
      cancelled = true;
      if (createdUrl) window.URL.revokeObjectURL(createdUrl);
    };
  }, [result, resultReport, selectedFiles]);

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

        if (initialSubjectCode) {
          setSelectedSubjectCode(initialSubjectCode.toUpperCase());
        } else if (subList.length > 0) {
          setSelectedSubjectCode(subList[0].code);
        } else if (paperList.length > 0) {
          setSelectedSubjectCode(paperList[0].subjectCode);
        }
        if (initialUnitCode) {
          setSelectedUnitCode(initialUnitCode.toUpperCase());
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
    if (!filterKey) return;
    if (initialSubjectCode) setSelectedSubjectCode(initialSubjectCode.toUpperCase());
    setSelectedUnitCode(initialUnitCode ? initialUnitCode.toUpperCase() : "ALL");
  }, [filterKey, initialSubjectCode, initialUnitCode]);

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
      setAgentRun(null);
      setResult(data.submission);
      setResultReport(data.report || null);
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

  const availableUnits = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const p of papers) {
      const code = (p.unitCode || p.subjectCode || "").toUpperCase();
      if (!code) continue;
      if (!map.has(code)) {
        map.set(code, p.unitName || p.subjectTitle || code);
      }
    }
    return Array.from(map.entries()).map(([code, name]) => ({
      code,
      label: `${code} · ${name}`,
    }));
  }, [papers]);

  const unitFilteredPapers = React.useMemo(() => {
    return filteredPapers.filter((p) => {
      if (selectedUnitCode === "ALL") return true;
      return (p.unitCode || p.subjectCode || "").toUpperCase() === selectedUnitCode;
    });
  }, [filteredPapers, selectedUnitCode]);

  const sessionGroups = React.useMemo(() => {
    const groups = new Map<string, WorkspacePaper[]>();
    for (const p of unitFilteredPapers) {
      const key = `${p.session} ${p.year}`.trim();
      const arr = groups.get(key) || [];
      arr.push(p);
      groups.set(key, arr);
    }
    return Array.from(groups.entries()).map(([sessionLabel, items]) => ({
      sessionLabel,
      items,
    }));
  }, [unitFilteredPapers]);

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

  // Immediate 2-column Result Studio once a paper finishes grading
  if (result) {
    const awarded = Number(resultReport?.total_marks_awarded ?? result.score ?? 0);
    const available = Number(resultReport?.total_marks_available ?? result.total_marks ?? 0);
    const pctStr =
      resultReport?.percentage || (available > 0 ? `${((awarded / available) * 100).toFixed(1)}%` : "0%");
    const grade = String(resultReport?.grade || "—");
    const gradeTitle = String(resultReport?.grade_title || "");
    const questions: Array<Record<string, any>> = Array.isArray(resultReport?.questions)
      ? [...resultReport.questions].sort((a, b) => {
          const pa = Number(a.total_marks) > 0 ? Number(a.marks_awarded) / Number(a.total_marks) : 0;
          const pb = Number(b.total_marks) > 0 ? Number(b.marks_awarded) / Number(b.total_marks) : 0;
          return pa - pb;
        })
      : [];
    const strengths: string[] = Array.isArray(resultReport?.strengths_summary)
      ? resultReport.strengths_summary
      : [];
    const improvements: string[] = Array.isArray(resultReport?.improvement_summary)
      ? resultReport.improvement_summary
      : [];
    const fallbackPdfUrl = `/api/workspace/reports/${encodeURIComponent(result.report_id)}/pdf`;
    const activePdfUrl = markedPdfUrl || fallbackPdfUrl;

    const activePaperId = result.paper_id && result.paper_id !== "classified" ? result.paper_id : selectedPaper?.id || null;
    const displayQuestions = questions;
    const displayErrorCounts = {
      blank: questions.reduce(
        (acc, q) =>
          acc +
          (Array.isArray(q.parts)
            ? q.parts.filter((p: any) => String(p.student_answer_detected || "").toLowerCase().includes("not attempted")).length
            : 0),
        0
      ),
      procedure: questions.reduce(
        (acc, q) =>
          acc +
          (Array.isArray(q.parts)
            ? q.parts.filter((p: any) => !p.is_correct && Number(p.marks_awarded || 0) === 0 && !String(p.student_answer_detected || "").toLowerCase().includes("not attempted")).length
            : 0),
        0
      ),
      silly: questions.reduce(
        (acc, q) =>
          acc +
          (Array.isArray(q.parts)
            ? q.parts.filter((p: any) => !p.is_correct && Number(p.marks_awarded || 0) > 0).length
            : 0),
        0
      ),
    };
    const mistakeDetails = questions.flatMap((q) => {
      const qNum = Number(q.question_number || 0);
      const ch = String(q.chapter_title || "Question");
      const parts: any[] = Array.isArray(q.parts) ? q.parts : [];
      return parts
        .filter((p) => !p.is_correct)
        .map((p) => {
          const isBlank = String(p.student_answer_detected || "").toLowerCase().includes("not attempted");
          const awarded = Number(p.marks_awarded || 0);
          const category: "blank" | "procedure" | "silly" = isBlank ? "blank" : awarded === 0 ? "procedure" : "silly";
          const label = `Q${qNum}${p.part_label ? `(${p.part_label})` : ""}`;
          const detail = String(p.feedback || p.comment || (isBlank ? "Not attempted." : "Marks deducted."));
          return { label, chapter: ch, detail, category };
        });
    });

    return (
      <div className="flex-1 flex flex-col gap-4 min-h-0 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-0 flex-1 w-full">
          {/* Left Column: Score, Grade & S1 Topic Analytics */}
          <div className="lg:col-span-5 flex flex-col gap-4 min-h-0">
            <div
              className={`rounded-3xl border p-6 space-y-4 ${
                isDark ? "border-white/10 bg-[#1a1320]" : "border-border bg-surface shadow-2xs"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Grading Complete
                  </p>
                  <h2 className={`text-lg font-black font-title mt-1 ${isDark ? "text-white" : "text-foreground"}`}>
                    {result.paper_title}
                  </h2>
                </div>
                <span className="px-3.5 py-1.5 rounded-2xl bg-[#26192e] text-white text-lg font-black shrink-0">
                  {grade}
                </span>
              </div>

              <div className={`grid grid-cols-3 gap-3 pt-3 border-t ${isDark ? "border-white/10" : "border-border"}`}>
                <div>
                  <p className={`text-[10px] font-bold uppercase ${isDark ? "text-white/45" : "text-muted"}`}>Score</p>
                  <p className={`text-xl font-black font-mono mt-0.5 ${isDark ? "text-white" : "text-foreground"}`}>
                    {awarded}<span className="text-sm opacity-50">/{available}</span>
                  </p>
                </div>
                <div>
                  <p className={`text-[10px] font-bold uppercase ${isDark ? "text-white/45" : "text-muted"}`}>Percent</p>
                  <p className="text-xl font-black font-mono text-primary mt-0.5">{pctStr}</p>
                </div>
                <div>
                  <p className={`text-[10px] font-bold uppercase ${isDark ? "text-white/45" : "text-muted"}`}>Band</p>
                  <p className={`text-sm font-bold mt-1.5 truncate ${isDark ? "text-white/85" : "text-foreground"}`}>
                    {gradeTitle || `Grade ${grade}`}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
                <a
                  href={activePdfUrl}
                  download={`${result.paper_title.replace(/[^a-zA-Z0-9_-]+/g, "_")}_Marked.pdf`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#26192e] hover:bg-[#3a2846] text-white text-xs font-bold transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-[#ff8c12]" />
                  {buildingMarkedPdf ? "Building PDF..." : "Marked PDF"}
                </a>
                {activePaperId && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSolutionsOpen(true)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#5b3a70] hover:bg-[#6e4887] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#ffd199]" />
                      Worked Solutions
                    </button>
                    <button
                      type="button"
                      onClick={() => setBoundariesOpen(true)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#ff8c12] hover:bg-[#e57a08] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5 text-white" />
                      Boundaries
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Apache ECharts S1 Chapter Mastery & Mistake Analytics + Practice Button */}
            <S1AnalyticsCharts
              isDark={isDark}
              questions={displayQuestions.map((q) => ({
                question_number: Number(q.question_number || 0),
                chapter_title: String(q.chapter_title || "Question"),
                marks_awarded: Number(q.marks_awarded || 0),
                total_marks: Number(q.total_marks || 1),
              }))}
              errorCounts={displayErrorCounts}
              mistakeDetails={mistakeDetails}
              onPracticeChapter={(ch) => setPracticeChapter(ch)}
            />

            {/* Strengths & Focus Areas */}
            {(strengths.length > 0 || improvements.length > 0) && (
              <div
                className={`rounded-3xl border p-5 grid grid-cols-1 gap-3 ${
                  isDark ? "border-white/10 bg-[#1a1320]" : "border-border bg-surface shadow-2xs"
                }`}
              >
                {improvements.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[11px] font-bold text-rose-600">Focus Areas</p>
                    <ul className={`text-xs space-y-1 list-disc pl-4 ${isDark ? "text-white/75" : "text-muted"}`}>
                      {improvements.slice(0, 3).map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {strengths.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[11px] font-bold text-emerald-600">Strengths</p>
                    <ul className={`text-xs space-y-1 list-disc pl-4 ${isDark ? "text-white/75" : "text-muted"}`}>
                      {strengths.slice(0, 3).map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Live Marked Paper PDF Viewer (Red Ink + Unified MarkWise Stamp) */}
          <div
            className={`lg:col-span-7 rounded-3xl border overflow-hidden flex flex-col min-h-[640px] ${
              isDark ? "border-white/10 bg-[#1a1320]" : "border-border bg-surface shadow-2xs"
            }`}
          >
            <div
              className={`px-5 py-3 border-b flex items-center justify-between ${
                isDark ? "border-white/10" : "border-border"
              }`}
            >
              <span className={`text-xs font-bold flex items-center gap-2 ${isDark ? "text-white" : "text-foreground"}`}>
                <FileText className="w-4 h-4 text-primary" />
                Marked Paper (Red Ink + Stamp)
              </span>
              <a
                href={activePdfUrl}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] font-bold text-primary hover:underline"
              >
                Open in new tab ↗
              </a>
            </div>
            {buildingMarkedPdf && !markedPdfUrl ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 p-10">
                <CatLoader
                  size={90}
                  message="Applying Red Ink & Examiner Stamp..."
                  submessage="Building your full annotated Marked Paper PDF"
                />
              </div>
            ) : (
              <iframe
                src={activePdfUrl}
                title="Marked Paper (Red Ink + Stamp)"
                className="w-full flex-1 bg-white min-h-[600px]"
              />
            )}
          </div>
        </div>

        <WorkedSolutionsModal
          isOpen={solutionsOpen}
          onClose={() => setSolutionsOpen(false)}
          paperId={activePaperId}
          title={result.paper_title}
        />
        <GradeBoundariesViewModal
          open={boundariesOpen}
          paperId={activePaperId}
          title={result.paper_title}
          studentScore={questions.length <= 1 ? null : awarded}
          studentGrade={questions.length <= 1 ? null : grade}
          onClose={() => setBoundariesOpen(false)}
        />
        <ChapterPracticeModal
          open={!!practiceChapter}
          chapter={practiceChapter}
          unitCode={selectedPaper?.unitCode || result.subject_code}
          onClose={() => setPracticeChapter(null)}
        />
      </div>
    );
  }

  const activeSessionKey =
    hoveredSessionKey && sessionGroups.some((g) => g.sessionLabel === hoveredSessionKey)
      ? hoveredSessionKey
      : sessionGroups[0]?.sessionLabel || null;
  const activeSessionItems =
    sessionGroups.find((g) => g.sessionLabel === activeSessionKey)?.items || [];

  return (
    <div className="flex-1 flex flex-col gap-5 min-h-0 max-w-6xl w-full mx-auto">
      {/* Top Cascading Selection Bar (Unit -> Year -> Session & Exam hover flyout -> Scope) */}
      <div
        className={`rounded-3xl border p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end ${
          isDark
            ? "border-white/10 bg-[#1a1320]"
            : "border-border bg-surface shadow-2xs"
        }`}
      >
        <div className="lg:col-span-4 space-y-1">
          <label className={`text-[11px] font-bold flex items-center gap-1.5 ${isDark ? "text-white/65" : "text-muted"}`}>
            <Layers className="w-3.5 h-3.5 text-primary" />
            Unit
          </label>
          <RoundedDropdown
            isDark={isDark}
            value={selectedUnitCode}
            onChange={(val) => {
              setSelectedUnitCode(val);
              const first = papers.find(
                (p) => val === "ALL" || (p.unitCode || p.subjectCode).toUpperCase() === val
              );
              if (first) setSelectedPaperId(first.id);
            }}
            options={[
              { value: "ALL", label: "All Units" },
              ...availableUnits.map((u) => ({ value: u.code, label: u.label })),
            ]}
          />
        </div>

        {requiresExamPaper ? (
          <>
            <div className="lg:col-span-2 space-y-1">
              <label className={`text-[11px] font-bold ${isDark ? "text-white/65" : "text-muted"}`}>
                Year
              </label>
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

            <div className="lg:col-span-4 space-y-1 relative" ref={sessionMenuRef}>
              <label className={`text-[11px] font-bold ${isDark ? "text-white/65" : "text-muted"}`}>
                Session &amp; Exam
              </label>
              <button
                type="button"
                onClick={() => setSessionMenuOpen((o) => !o)}
                className={`w-full h-10 px-3.5 rounded-2xl border text-left text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  isDark
                    ? "border-white/15 bg-white/[0.04] text-white hover:bg-white/[0.08]"
                    : "border-border bg-background text-foreground hover:bg-muted-light"
                }`}
              >
                <span className="truncate">
                  {selectedPaper
                    ? `${selectedPaper.session} ${selectedPaper.year} — Paper ${selectedPaper.paperNumber}${
                        selectedPaper.variant && selectedPaper.variant !== "01" && selectedPaper.variant !== "1"
                          ? ` (${selectedPaper.variant})`
                          : ""
                      }`
                    : "Choose session & exam..."}
                </span>
                <ChevronDown className="w-4 h-4 shrink-0 opacity-60" />
              </button>

              {sessionMenuOpen && (
                <div
                  className={`absolute left-0 right-0 sm:right-auto sm:w-[460px] top-full mt-2 z-40 rounded-2xl border shadow-2xl overflow-hidden grid grid-cols-1 sm:grid-cols-2 ${
                    isDark
                      ? "border-white/15 bg-[#1e1625] text-white"
                      : "border-border bg-white text-foreground"
                  }`}
                >
                  {/* Left: Sessions (hover or click) */}
                  <div
                    className={`p-2 space-y-1 max-h-72 overflow-y-auto border-b sm:border-b-0 sm:border-r ${
                      isDark ? "border-white/10" : "border-border"
                    }`}
                  >
                    {sessionGroups.length === 0 ? (
                      <p className="text-xs text-muted p-3 text-center">No sessions found.</p>
                    ) : (
                      sessionGroups.map((g) => {
                        const isActive = g.sessionLabel === activeSessionKey;
                        return (
                          <button
                            key={g.sessionLabel}
                            type="button"
                            onMouseEnter={() => setHoveredSessionKey(g.sessionLabel)}
                            onClick={() => setHoveredSessionKey(g.sessionLabel)}
                            className={`w-full px-3 py-2 rounded-xl text-left text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              isActive
                                ? "bg-primary text-white"
                                : isDark
                                ? "hover:bg-white/10 text-white/80"
                                : "hover:bg-muted-light text-foreground"
                            }`}
                          >
                            <span>{g.sessionLabel}</span>
                            <span className="flex items-center gap-1 text-[10px] opacity-80">
                              {g.items.length}
                              <ChevronRight className="w-3.5 h-3.5" />
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>

                  {/* Right: Exams in hovered session */}
                  <div className="p-2 space-y-1 max-h-72 overflow-y-auto">
                    {activeSessionItems.map((p) => {
                      const isSel = selectedPaper?.id === p.id;
                      const showVar = p.variant && p.variant !== "01" && p.variant !== "1";
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSelectedPaperId(p.id);
                            setSessionMenuOpen(false);
                          }}
                          className={`w-full px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                            isSel
                              ? "bg-primary/15 border border-primary/40"
                              : isDark
                              ? "hover:bg-white/10"
                              : "hover:bg-muted-light"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold">
                              Paper {p.paperNumber}
                              {showVar ? ` (${p.variant})` : ""}
                            </span>
                            <span className="text-[10px] font-mono text-emerald-600 font-bold">
                              {p.questionsCount} Qs
                            </span>
                          </div>
                          <p className="text-[10px] font-mono opacity-60 mt-0.5">
                            {p.totalMarks} marks · {p.durationMinutes} min · Var {p.variant}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-2 space-y-1">
              <label className={`text-[11px] font-bold ${isDark ? "text-white/65" : "text-muted"}`}>
                Scope
              </label>
              <RoundedDropdown
                isDark={isDark}
                value={selectedQuestionNum}
                onChange={setSelectedQuestionNum}
                options={questionOptions}
              />
            </div>
          </>
        ) : (
          <div className="lg:col-span-8 flex items-center gap-2 text-xs text-muted px-2 py-2">
            <Wand2 className="w-4 h-4 text-primary shrink-0" />
            <span>
              Classified Auto-Match searches across all{" "}
              <strong>{activeSubject?.papersCount || papers.length}</strong> indexed papers for{" "}
              <strong>{selectedUnitCode === "ALL" ? activeSubject?.name : selectedUnitCode}</strong>.
            </span>
          </div>
        )}
      </div>

      {/* Single Centered Spec + Upload Card */}
      <div className="flex-1 flex flex-col gap-4 min-h-0">
        <div
          className={`rounded-3xl border p-6 space-y-4 ${
            isDark
              ? "border-white/10 bg-[#1a1320]"
              : "border-border bg-surface shadow-2xs"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
                {mode === "classified" ? (
                  <>
                    <Wand2 className="w-3.5 h-3.5" /> Classified Auto-Match
                  </>
                ) : mode === "blank" ? (
                  <>
                    <FileEdit className="w-3.5 h-3.5" /> Blank Paper (Known Question)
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
                  ? `${selectedUnitCode === "ALL" ? activeSubject?.name || "Select Unit" : selectedUnitCode}`
                  : selectedPaper?.paperTitle || "Select an Exam Paper"}
              </h3>
              <div className={`flex flex-wrap items-center gap-3 text-xs mt-1.5 ${isDark ? "text-white/65" : "text-muted"}`}>
                <span>{selectedPaper?.board || activeSubject?.board || "Pearson Edexcel"}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 font-mono font-semibold">
                  <Award className="w-3.5 h-3.5 text-primary" />
                  {mode === "classified" ? "Auto" : `${selectedPaper?.totalMarks ?? "—"} marks`}
                </span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 font-mono font-semibold">
                  <Clock className="w-3.5 h-3.5 text-primary" />
                  {mode === "classified" ? "Auto-Match" : `${selectedPaper?.durationMinutes ?? "—"} min`}
                </span>
                <span>•</span>
                <span className="font-mono font-semibold">
                  {mode === "classified"
                    ? `${activeSubject?.papersCount ?? 0} papers`
                    : `${selectedPaper?.questionsCount ?? 0} Qs ready`}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {requiresExamPaper && selectedPaper && (
                <>
                  <button
                    type="button"
                    onClick={() => setBoundariesOpen(true)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-bold transition-colors cursor-pointer ${
                      isDark
                        ? "border-white/15 bg-white/5 hover:bg-white/10 text-white"
                        : "border-border bg-white hover:bg-[#ff8c12]/10 text-foreground"
                    }`}
                    title="View official grade boundaries for this paper"
                  >
                    <Award className="w-3.5 h-3.5 text-primary" />
                    Boundaries
                  </button>
                  <button
                    type="button"
                    onClick={() => setSolutionsOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#26192e] hover:bg-[#3a2846] text-white text-[11px] font-bold transition-colors cursor-pointer"
                    title="View all worked solutions for this paper"
                  >
                    <FileText className="w-3.5 h-3.5 text-primary" />
                    Worked Solutions
                  </button>
                </>
              )}
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/15 text-primary text-[11px] font-bold shrink-0">
                <Coins className="w-3.5 h-3.5" />
                1 Credit
              </span>
            </div>
          </div>
        </div>

        {/* Upload Dropzone (compact balanced height) */}
        <div
          className={`rounded-3xl border p-6 flex flex-col gap-4 ${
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
                className={`flex flex-col items-center justify-center h-[240px] rounded-3xl border-2 border-dashed p-6 text-center transition-all cursor-pointer ${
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

        </div>

      <GradingAgentProgress
        run={agentRun}
        isDark={isDark}
        onDismiss={() => setAgentRun(null)}
        onCancel={() => abortRef.current?.abort()}
      />

      <WorkedSolutionsModal
        isOpen={solutionsOpen}
        onClose={() => setSolutionsOpen(false)}
        paperId={selectedPaper?.id || null}
        title={selectedPaper?.paperTitle || "Worked Solutions"}
      />
      <GradeBoundariesViewModal
        open={boundariesOpen}
        paperId={selectedPaper?.id || null}
        title={selectedPaper?.paperTitle}
        initialBoundaries={(selectedPaper?.gradeBoundaries as any) ?? null}
        onClose={() => setBoundariesOpen(false)}
      />
    </div>
  );
}
