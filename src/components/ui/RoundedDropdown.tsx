"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

export interface DropdownOption {
  value: string;
  label: string;
  depth?: number;
  isGroup?: boolean;
  badge?: string;
}

interface RoundedDropdownProps {
  value: string;
  onChange: (value: string) => void;
  options: DropdownOption[];
  placeholder?: string;
  className?: string;
  isDark?: boolean;
  alignRight?: boolean;
}

export function RoundedDropdown({
  value,
  onChange,
  options,
  placeholder = "Select an option",
  className = "",
  isDark = false,
  alignRight = false,
}: RoundedDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectedOption = options.find((o) => o.value === value);

  return (
    <div ref={dropdownRef} className={`relative w-full ${className}`}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full px-3.5 py-2.5 rounded-2xl border text-xs flex items-center justify-between transition-all focus:outline-none cursor-pointer shadow-xs text-left ${
          isDark
            ? "bg-[#120d16] border-white/15 text-white hover:border-primary/50 focus:border-primary"
            : "bg-background border-border text-foreground hover:border-secondary/40 focus:border-secondary"
        }`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className="truncate font-semibold">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <svg
          className={`w-4 h-4 shrink-0 transition-transform duration-200 ml-2 ${
            isOpen ? "rotate-180 text-primary" : isDark ? "text-white/50" : "text-muted"
          }`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Custom Rounded Dropdown Menu */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className={`absolute ${alignRight ? "right-0" : "left-0"} min-w-full w-max max-w-[min(90vw,360px)] mt-2 rounded-2xl border shadow-2xl z-50 p-1.5 max-h-72 overflow-y-auto no-scrollbar ${
              isDark
                ? "bg-[#1a1320] border-white/15"
                : "bg-surface border-border"
            }`}
            role="listbox"
          >
            {options.map((option, idx) => {
              const isSelected = option.value === value;
              const isNested = (option.depth ?? 0) > 0;
              return (
                <button
                  key={`${option.value}-${idx}`}
                  type="button"
                  onClick={() => {
                    onChange(option.value);
                    setIsOpen(false);
                  }}
                  title={option.label}
                  className={`w-full py-2 rounded-xl text-left text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer my-0.5 ${
                    isNested ? "pl-3 pr-3" : "px-3.5"
                  } ${
                    option.isGroup && idx > 1
                      ? isDark
                        ? "mt-1.5 pt-2 border-t border-white/10 rounded-t-none"
                        : "mt-1.5 pt-2 border-t border-border/70 rounded-t-none"
                      : ""
                  } ${
                    option.isGroup ? "font-bold" : isNested ? "font-medium text-[11px]" : "font-semibold"
                  } ${
                    isSelected
                      ? isDark
                        ? "bg-primary text-white shadow-xs"
                        : "bg-secondary text-white shadow-xs"
                      : isDark
                      ? isNested
                        ? "text-white/75 hover:bg-white/[0.06]"
                        : "text-white/90 hover:bg-white/[0.06]"
                      : isNested
                      ? "text-foreground/80 hover:bg-background"
                      : "text-foreground hover:bg-background"
                  }`}
                  role="option"
                  aria-selected={isSelected}
                >
                  <span className="flex items-center gap-2 min-w-0 flex-1">
                    {isNested && (
                      <span
                        aria-hidden="true"
                        className={`shrink-0 ml-2 w-2.5 h-3 border-l-[1.5px] border-b-[1.5px] rounded-bl-sm -mt-1 ${
                          isSelected
                            ? "border-white/70"
                            : isDark
                            ? "border-white/25"
                            : "border-border"
                        }`}
                      />
                    )}
                    <span className="truncate">{option.label}</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    {option.badge && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                          isSelected
                            ? "bg-white/20 text-white"
                            : isDark
                            ? "bg-white/10 text-white/75"
                            : "bg-primary/10 text-primary"
                        }`}
                      >
                        {option.badge}
                      </span>
                    )}
                    {isSelected && (
                      <svg
                        className="w-3.5 h-3.5 text-white shrink-0"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </span>
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
