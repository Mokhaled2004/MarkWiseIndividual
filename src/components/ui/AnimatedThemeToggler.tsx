"use client";

import * as React from "react";
import { flushSync } from "react-dom";
import { Sun, Moon } from "lucide-react";

interface AnimatedThemeTogglerProps {
  isDark: boolean;
  onToggle: () => void;
  duration?: number;
  className?: string;
}

export function AnimatedThemeToggler({
  isDark,
  onToggle,
  duration = 450,
  className = "",
}: AnimatedThemeTogglerProps) {
  const buttonRef = React.useRef<HTMLButtonElement>(null);

  const handleToggle = React.useCallback(async () => {
    const button = buttonRef.current;
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };

    if (!button || typeof doc.startViewTransition !== "function") {
      onToggle();
      return;
    }

    const { top, left, width, height } = button.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    const maxRadius = Math.hypot(
      Math.max(left, window.innerWidth - left),
      Math.max(top, window.innerHeight - top)
    );

    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        onToggle();
      });
    });

    await transition.ready;

    document.documentElement.animate(
      {
        clipPath: [
          `circle(0px at ${x}px ${y}px)`,
          `circle(${maxRadius}px at ${x}px ${y}px)`,
        ],
      },
      {
        duration,
        easing: "ease-in-out",
        pseudoElement: "::view-transition-new(root)",
      }
    );
  }, [duration, onToggle]);

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={handleToggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full border text-xs font-bold transition-colors cursor-pointer ${
        isDark
          ? "border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-white"
          : "border-border bg-surface hover:bg-muted-light text-foreground shadow-2xs"
      } ${className}`}
    >
      {isDark ? (
        <>
          <Sun className="w-3.5 h-3.5 text-primary" />
          <span className="hidden md:inline">Light</span>
        </>
      ) : (
        <>
          <Moon className="w-3.5 h-3.5 text-secondary" />
          <span className="hidden md:inline">Dark</span>
        </>
      )}
    </button>
  );
}
