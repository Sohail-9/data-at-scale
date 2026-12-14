"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Lightbulb,
  RotateCcw,
  Wrench,
  XCircle,
} from "lucide-react";
import { PRACTICE_QUESTIONS } from "@/data/extras";
import StepDiagram from "@/components/visualizer/StepDiagram";

const PRACTICE_STORAGE_KEY = "datascale_practice_solved_v1";

export default function PracticePage() {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [selectedByQ, setSelectedByQ] = useState<Record<string, string>>({});
  const [solvedIds, setSolvedIds] = useState<string[]>([]);
  const [showHint, setShowHint] = useState(false);
  const [difficultyFilter, setDifficultyFilter] = useState<string>("All");

  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(PRACTICE_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setSolvedIds(parsed.filter((x): x is string => typeof x === "string"));
          }
        }
      } catch {
        // ignore
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const persistSolved = (next: string[]) => {
    setSolvedIds(next);
    try {
      window.localStorage.setItem(PRACTICE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const activeIdx = PRACTICE_QUESTIONS.findIndex((q) => q.id === activeId);
  const activeQ = activeIdx >= 0 ? PRACTICE_QUESTIONS[activeIdx] : null;

  const handleSelectOption = (qId: string, optId: string, correctId: string) => {
    setSelectedByQ((prev) => ({ ...prev, [qId]: optId }));
    if (optId === correctId && !solvedIds.includes(qId)) {
      persistSolved([...solvedIds, qId]);
    }
  };

  const handleUndo = (qId: string) => {
    setSelectedByQ((prev) => {
      const copy = { ...prev };
      delete copy[qId];
      return copy;
    });
  };

  // SPLIT-VIEW INTERACTIVE INCIDENT SIMULATOR
  if (activeQ) {
    const selected = selectedByQ[activeQ.id];
    const selectedOpt = activeQ.options.find((o) => o.id === selected);
    const isAnswered = Boolean(selected);
    const isFixed = selected === activeQ.correctOptionId;
    const isWrong = isAnswered && !isFixed;

    const nodes = isFixed
      ? activeQ.afterNodes
      : isWrong && selectedOpt?.outcome
      ? selectedOpt.outcome.nodes
      : activeQ.beforeNodes;
    const edges = isFixed
      ? activeQ.afterEdges
      : isWrong && selectedOpt?.outcome
      ? selectedOpt.outcome.edges
      : activeQ.beforeEdges;
    const metrics = isFixed
      ? activeQ.afterMetrics
      : isWrong && selectedOpt?.outcome
      ? selectedOpt.outcome.metrics
      : activeQ.beforeMetrics;
    const statusBadge = isFixed
      ? "SYSTEM RECOVERED"
      : isWrong && selectedOpt?.outcome
      ? selectedOpt.outcome.badge
      : "LIVE INCIDENT";

    const nextQ =
      activeIdx < PRACTICE_QUESTIONS.length - 1
        ? PRACTICE_QUESTIONS[activeIdx + 1]
        : null;

    return (
      <div className="w-full px-4 sm:px-6 lg:px-8 py-6">
        {/* Top Breadcrumb + Header */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <button
              type="button"
              onClick={() => setActiveId(null)}
              className="clay-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-bold text-[#241e38] mb-2 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Practice / Fix the incident
            </button>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#241e38] font-heading">
              {activeQ.title}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="clay-pill px-3 py-1 bg-[#fef3c7] text-[#78350f] text-[11px] font-mono font-semibold">
                {activeQ.moduleTitle}
              </span>
              <span className="clay-pill px-3 py-1 bg-[#d8f3dc] text-[#134e32] text-[11px] font-mono font-semibold">
                {activeQ.difficulty}
              </span>
              <span className="clay-pill inline-flex items-center gap-1 px-3 py-1 bg-[#ede9fe] text-[#5b21b6] text-[11px] font-mono font-semibold">
                <Clock className="w-3 h-3" />
                {activeQ.durationMin} min
              </span>
            </div>
          </div>

          <div
            className={`px-4 py-1.5 text-xs font-mono font-bold ${
              isFixed
                ? "clay-btn-mint"
                : isWrong
                ? "clay-pill bg-[#fef3c7] text-[#92400e]"
                : "clay-pill bg-[#ffe4e6] text-[#9f1239]"
            }`}
          >
            {statusBadge}
          </div>
        </div>

        {/* Split View: Diagram Left + Incident & Choices Right */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_1fr] gap-5 items-start">
          {/* LEFT: Live HUD Metrics + Isometric Diagram */}
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {metrics.map((metric) => {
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
                    className={`clay-card !rounded-2xl px-3.5 py-2.5 ${toneClass}`}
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

            <StepDiagram
              nodes={nodes}
              edges={edges}
              stepKey={`${activeQ.id}-${selected ?? "before"}`}
            />
          </div>

          {/* RIGHT: Incident Narrative + Multiple Choice + Controls */}
          <div className="clay-card p-5 space-y-4">
            <div>
              <span className="clay-pill inline-block px-2.5 py-0.5 bg-[#ffe4e6] text-[#9f1239] text-[10px] font-mono font-bold mb-2">
                THE INCIDENT
              </span>
              <p className="text-sm leading-relaxed text-[#4a4263]">
                {activeQ.scenario}
              </p>
            </div>

            <div className="pt-3 border-t border-[#4a4263]/10">
              <h2 className="text-base font-bold text-[#241e38] mb-3">
                {activeQ.question}
              </h2>

              <div className="space-y-2.5">
                {activeQ.options.map((opt, idx) => {
                  const letter = String.fromCharCode(65 + idx);
                  const chosen = selected === opt.id;
                  const rightOption = opt.id === activeQ.correctOptionId;

                  let cardStyle = "clay-btn text-[#241e38]";
                  if (isFixed) {
                    if (rightOption) {
                      cardStyle = "clay-btn-mint";
                    } else {
                      cardStyle = "clay-panel !rounded-2xl opacity-60";
                    }
                  } else if (chosen && !rightOption) {
                    cardStyle = "clay-card !rounded-2xl !bg-[#ffe4e6]";
                  }

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isFixed}
                      onClick={() =>
                        handleSelectOption(
                          activeQ.id,
                          opt.id,
                          activeQ.correctOptionId
                        )
                      }
                      className={`w-full text-left p-3.5 transition-all flex items-start gap-3 ${
                        isFixed ? "cursor-default" : "cursor-pointer"
                      } ${cardStyle}`}
                    >
                      <span className="w-6 h-6 rounded-lg bg-white/90 shadow-xs font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 text-[#241e38]">
                        {letter}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-[#241e38]">
                          {opt.label}
                        </div>
                        {isAnswered && (
                          <div className="text-xs text-[#4a4263] mt-0.5">
                            {opt.detail}
                          </div>
                        )}
                      </div>
                      {isAnswered && rightOption && (
                        <CheckCircle2 className="w-4 h-4 text-[#065f46] shrink-0 mt-0.5" />
                      )}
                      {isAnswered && chosen && !rightOption && (
                        <XCircle className="w-4 h-4 text-[#9f1239] shrink-0 mt-0.5" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {isAnswered && (
              <div
                className={`clay-panel !rounded-2xl p-3.5 text-xs leading-relaxed ${
                  isFixed
                    ? "!bg-[#d8f3dc] text-[#134e32]"
                    : "!bg-[#fef3c7] text-[#78350f]"
                }`}
              >
                <span className="font-bold">
                  {isFixed ? "Fixed! " : "Side-effect: "}
                </span>
                {isFixed
                  ? activeQ.explanation
                  : `${selectedOpt?.detail ?? ""} Try another option or click Undo.`}
              </div>
            )}

            {activeQ.hint && !isFixed && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowHint((h) => !h)}
                  className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#5b21b6] hover:underline cursor-pointer"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  {showHint ? "Hide hint" : "Need a hint?"}
                </button>
                {showHint && (
                  <div className="mt-2 rounded-2xl bg-[#f5f3ff] border border-[#ddd6fe] p-3 text-xs text-[#3b0764] leading-relaxed">
                    {activeQ.hint}
                  </div>
                )}
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-2.5">
              {isAnswered ? (
                <button
                  type="button"
                  onClick={() => handleUndo(activeQ.id)}
                  className="clay-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#241e38] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Undo
                </button>
              ) : (
                <span className="text-[11px] font-mono text-[#6a608a]">
                  Pick a fix to update the diagram
                </span>
              )}

              <div className="flex items-center gap-2">
                {activeQ.relatedLessonSlug && (
                  <Link
                    href={`/lesson/${activeQ.relatedLessonSlug}`}
                    className="clay-btn inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#241e38]"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[#5b21b6]" />
                    Review Lesson
                  </Link>
                )}
                {nextQ && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowHint(false);
                      setActiveId(nextQ.id);
                    }}
                    className="clay-btn-mint inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    Next exercise
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // PRACTICE OVERVIEW GRID
  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#1e1b18] font-heading">
            Put it to work
          </h1>
          <p className="text-sm sm:text-base text-zinc-700 mt-1.5 max-w-2xl">
            Short incident exercises on the same isometric diagrams: read the live signals, pick the right fix, and watch the system recover.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="clay-panel !rounded-2xl flex items-center gap-1 p-1">
            {["All", "Beginner", "Intermediate", "Advanced"].map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setDifficultyFilter(level)}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  difficultyFilter === level
                    ? "clay-btn-violet"
                    : "text-[#595075] hover:bg-white/60"
                }`}
              >
                {level}
              </button>
            ))}
          </div>

          <div className="clay-btn-violet px-4 py-2 text-xs font-mono font-bold">
            <span>{solvedIds.length}</span> of{" "}
            {PRACTICE_QUESTIONS.length} done
          </div>
        </div>
      </div>

      <div className="mb-4">
        <div className="flex items-center gap-2 text-lg font-bold text-[#241e38] font-heading">
          <Wrench className="w-4 h-4 text-[#5b21b6]" />
          Fix the incident
        </div>
        <p className="text-xs sm:text-sm text-[#595075] mt-0.5">
          A live data pipeline is in trouble. Inspect the diagram and metrics, pick a fix, and see what happens.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {(difficultyFilter === "All"
          ? PRACTICE_QUESTIONS
          : PRACTICE_QUESTIONS.filter((q) => q.difficulty === difficultyFilter)
        ).map((q) => {
          const solved = solvedIds.includes(q.id);

          return (
            <button
              key={q.id}
              type="button"
              onClick={() => setActiveId(q.id)}
              className={`text-left p-5 transition-all cursor-pointer flex flex-col justify-between hover:-translate-y-1 ${
                solved
                  ? "clay-card !bg-gradient-to-br !from-[#eefbf3] !to-[#d8f3dc]"
                  : "clay-card"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <h2 className="text-base font-bold text-[#241e38] font-heading">
                    {q.title}
                  </h2>
                  {solved && (
                    <span className="w-6 h-6 rounded-lg bg-[#10b981] text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#595075] leading-relaxed line-clamp-3">
                  {q.scenario}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-[#4a4263]/10 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="clay-pill px-2.5 py-0.5 bg-[#fef3c7] text-[#78350f] text-[10px] font-mono font-semibold">
                    {q.moduleTitle}
                  </span>
                  <span className="clay-pill px-2.5 py-0.5 bg-[#d8f3dc] text-[#134e32] text-[10px] font-mono font-semibold">
                    {q.difficulty}
                  </span>
                  <span className="clay-pill px-2.5 py-0.5 bg-[#ede9fe] text-[#5b21b6] text-[10px] font-mono font-semibold">
                    {q.durationMin} min
                  </span>
                </div>
                <ArrowRight className="w-4 h-4 text-[#5b21b6]" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
