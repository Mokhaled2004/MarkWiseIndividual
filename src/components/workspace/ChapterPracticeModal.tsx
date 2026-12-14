"use client";

import * as React from "react";
import { X, BookOpen, Download, ExternalLink } from "lucide-react";

interface ChapterPracticeModalProps {
  open: boolean;
  chapter: string | null;
  unitCode?: string;
  onClose: () => void;
}

export function ChapterPracticeModal({
  open,
  chapter,
  unitCode,
  onClose,
}: ChapterPracticeModalProps) {
  if (!open || !chapter) return null;

  const bookletParams = new URLSearchParams({ chapter });
  if (unitCode) bookletParams.set("unit_code", unitCode);
  const bookletUrl = `/api/workspace/practice/booklet?${bookletParams.toString()}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#26192e]/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-[90vh] overflow-hidden rounded-3xl border border-[#26192e]/15 bg-[#fbf9f5] shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#26192e]/10 bg-white px-6 py-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#ff8c12]/15 text-[#ff8c12]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#26192e] truncate">
                Practice Booklet: {chapter}
              </h3>
              <p className="text-[11px] font-medium text-[#26192e]/55">
                Merged revision booklet from categorized past-paper questions
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={bookletUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#26192e] hover:bg-[#3a2747] px-3.5 py-1.5 text-[11px] font-bold text-white transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Merged Booklet PDF
            </a>
            <a
              href={bookletUrl}
              download={`Practice_${chapter.replace(/[^a-zA-Z0-9_-]+/g, "_")}.pdf`}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#ff8c12] hover:bg-[#e57a08] px-3.5 py-1.5 text-[11px] font-bold text-white transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              Download PDF
            </a>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-1.5 text-[#26192e]/50 hover:bg-[#26192e]/5 hover:text-[#26192e] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 p-4">
          <div className="h-full w-full rounded-2xl border border-[#26192e]/15 bg-white overflow-hidden">
            <iframe
              src={bookletUrl}
              title={`Practice Booklet: ${chapter}`}
              className="w-full h-full"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
