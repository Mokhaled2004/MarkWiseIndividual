"use client";

import React from "react";
import {
  createAnimator,
  renderAvatarSvg,
  type AvatarDefinition,
  type AvatarMood,
  type AvatarState,
} from "open-bot-avatar";

export type BotAvatarState = AvatarState;

const BRAIN_DEFINITION: AvatarDefinition = {
  version: 1,
  id: "brain",
  name: "Brain",
  body: {
    path: "M14 50C10 42 14 32 22 30C24 21 34 17 41 21C46 15 56 15 61 20C68 16 78 20 79 28C87 30 91 39 88 47C92 54 89 64 81 66C80 71 76 74 71 73C67 75 64 74 62 72C61 74 61 76 61.5 78C62 81 59 82.5 57 81.5C55.5 80.5 55 78 54 76C53 74 50 72.5 47 72.5C42 74 38 72 36 70C30 73 20 71 18 64C12 62 10 56 14 50Z",
  },
  eyes: {
    x: 50,
    y: 45,
    spacing: 17,
    scale: 1.15,
  },
};

interface MarkWiseBotAvatarProps {
  state?: BotAvatarState;
  mood?: AvatarMood;
  color?: string;
  size?: number;
  className?: string;
}

export function MarkWiseBotAvatar({
  state = "idle",
  mood = "happy",
  color = "#ff7a1a",
  size = 96,
  className = "",
}: MarkWiseBotAvatarProps) {
  const hostRef = React.useRef<HTMLDivElement>(null);
  const stateRef = React.useRef<AvatarState>(state);
  const moodRef = React.useRef<AvatarMood>(mood);

  stateRef.current = state;
  moodRef.current = mood;

  React.useEffect(() => {
    const animator = createAnimator();
    let rafId = 0;

    const tick = (nowMs: number) => {
      const step = animator.step({
        now: nowMs,
        state: stateRef.current,
        mood: moodRef.current,
        target: null,
        reducedMotion: false,
      });

      if (hostRef.current) {
        hostRef.current.innerHTML = renderAvatarSvg(BRAIN_DEFINITION, {
          color,
          size,
          state: stateRef.current,
          mood: moodRef.current,
          gaze: step.gaze,
          motionBlend: step.motionBlend,
          time: step.stateAge,
        }).replace(/<title>[\s\S]*?<\/title>/gi, "");
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [color, size]);

  return (
    <div
      ref={hostRef}
      style={{ width: size, height: size }}
      className={`select-none ${className}`}
      aria-label={`MarkWise Brain Bot (${state})`}
    />
  );
}
