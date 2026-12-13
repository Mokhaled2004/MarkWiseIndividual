"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronRight, ArrowUpRight, FileCheck2 } from "lucide-react";
import Ferrofluid from "./Ferrofluid";

const TYPING_PHRASES = [
  "across every paper.",
  "for every IGCSE.",
  "with instant reports.",
  "in minutes.",
];

export function HeroSection() {
  const [isLoggedIn, setIsLoggedIn] = React.useState<boolean>(false);
  const [authChecked, setAuthChecked] = React.useState<boolean>(false);

  // Typewriter state
  const [phraseIndex, setPhraseIndex] = React.useState(0);
  const [displayedText, setDisplayedText] = React.useState(TYPING_PHRASES[0]);
  const [isDeleting, setIsDeleting] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data) => {
        if (active) setIsLoggedIn(Boolean(data?.user));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    const currentPhrase = TYPING_PHRASES[phraseIndex];

    // Pause when full phrase is typed
    if (!isDeleting && displayedText === currentPhrase) {
      const pause = setTimeout(() => setIsDeleting(true), 2200);
      return () => clearTimeout(pause);
    }

    // Move to next phrase when deleted
    if (isDeleting && displayedText === "") {
      const next = setTimeout(() => {
        setIsDeleting(false);
        setPhraseIndex((prev) => (prev + 1) % TYPING_PHRASES.length);
      }, 280);
      return () => clearTimeout(next);
    }

    const speed = isDeleting ? 35 : 55;
    const timer = setTimeout(() => {
      setDisplayedText((prev) =>
        isDeleting
          ? currentPhrase.slice(0, prev.length - 1)
          : currentPhrase.slice(0, prev.length + 1)
      );
    }, speed);

    return () => clearTimeout(timer);
  }, [displayedText, isDeleting, phraseIndex]);

  return (
    <section className="relative w-full min-h-screen bg-[#120d16] text-white flex items-end overflow-hidden">
      {/* Full-bleed Interactive Ferrofluid Background */}
      <div className="absolute inset-0 z-0">
        <Ferrofluid
          colors={["#ffffff", "#ff8c12", "#ffffff"]}
          spikeHeight={1}
          sharpness={2.5}
          tilt={48}
          mouseInteraction
          clickPulse
          brightness={1}
          scale={1.6}
          turbulence={1}
          fluidity={0.5}
          speed={0.5}
          magnetism={1}
          variation={0}
          flowDirection="down"
          mouseStrength={1}
          mouseRadius={0.22}
          intro
          lightMode={false}
          transparent={false}
          color="#120d16"
        />
      </div>

      {/* Subtle readability gradient at bottom-left */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-tr from-[#120d16]/85 via-[#120d16]/30 to-transparent"
      />

      {/* Foreground Content (Bottom-Left) */}
      <div className="relative z-20 max-w-[1600px] w-full mx-auto px-5 sm:px-8 lg:px-14 pt-28 pb-14 sm:pb-20 xl:pb-24 pointer-events-none">
        <div className="max-w-4xl xl:max-w-5xl space-y-6 xl:space-y-8 pointer-events-auto">
          <h1 className="text-4xl sm:text-6xl lg:text-[74px] xl:text-[86px] 2xl:text-[96px] font-black tracking-tight text-white font-title leading-[0.98]">
            Examiner-grade marking,
            <br />
            <span className="inline-block min-h-[1.02em] text-white/95 sm:whitespace-nowrap">
              {displayedText}
              <span
                aria-hidden="true"
                className="inline-block w-[4px] sm:w-[6px] h-[0.82em] bg-primary ml-1.5 align-baseline animate-pulse rounded-xs"
              />
            </span>
          </h1>

          <p className="text-base sm:text-xl xl:text-2xl text-white/75 leading-relaxed max-w-2xl xl:max-w-3xl">
            Upload handwritten student scripts for any IGCSE or A-Level subject. MarkWise reads
            every response, applies official mark schemes, and returns an annotated paper.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            {authChecked && isLoggedIn ? (
              <>
                <Link
                  href="/workspace"
                  className="inline-flex items-center gap-2.5 px-7 py-4 xl:px-9 xl:py-4.5 rounded-2xl bg-white hover:bg-white/90 text-[#120d16] text-sm xl:text-base font-bold transition-all shadow-lg active:scale-95"
                >
                  <span>Grade a Paper</span>
                  <ArrowUpRight className="w-4 h-4 xl:w-5 xl:h-5 text-primary" />
                </Link>

                <Link
                  href="/reports"
                  className="inline-flex items-center gap-2 px-7 py-4 xl:px-9 xl:py-4.5 rounded-2xl bg-white/10 hover:bg-white/15 backdrop-blur-md border border-white/15 text-white text-sm xl:text-base font-bold transition-all"
                >
                  <FileCheck2 className="w-4 h-4" />
                  <span>My Reports</span>
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-2.5 px-7 py-4 xl:px-9 xl:py-4.5 rounded-2xl bg-white hover:bg-white/90 text-[#120d16] text-sm xl:text-base font-bold transition-all shadow-lg active:scale-95"
                >
                  <span>Start marking</span>
                  <ChevronRight className="w-4 h-4 xl:w-5 xl:h-5" />
                </Link>

                <Link
                  href="/login"
                  className="inline-flex items-center px-7 py-4 xl:px-9 xl:py-4.5 rounded-2xl bg-white/10 hover:bg-white/15 backdrop-blur-md border border-white/15 text-white text-sm xl:text-base font-bold transition-all"
                >
                  Sign in to workspace
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
