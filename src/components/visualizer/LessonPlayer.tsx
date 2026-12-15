"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calculator,
  Check,
  Clock,
  Code2,
  Copy,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import type { Lesson, Module } from "@/types/curriculum";
import { useProgress } from "@/lib/progress";
import CourseSidebar from "@/components/platform/CourseSidebar";
import StepDiagram from "./StepDiagram";

interface LessonPlayerProps {
  lesson: Lesson;
  module: Module;
  prevLesson?: Lesson;
  nextLesson?: Lesson;
}

function renderInlineCode(text: string): React.ReactNode {
  const parts = text.split(/(`[^`]+`)/g);
  if (parts.length === 1) return text;
  return parts.map((part, idx) =>
    part.startsWith("`") && part.endsWith("`") && part.length > 2 ? (
      <code
        key={idx}
        className="px-1.5 py-0.5 mx-0.5 rounded-md bg-[#ede9fe] text-[#5b21b6] font-mono text-[0.85em]"
      >
        {part.slice(1, -1)}
      </code>
    ) : (
      part
    )
  );
}

export default function LessonPlayer({
  lesson,
  module,
  prevLesson,
  nextLesson,
}: LessonPlayerProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const { isCompleted, toggleLesson, markCompleted } = useProgress();

  const copyCode = (key: string, code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1500);
  };

  const totalSteps = lesson.steps.length;
  const currentStep = lesson.steps[stepIndex] ?? lesson.steps[0];
  const nextStepObj = stepIndex < totalSteps - 1 ? lesson.steps[stepIndex + 1] : null;
  const completed = isCompleted(lesson.slug);
  const lessonIndexInMod =
    module.lessons.findIndex((l) => l.slug === lesson.slug) + 1;

  // Deep-link support: read ?step= on mount and sync URL as stepIndex changes
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const raw = Number(params.get("step"));
    if (Number.isInteger(raw) && raw >= 1 && raw <= totalSteps) {
      const id = window.setTimeout(() => setStepIndex(raw - 1), 0);
      return () => window.clearTimeout(id);
    }
  }, [totalSteps]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (stepIndex === 0) {
      url.searchParams.delete("step");
    } else {
      url.searchParams.set("step", String(stepIndex + 1));
    }
    window.history.replaceState(null, "", url.toString());
  }, [stepIndex]);

  // Auto-mark complete when reaching the final step
  useEffect(() => {
    if (stepIndex === totalSteps - 1) {
      markCompleted(lesson.slug);
    }
  }, [stepIndex, totalSteps, lesson.slug, markCompleted]);

  const goNext = useCallback(() => {
    setStepIndex((prev) => {
      if (prev >= totalSteps - 1) {
        setIsPlaying(false);
        return prev;
      }
      return prev + 1;
    });
  }, [totalSteps]);

  const goPrev = useCallback(() => {
    setIsPlaying(false);
    setStepIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const replay = useCallback(() => {
    setStepIndex(0);
    setIsPlaying(true);
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setStepIndex((prev) => {
        if (prev >= totalSteps - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 3500);
    return () => window.clearInterval(timer);
  }, [isPlaying, totalSteps]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        setIsPlaying((p) => {
          if (!p && stepIndex >= totalSteps - 1) {
            setStepIndex(0);
          }
          return !p;
        });
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "r" || e.key === "R") {
        if (!e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          replay();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goNext, goPrev, replay, stepIndex, totalSteps]);

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-2.5 lg:h-[calc(100vh-4.25rem)] lg:overflow-hidden">
      <div className="flex flex-col xl:flex-row gap-4 items-stretch lg:h-full">
        {/* LEFT RAIL: Collapsible Course Sidebar */}
        <div className="xl:h-full xl:overflow-y-auto shrink-0">
          <CourseSidebar activeSlug={lesson.slug} />
        </div>

        {/* CENTER + RIGHT WORKSPACE */}
        <div className="flex-1 min-w-0 w-full flex flex-col lg:h-full">
          {/* Compact Single-Row Lesson Header */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-mono font-semibold text-[#6a608a]">
                {module.number}. {module.title} · Lesson {lessonIndexInMod} of{" "}
                {module.lessons.length}
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#241e38] font-heading leading-tight">
                {lesson.title}
              </h1>
              <p className="mt-0.5 text-xs sm:text-sm text-[#595075] max-w-3xl line-clamp-1">
                {lesson.scenario}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span className="clay-pill inline-flex items-center gap-1 px-2.5 py-1 bg-[#d8f3dc] text-[#134e32] text-[11px] font-mono font-semibold">
                <Clock className="w-3 h-3" />
                {lesson.durationMin} min
              </span>
              <span className="clay-pill px-2.5 py-1 bg-[#fef3c7] text-[#78350f] text-[11px] font-mono font-semibold">
                {lesson.difficulty}
              </span>
              <span className="clay-pill px-2.5 py-1 bg-[#ede9fe] text-[#5b21b6] text-[11px] font-mono font-semibold">
                {totalSteps} steps
              </span>
              <button
                type="button"
                onClick={() => toggleLesson(lesson.slug)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold cursor-pointer ${
                  completed ? "clay-btn-mint" : "clay-btn text-[#241e38]"
                }`}
              >
                <span
                  className={`w-3.5 h-3.5 rounded flex items-center justify-center ${
                    completed ? "bg-[#134e32] text-[#c7f0d8]" : "bg-[#ebe6f7]"
                  }`}
                >
                  {completed && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>
                {completed ? "Done" : "Complete"}
              </button>
            </div>
          </div>

          {/* 2-Column Stage + Right Guide Rail (fills remaining viewport height) */}
          <div className="grid grid-cols-1 lg:grid-cols-[1.65fr_1fr] gap-4 items-stretch flex-1 min-h-0">
            {/* CENTER STAGE */}
            <div className="flex flex-col gap-2.5 min-w-0 lg:h-full">
              {/* Stage HUD (Metrics Bar above Canvas) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
                {currentStep.metrics.map((metric) => {
                  const toneClass =
                    metric.tone === "good"
                      ? "!bg-gradient-to-br !from-[#e9fbf0] !to-[#d1f5df] text-[#134e32]"
                      : metric.tone === "warn"
                      ? "!bg-gradient-to-br !from-[#fffbeb] !to-[#fef0c7] text-[#92400e]"
                      : metric.tone === "bad"
                      ? "!bg-gradient-to-br !from-[#fff1f2] !to-[#ffe0e5] text-[#9f1239]"
                      : "text-[#241e38]";

                  return (
                    <div
                      key={metric.label}
                      className={`clay-card px-3.5 py-2.5 ${toneClass}`}
                    >
                      <div className="text-[10px] font-mono uppercase tracking-wider opacity-70">
                        {metric.label}
                      </div>
                      <div className="text-sm font-mono font-bold mt-0.5">
                        {metric.value}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Isometric Canvas + Floating Replay/Pause Tools */}
              <div className="relative flex-1 min-h-0">
                <StepDiagram
                  nodes={currentStep.nodes}
                  edges={currentStep.edges}
                  stepKey={`${lesson.slug}-${currentStep.id}`}
                  fillHeight
                  showReplay={false}
                />

                {/* Stage Tools (top-left inside canvas, clear of bottom-left legend) */}
                <div className="absolute top-3 left-3 z-30 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={replay}
                    className="clay-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-mono font-bold text-[#241e38] cursor-pointer"
                    title="Replay (R)"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Replay
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isPlaying && stepIndex >= totalSteps - 1) {
                        setStepIndex(0);
                      }
                      setIsPlaying((p) => !p);
                    }}
                    className="clay-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-mono font-bold text-[#241e38] cursor-pointer"
                    title="Play / Pause (Space)"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        Pause
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        Play
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Horizontal Step Timeline Card below Canvas */}
              <div className="clay-card px-4 py-3 shrink-0">
                <div className="flex items-center justify-between text-[11px] font-mono text-[#6a608a] mb-2.5">
                  <span className="font-bold text-[#241e38] tracking-wide">
                    IN THIS LESSON
                  </span>
                  <span>
                    Step {stepIndex + 1} of {totalSteps}
                  </span>
                </div>
                <div className="flex items-start overflow-x-auto pb-0.5">
                  {lesson.steps.map((s, idx) => {
                    const active = idx === stepIndex;
                    const past = idx < stepIndex;
                    const isFirst = idx === 0;
                    const isLast = idx === totalSteps - 1;
                    const leftDone = idx <= stepIndex;
                    const rightDone = idx < stepIndex;

                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setStepIndex(idx);
                        }}
                        className="flex-1 min-w-[74px] flex flex-col items-center text-center group cursor-pointer"
                      >
                        <div className="relative w-full flex items-center justify-center">
                          {/* Left connector line */}
                          {!isFirst && (
                            <span
                              className={`absolute left-0 right-1/2 top-1/2 -translate-y-1/2 ${
                                leftDone
                                  ? "h-[2px] bg-[#241e38]"
                                  : "h-px bg-[#d8d0ec]"
                              }`}
                            />
                          )}
                          {/* Right connector line */}
                          {!isLast && (
                            <span
                              className={`absolute left-1/2 right-0 top-1/2 -translate-y-1/2 ${
                                rightDone
                                  ? "h-[2px] bg-[#241e38]"
                                  : "h-px bg-[#d8d0ec]"
                              }`}
                            />
                          )}
                          {/* Step Circle */}
                          <span
                            className={`relative z-10 w-7 h-7 rounded-full font-mono text-xs flex items-center justify-center transition-all ${
                              active
                                ? "bg-[#c2ebd0] border-2 border-[#241e38] text-[#134e32] font-bold"
                                : past
                                ? "bg-[#e3f5ea] border border-[#241e38]/60 text-[#134e32] font-semibold"
                                : "bg-[#faf8ff] border border-[#9e95b8] text-[#4a4263] font-medium group-hover:border-[#241e38]"
                            }`}
                          >
                            {idx + 1}
                          </span>
                        </div>
                        <span
                          className={`mt-1.5 px-1 text-[11px] font-mono leading-tight line-clamp-1 ${
                            active
                              ? "font-bold text-[#241e38]"
                              : "text-[#6a608a]"
                          }`}
                        >
                          {s.shortTitle ?? s.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RIGHT GUIDE RAIL */}
            <div className="space-y-3 lg:h-full lg:overflow-y-auto pr-0.5">
              <div className="clay-card p-5">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-mono font-bold text-[#241e38]">
                    STEP {stepIndex + 1} / {totalSteps}
                  </span>
                  {(() => {
                    const chapter =
                      currentStep.chapter ??
                      (stepIndex === 0 ? "problem" : undefined);
                    if (!chapter) return null;
                    const badgeMap = {
                      problem: {
                        label: "PROBLEM",
                        cls: "bg-[#ffe4e6] text-[#9f1239]",
                      },
                      walkthrough: {
                        label: "WALKTHROUGH",
                        cls: "bg-[#ede9fe] text-[#5b21b6]",
                      },
                      "edge-case": {
                        label: "EDGE CASE",
                        cls: "bg-[#fef3c7] text-[#92400e]",
                      },
                      recap: {
                        label: "RECAP",
                        cls: "bg-[#d1fae5] text-[#065f46]",
                      },
                    }[chapter];
                    return (
                      <span
                        className={`clay-pill px-2.5 py-0.5 text-[10px] font-mono font-bold ${badgeMap.cls}`}
                      >
                        {badgeMap.label}
                      </span>
                    );
                  })()}
                </div>

                <h2 className="text-lg font-bold text-[#241e38] font-heading">
                  {currentStep.title}
                </h2>

                {currentStep.body && currentStep.body.length > 0 ? (
                  <div className="mt-2.5 space-y-2.5">
                    {currentStep.body.map((para, i) => (
                      <p
                        key={i}
                        className="text-sm leading-relaxed text-[#4a4263]"
                      >
                        {renderInlineCode(para)}
                      </p>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-sm leading-relaxed text-[#4a4263]">
                    {renderInlineCode(currentStep.description)}
                  </p>
                )}

                {/* WHAT CHANGED vertical diff list */}
                {currentStep.changes && currentStep.changes.length > 0 && (
                  <div className="mt-4 space-y-1.5">
                    <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#6a608a]">
                      WHAT CHANGED
                    </div>
                    <ul className="space-y-1.5">
                      {currentStep.changes.map((chg) => {
                        const trimmed = chg.trimStart();
                        const symbol = trimmed.startsWith("+")
                          ? "+"
                          : trimmed.startsWith("−") || trimmed.startsWith("-")
                          ? "−"
                          : "~";
                        const label = trimmed.replace(/^[+−~-]\s*/, "");
                        const badgeCls =
                          symbol === "+"
                            ? "bg-[#d8f3dc] text-[#134e32] border-[#a7f3d0]"
                            : symbol === "−"
                            ? "bg-[#ffe4e6] text-[#9f1239] border-[#fecdd3]"
                            : "bg-[#fef3c7] text-[#92400e] border-[#fde68a]";
                        return (
                          <li
                            key={chg}
                            className="flex items-center gap-2 text-xs font-mono text-[#3b3355]"
                          >
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] font-bold shrink-0 ${badgeCls}`}
                            >
                              {symbol}
                            </span>
                            <span>{label}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {/* Typed Callout (or legacy keyIdea) */}
                {currentStep.callout ? (
                  (() => {
                    const c = currentStep.callout;
                    const styles = {
                      insight: {
                        wrap: "bg-[#f3e8ff]/70 border-[#ddd6fe]",
                        title: "text-[#5b21b6]",
                        body: "text-[#3b0764]",
                        defaultTitle: "KEY INSIGHT",
                        Icon: Lightbulb,
                      },
                      warning: {
                        wrap: "bg-[#fff1f2]/90 border-[#fecdd3]",
                        title: "text-[#9f1239]",
                        body: "text-[#881337]",
                        defaultTitle: "WATCH OUT",
                        Icon: AlertTriangle,
                      },
                      math: {
                        wrap: "bg-[#ecfeff]/90 border-[#a5f3fc]",
                        title: "text-[#0e7490]",
                        body: "text-[#164e63]",
                        defaultTitle: "BACK-OF-THE-ENVELOPE MATH",
                        Icon: Calculator,
                      },
                      code: {
                        wrap: "bg-[#f8fafc] border-[#e2e8f0]",
                        title: "text-[#334155]",
                        body: "text-[#334155]",
                        defaultTitle: "IN PRODUCTION",
                        Icon: Code2,
                      },
                      next: {
                        wrap: "bg-[#ecfdf5]/90 border-[#a7f3d0]",
                        title: "text-[#065f46]",
                        body: "text-[#064e3b]",
                        defaultTitle: "COMING UP NEXT",
                        Icon: ArrowRight,
                      },
                    }[c.kind];
                    const CalloutIcon = styles.Icon;
                    return (
                      <div
                        className={`mt-4 rounded-lg border p-3.5 ${styles.wrap}`}
                      >
                        <div
                          className={`flex items-center gap-1.5 text-[11px] font-mono font-bold mb-1 ${styles.title}`}
                        >
                          <CalloutIcon className="w-3.5 h-3.5" />
                          {c.title ?? styles.defaultTitle}
                        </div>
                        <p className={`text-xs leading-relaxed ${styles.body}`}>
                          {renderInlineCode(c.text)}
                        </p>
                        {c.code && (
                          <div className="mt-2.5 relative">
                            <button
                              type="button"
                              onClick={() => copyCode(`step-${currentStep.id}`, c.code!)}
                              className="absolute top-2 right-2 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-mono text-[#e2e8f0] inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedKey === `step-${currentStep.id}` ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-400" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  Copy
                                </>
                              )}
                            </button>
                            <pre className="overflow-x-auto rounded-xl bg-[#1e1b2e] p-3 pr-16 text-[11px] leading-relaxed font-mono text-[#e2e8f0]">
                              <code>{c.code}</code>
                            </pre>
                          </div>
                        )}
                      </div>
                    );
                  })()
                ) : (
                  currentStep.keyIdea && (
                    <div className="mt-4 clay-panel p-3.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold text-[#5b21b6] mb-1">
                        <Lightbulb className="w-3.5 h-3.5" />
                        KEY IDEA
                      </div>
                      <p className="text-xs leading-relaxed text-[#3b0764]">
                        {currentStep.keyIdea}
                      </p>
                    </div>
                  )
                )}

                {/* Side-by-side Comparison Card */}
                {currentStep.compare && (
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="rounded-lg border border-[#dad3c6] bg-white p-3">
                      <div className="text-[11px] font-mono font-bold text-[#6a608a] mb-1.5">
                        {currentStep.compare.leftTitle}
                      </div>
                      <ul className="space-y-1">
                        {currentStep.compare.leftItems.map((item) => (
                          <li
                            key={item}
                            className="text-xs text-[#4a4263] leading-snug"
                          >
                            • {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-lg border border-[#c4b5fd] bg-[#f5f3ff]/80 p-3">
                      <div className="text-[11px] font-mono font-bold text-[#5b21b6] mb-1.5">
                        {currentStep.compare.rightTitle}
                      </div>
                      <ul className="space-y-1">
                        {currentStep.compare.rightItems.map((item) => (
                          <li
                            key={item}
                            className="text-xs text-[#241e38] leading-snug"
                          >
                            • {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {/* Recap Takeaways */}
                {currentStep.takeaways && currentStep.takeaways.length > 0 && (
                  <div className="mt-4 rounded-lg border border-[#a7f3d0] bg-[#ecfdf5]/80 p-3.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold text-[#065f46] mb-2">
                      <Sparkles className="w-3.5 h-3.5" />
                      TAKEAWAYS
                    </div>
                    <ul className="space-y-1.5">
                      {currentStep.takeaways.map((item) => (
                        <li
                          key={item}
                          className="flex items-start gap-2 text-xs text-[#064e3b]"
                        >
                          <Check className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#059669]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Neo-Brutalist Back / Next Step Buttons */}
                <div className="mt-5 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={goPrev}
                    disabled={stepIndex === 0}
                    className="rounded-xl border border-[#1e1b2e] bg-white px-3.5 py-2 text-xs font-mono font-bold text-[#241e38] shadow-[0_2px_0_#1e1b2e] hover:bg-[#faf8ff] disabled:opacity-40 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer"
                  >
                    ← Back
                  </button>

                  {nextStepObj ? (
                    <button
                      type="button"
                      onClick={goNext}
                      className="flex-1 rounded-xl border border-[#1e1b2e] bg-[#c2ebd0] px-4 py-2 text-xs font-mono font-bold text-[#134e32] shadow-[0_2px_0_#1e1b2e] hover:bg-[#b2e4c3] truncate cursor-pointer text-center"
                    >
                      Next: {nextStepObj.shortTitle ?? nextStepObj.title} →
                    </button>
                  ) : nextLesson ? (
                    <Link
                      href={`/lesson/${nextLesson.slug}`}
                      className="flex-1 rounded-xl border border-[#1e1b2e] bg-[#c2ebd0] px-4 py-2 text-xs font-mono font-bold text-[#134e32] shadow-[0_2px_0_#1e1b2e] hover:bg-[#b2e4c3] truncate text-center"
                    >
                      Next Lesson: {nextLesson.title} →
                    </Link>
                  ) : (
                    <Link
                      href="/practice"
                      className="flex-1 rounded-xl border border-[#1e1b2e] bg-[#c2ebd0] px-4 py-2 text-xs font-mono font-bold text-[#134e32] shadow-[0_2px_0_#1e1b2e] hover:bg-[#b2e4c3] truncate text-center"
                    >
                      Go to Practice →
                    </Link>
                  )}
                </div>

                {/* Compact Keyboard Legend under Back / Next */}
                <div className="mt-2.5 flex items-center justify-center gap-2 text-[10px] font-mono text-[#6a608a]">
                  <span className="inline-flex items-center gap-1">
                    <kbd className="px-1 py-0.5 rounded border border-[#d8d0ec] bg-white text-[#4a4263]">
                      ←
                    </kbd>
                    <kbd className="px-1 py-0.5 rounded border border-[#d8d0ec] bg-white text-[#4a4263]">
                      →
                    </kbd>
                    step
                  </span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <kbd className="px-1 py-0.5 rounded border border-[#d8d0ec] bg-white text-[#4a4263]">
                      R
                    </kbd>
                    replay
                  </span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <kbd className="px-1.5 py-0.5 rounded border border-[#d8d0ec] bg-white text-[#4a4263]">
                      Space
                    </kbd>
                    pause
                  </span>
                </div>
              </div>

              {/* YOU'LL LEARN Progressive Checklist */}
              <div className="clay-panel p-4">
                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#241e38] mb-2.5">
                  YOU&apos;LL LEARN
                </div>
                <ul className="space-y-2">
                  {lesson.youWillLearn.map((item, idx) => {
                    const checked =
                      completed ||
                      (idx === 0 && stepIndex >= 0) ||
                      stepIndex >= Math.ceil(((idx + 1) / lesson.youWillLearn.length) * (totalSteps - 1));
                    return (
                      <li
                        key={item}
                        className={`flex items-start gap-2 text-xs font-mono ${
                          checked ? "text-[#241e38] font-medium" : "text-[#6a608a]"
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 mt-0.5 border ${
                            checked
                              ? "bg-[#c2ebd0] border-[#1e1b2e] text-[#134e32]"
                              : "bg-white border-[#9e95b8] text-transparent"
                          }`}
                        >
                          {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </span>
                        <span>{item}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Prev / Next Lesson Footer */}
              <div className="flex items-center justify-between gap-2 pt-1">
                {prevLesson ? (
                  <Link
                    href={`/lesson/${prevLesson.slug}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 hover:text-[#1e1b18]"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    {prevLesson.title}
                  </Link>
                ) : (
                  <span />
                )}
                {nextLesson && (
                  <Link
                    href={`/lesson/${nextLesson.slug}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 hover:text-[#1e1b18]"
                  >
                    {nextLesson.title}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            </div>
          </div>

          {/* FULL-WIDTH LESSON DEEP DIVE removed to keep 1-screen cockpit clean */}
        </div>
      </div>
    </div>
  );
}
