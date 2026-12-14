"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calculator,
  Check,
  CheckCircle2,
  Clock,
  Crosshair,
  HelpCircle,
  Lightbulb,
  RefreshCw,
  RotateCcw,
  Wrench,
  XCircle,
} from "lucide-react";
import {
  MATH_EXERCISES,
  PRACTICE_QUESTIONS,
  QUICK_CHECK_EXERCISES,
  SPOT_EXERCISES,
} from "@/data/extras";
import type { MathExercise } from "@/types/curriculum";
import StepDiagram from "@/components/visualizer/StepDiagram";

const PRACTICE_STORAGE_KEY = "datascale_practice_solved_v1";

type ActiveMode =
  | { kind: "incident"; id: string }
  | { kind: "spot"; id: string }
  | { kind: "math"; id: string }
  | { kind: "quick"; id: string }
  | null;

interface MathRound {
  prompt: string;
  unit: string;
  answer: number;
  formula: string;
}

function generateMathRound(kind: MathExercise["kind"]): MathRound {
  if (kind === "parquet-sizing") {
    const eps = [10_000, 25_000, 50_000, 80_000][Math.floor(Math.random() * 4)];
    const bytesPerEvent = [400, 500, 800, 1000][Math.floor(Math.random() * 4)];
    const ratio = [5, 8, 10][Math.floor(Math.random() * 3)];
    const rawGb = Math.round((eps * 86_400 * bytesPerEvent) / 1e9);
    const pqGb = Math.round(rawGb / ratio);
    return {
      prompt: `Your pipeline ingests ${eps.toLocaleString()} events/sec at ${bytesPerEvent} bytes/event. With ${ratio}x Parquet+Zstd compression, roughly how many GB/day are stored in S3?`,
      unit: "GB/day",
      answer: pqGb,
      formula: `${eps.toLocaleString()} × 86,400 × ${bytesPerEvent} B ≈ ${rawGb.toLocaleString()} GB raw ÷ ${ratio} = ${pqGb.toLocaleString()} GB/day`,
    };
  }

  if (kind === "kafka-partitions") {
    const peakMb = [120, 180, 240, 360, 480][Math.floor(Math.random() * 5)];
    const perPart = [15, 20, 30][Math.floor(Math.random() * 3)];
    const parts = Math.ceil(peakMb / perPart);
    return {
      prompt: `Peak traffic hits ${peakMb} MB/s and each consumer pod sustains ${perPart} MB/s per partition. What is the minimum number of Kafka partitions needed to keep up?`,
      unit: "partitions",
      answer: parts,
      formula: `${peakMb} MB/s ÷ ${perPart} MB/s per partition = ${parts} partitions (and ${parts} max active consumer pods)`,
    };
  }

  // warehouse-scan
  const totalTb = [10, 20, 30, 40][Math.floor(Math.random() * 4)];
  const days = [100, 200, 400][Math.floor(Math.random() * 3)];
  const lookback = 3;
  const prunedGb = Math.round(((totalTb * 1000) / days) * lookback);
  return {
    prompt: `A ${totalTb} TB table holds ${days} days of history. Switching from full-refresh to a ${lookback}-day incremental MERGE scans roughly how many GB per run?`,
    unit: "GB/run",
    answer: prunedGb,
    formula: `(${totalTb} TB = ${(totalTb * 1000).toLocaleString()} GB) ÷ ${days} days × ${lookback} days = ${prunedGb.toLocaleString()} GB/run`,
  };
}

export default function PracticePage() {
  const [active, setActive] = useState<ActiveMode>(null);
  const [selectedByQ, setSelectedByQ] = useState<Record<string, string>>({});
  const [spotPickedByQ, setSpotPickedByQ] = useState<Record<string, string>>({});
  const [quickAnswers, setQuickAnswers] = useState<Record<string, number>>({});
  const [mathRound, setMathRound] = useState<MathRound | null>(null);
  const [mathInput, setMathInput] = useState("");
  const [mathChecked, setMathChecked] = useState<boolean | null>(null);
  const [solvedIds, setSolvedIds] = useState<string[]>([]);
  const [showHint, setShowHint] = useState(false);
  const [difficultyFilter, setDifficultyFilter] = useState<string>("All");

  const totalExercises =
    PRACTICE_QUESTIONS.length +
    SPOT_EXERCISES.length +
    MATH_EXERCISES.length +
    QUICK_CHECK_EXERCISES.length;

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

  const markSolved = (id: string) => {
    if (solvedIds.includes(id)) return;
    const next = [...solvedIds, id];
    setSolvedIds(next);
    try {
      window.localStorage.setItem(PRACTICE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  // 1. INCIDENT PLAYER
  if (active?.kind === "incident") {
    const activeQ = PRACTICE_QUESTIONS.find((q) => q.id === active.id);
    if (activeQ) {
      const selectedId = selectedByQ[activeQ.id];
      const isAnswered = Boolean(selectedId);
      const isFixed = selectedId === activeQ.correctOptionId;
      const selectedOpt = activeQ.options.find((o) => o.id === selectedId);

      const metrics = isFixed
        ? activeQ.afterMetrics
        : selectedOpt?.outcome?.metrics ?? activeQ.beforeMetrics;
      const nodes = isFixed
        ? activeQ.afterNodes
        : selectedOpt?.outcome?.nodes ?? activeQ.beforeNodes;
      const edges = isFixed
        ? activeQ.afterEdges
        : selectedOpt?.outcome?.edges ?? activeQ.beforeEdges;
      const stageBadge = isFixed
        ? "RECOVERED"
        : selectedOpt?.outcome?.badge ?? "SYSTEM ON FIRE";

      const currentIdx = PRACTICE_QUESTIONS.findIndex((q) => q.id === activeQ.id);
      const nextQ =
        currentIdx >= 0 && currentIdx < PRACTICE_QUESTIONS.length - 1
          ? PRACTICE_QUESTIONS[currentIdx + 1]
          : null;

      return (
        <div className="w-full px-4 sm:px-6 lg:px-8 py-6">
          <button
            type="button"
            onClick={() => setActive(null)}
            className="clay-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-[#241e38] mb-5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All practice exercises
          </button>

          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <span className="clay-pill px-3 py-0.5 bg-[#fef3c7] text-[#78350f] text-[11px] font-mono font-semibold">
                  {activeQ.moduleTitle}
                </span>
                <span className="clay-pill px-3 py-0.5 bg-[#d8f3dc] text-[#134e32] text-[11px] font-mono font-semibold">
                  {activeQ.difficulty}
                </span>
                <span className="clay-pill inline-flex items-center gap-1 px-3 py-0.5 bg-[#ede9fe] text-[#5b21b6] text-[11px] font-mono font-semibold">
                  <Clock className="w-3 h-3" />
                  {activeQ.durationMin} min
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#241e38] font-heading">
                {activeQ.title}
              </h1>
              <p className="text-sm text-[#595075] mt-1 max-w-3xl">
                {activeQ.scenario}
              </p>
            </div>

            <div
              className={`clay-pill px-3.5 py-1.5 text-xs font-mono font-bold ${
                isFixed
                  ? "bg-[#d8f3dc] text-[#134e32]"
                  : "bg-[#ffe4e6] text-[#9f1239]"
              }`}
            >
              {stageBadge}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_1fr] gap-5 items-start">
            <div className="space-y-3.5 min-w-0">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {metrics.map((m) => {
                  const toneClass =
                    m.tone === "good"
                      ? "!bg-gradient-to-br !from-[#e9fbf0] !to-[#d1f5df] text-[#134e32]"
                      : m.tone === "warn"
                      ? "!bg-gradient-to-br !from-[#fffbeb] !to-[#fef0c7] text-[#92400e]"
                      : m.tone === "bad"
                      ? "!bg-gradient-to-br !from-[#fff1f2] !to-[#ffe0e5] text-[#9f1239]"
                      : "text-[#241e38]";

                  return (
                    <div
                      key={m.label}
                      className={`clay-card !rounded-2xl px-3.5 py-2.5 ${toneClass}`}
                    >
                      <div className="text-[10px] font-mono uppercase tracking-wider opacity-70">
                        {m.label}
                      </div>
                      <div className="text-sm font-mono font-bold mt-0.5">
                        {m.value}
                      </div>
                    </div>
                  );
                })}
              </div>

              <StepDiagram
                nodes={nodes}
                edges={edges}
                stepKey={`${activeQ.id}-${selectedId ?? "init"}`}
              />
            </div>

            <div className="clay-card p-5 space-y-4">
              <div>
                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#5b21b6] mb-1">
                  PICK THE FIX
                </div>
                <h2 className="text-base font-bold text-[#241e38] font-heading">
                  {activeQ.question}
                </h2>
              </div>

              <div className="space-y-2.5">
                {activeQ.options.map((opt) => {
                  const chosen = selectedId === opt.id;
                  const correct = opt.id === activeQ.correctOptionId;

                  let cardStyle = "clay-card !rounded-2xl hover:-translate-y-0.5";
                  if (chosen && correct) {
                    cardStyle = "clay-card !rounded-2xl !bg-[#d8f3dc]";
                  } else if (chosen && !correct) {
                    cardStyle = "clay-card !rounded-2xl !bg-[#ffe4e6]";
                  }

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSelectedByQ((prev) => ({ ...prev, [activeQ.id]: opt.id }));
                        if (opt.id === activeQ.correctOptionId) {
                          markSolved(activeQ.id);
                        }
                      }}
                      className={`w-full text-left p-3.5 transition-all cursor-pointer ${cardStyle}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-bold text-[#241e38]">
                          <span className="font-mono text-[#5b21b6] mr-1.5">
                            {opt.id.toUpperCase()}.
                          </span>
                          {opt.label}
                        </div>
                        {chosen &&
                          (correct ? (
                            <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                          ) : (
                            <XCircle className="w-4 h-4 text-[#e11d48] shrink-0" />
                          ))}
                      </div>
                      {chosen && (
                        <p className="mt-1.5 text-[11px] text-[#4a4263] leading-relaxed">
                          {opt.detail}
                        </p>
                      )}
                    </button>
                  );
                })}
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
                    onClick={() =>
                      setSelectedByQ((prev) => {
                        const next = { ...prev };
                        delete next[activeQ.id];
                        return next;
                      })
                    }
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
                        setActive({ kind: "incident", id: nextQ.id });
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
  }

  // 2. SPOT THE WEAK POINT PLAYER
  if (active?.kind === "spot") {
    const ex = SPOT_EXERCISES.find((s) => s.id === active.id);
    if (ex) {
      const picked = spotPickedByQ[ex.id];
      const isRight = picked ? ex.weakNodeIds.includes(picked) : false;
      const pickedLabel = ex.nodes.find((n) => n.id === picked)?.label;

      return (
        <div className="w-full px-4 sm:px-6 lg:px-8 py-6">
          <button
            type="button"
            onClick={() => setActive(null)}
            className="clay-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-[#241e38] mb-5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All practice exercises
          </button>

          <div className="mb-5">
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="clay-pill px-3 py-0.5 bg-[#fef3c7] text-[#78350f] text-[11px] font-mono font-semibold">
                {ex.moduleTitle}
              </span>
              <span className="clay-pill px-3 py-0.5 bg-[#d8f3dc] text-[#134e32] text-[11px] font-mono font-semibold">
                {ex.difficulty}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#241e38] font-heading">
              {ex.title}
            </h1>
            <p className="text-sm text-[#595075] mt-1 max-w-3xl">{ex.scenario}</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1.6fr_1fr] gap-5 items-start">
            <div className="space-y-3.5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {ex.metrics.map((m) => (
                  <div key={m.label} className="clay-card !rounded-2xl px-3.5 py-2.5">
                    <div className="text-[10px] font-mono uppercase tracking-wider opacity-70">
                      {m.label}
                    </div>
                    <div className="text-sm font-mono font-bold mt-0.5">{m.value}</div>
                  </div>
                ))}
              </div>
              <StepDiagram
                nodes={ex.nodes}
                edges={ex.edges}
                stepKey={ex.id}
                onNodeClick={(nodeId) => {
                  setSpotPickedByQ((prev) => ({ ...prev, [ex.id]: nodeId }));
                  if (ex.weakNodeIds.includes(nodeId)) {
                    markSolved(ex.id);
                  }
                }}
              />
            </div>

            <div className="clay-card p-5 space-y-4">
              <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#5b21b6]">
                SPOT THE WEAK POINT
              </div>
              <h2 className="text-base font-bold text-[#241e38] font-heading">
                {ex.prompt}
              </h2>
              {!picked ? (
                <p className="text-xs text-[#595075] leading-relaxed">
                  Inspect the diagram and telemetry, then click directly on the failing or bottleneck component.
                </p>
              ) : isRight ? (
                <div className="clay-panel !rounded-2xl !bg-[#d8f3dc] p-4 text-xs text-[#134e32] leading-relaxed space-y-1.5">
                  <div className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Nailed it — {pickedLabel}
                  </div>
                  <p>{ex.explanation}</p>
                </div>
              ) : (
                <div className="clay-panel !rounded-2xl !bg-[#ffe4e6] p-4 text-xs text-[#9f1239] leading-relaxed">
                  <div className="font-bold flex items-center gap-1.5">
                    <XCircle className="w-4 h-4" />
                    Not {pickedLabel}
                  </div>
                  <p className="mt-1">That component is healthy or redundant. Try clicking another node on the diagram.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }
  }

  // 3. DO THE MATH PLAYER
  if (active?.kind === "math") {
    const ex = MATH_EXERCISES.find((m) => m.id === active.id);
    if (ex && mathRound) {
      const checkMath = (e: React.FormEvent) => {
        e.preventDefault();
        const val = Number(mathInput.replace(/,/g, "").trim());
        if (!Number.isFinite(val)) return;
        const ok = Math.abs(val - mathRound.answer) <= Math.max(1, mathRound.answer * 0.15);
        setMathChecked(ok);
        if (ok) markSolved(ex.id);
      };

      return (
        <div className="w-full px-4 sm:px-6 lg:px-8 py-6 max-w-3xl mx-auto">
          <button
            type="button"
            onClick={() => setActive(null)}
            className="clay-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-[#241e38] mb-5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All practice exercises
          </button>

          <div className="clay-card p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="clay-pill px-3 py-0.5 bg-[#ede9fe] text-[#5b21b6] text-[11px] font-mono font-semibold">
                {ex.moduleTitle}
              </span>
              <button
                type="button"
                onClick={() => {
                  setMathRound(generateMathRound(ex.kind));
                  setMathInput("");
                  setMathChecked(null);
                }}
                className="clay-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#241e38] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                New numbers
              </button>
            </div>

            <h1 className="text-2xl font-bold text-[#241e38] font-heading">{ex.title}</h1>
            <p className="text-sm text-[#4a4263] leading-relaxed">{mathRound.prompt}</p>

            <form onSubmit={checkMath} className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={mathInput}
                onChange={(e) => setMathInput(e.target.value)}
                placeholder={`Enter estimate (${mathRound.unit})`}
                className="flex-1 min-w-[200px] rounded-2xl border border-[#d8d0ec] bg-white px-4 py-2.5 text-sm font-mono text-[#241e38] outline-none focus:border-[#7c3aed]"
              />
              <button type="submit" className="clay-btn-mint px-5 py-2.5 text-xs font-bold cursor-pointer">
                Check (±15% accepted)
              </button>
            </form>

            {mathChecked !== null && (
              <div
                className={`clay-panel !rounded-2xl p-4 text-xs leading-relaxed ${
                  mathChecked ? "!bg-[#d8f3dc] text-[#134e32]" : "!bg-[#fef3c7] text-[#78350f]"
                }`}
              >
                <div className="font-bold mb-1">
                  {mathChecked
                    ? `Spot on! Answer: ${mathRound.answer.toLocaleString()} ${mathRound.unit}`
                    : `Close! Exact estimate: ${mathRound.answer.toLocaleString()} ${mathRound.unit}`}
                </div>
                <div className="font-mono">{mathRound.formula}</div>
              </div>
            )}
          </div>
        </div>
      );
    }
  }

  // 4. QUICK CHECK PLAYER
  if (active?.kind === "quick") {
    const qc = QUICK_CHECK_EXERCISES.find((q) => q.id === active.id);
    if (qc) {
      const answeredCount = qc.questions.filter(
        (q) => quickAnswers[`${qc.id}-${q.id}`] !== undefined
      ).length;
      const correctCount = qc.questions.filter(
        (q) => quickAnswers[`${qc.id}-${q.id}`] === q.correctIndex
      ).length;

      return (
        <div className="w-full px-4 sm:px-6 lg:px-8 py-6 max-w-4xl mx-auto">
          <button
            type="button"
            onClick={() => setActive(null)}
            className="clay-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-[#241e38] mb-5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All practice exercises
          </button>

          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="clay-pill px-3 py-0.5 bg-[#ede9fe] text-[#5b21b6] text-[11px] font-mono font-semibold">
                {qc.moduleTitle}
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#241e38] font-heading mt-2">
                {qc.title}
              </h1>
              <p className="text-sm text-[#595075] mt-1">{qc.summary}</p>
            </div>
            <div className="clay-btn-violet px-4 py-2 text-xs font-mono font-bold">
              {correctCount} / {qc.questions.length} correct ({answeredCount} answered)
            </div>
          </div>

          <div className="space-y-4">
            {qc.questions.map((q, qi) => {
              const key = `${qc.id}-${q.id}`;
              const chosen = quickAnswers[key];
              const isCorrect = chosen === q.correctIndex;

              return (
                <div key={q.id} className="clay-card p-5 space-y-3">
                  <div className="text-sm font-bold text-[#241e38]">
                    <span className="font-mono text-[#5b21b6] mr-2">Q{qi + 1}.</span>
                    {q.prompt}
                  </div>
                  <div className="space-y-2">
                    {q.options.map((opt, oi) => {
                      const picked = chosen === oi;
                      const right = oi === q.correctIndex;
                      let cls = "clay-panel !rounded-xl hover:bg-white/90";
                      if (picked && right) cls = "!rounded-xl bg-[#d8f3dc] border border-[#a7f3d0]";
                      else if (picked && !right) cls = "!rounded-xl bg-[#ffe4e6] border border-[#fecdd3]";

                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            const nextAnswers = { ...quickAnswers, [key]: oi };
                            setQuickAnswers(nextAnswers);
                            const allRight = qc.questions.every(
                              (qq) => nextAnswers[`${qc.id}-${qq.id}`] === qq.correctIndex
                            );
                            if (allRight) markSolved(qc.id);
                          }}
                          className={`w-full text-left px-3.5 py-2.5 text-xs font-medium text-[#241e38] transition-all cursor-pointer flex items-center justify-between gap-2 ${cls}`}
                        >
                          <span>{opt}</span>
                          {picked &&
                            (right ? (
                              <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                            ) : (
                              <XCircle className="w-4 h-4 text-[#e11d48] shrink-0" />
                            ))}
                        </button>
                      );
                    })}
                  </div>
                  {chosen !== undefined && (
                    <div
                      className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        isCorrect
                          ? "bg-[#ecfdf5] text-[#065f46]"
                          : "bg-[#fef3c7] text-[#78350f]"
                      }`}
                    >
                      <span className="font-bold">Why: </span>
                      {q.reason}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      );
    }
  }

  // PRACTICE OVERVIEW GRID (All 4 Modes)
  const filteredIncidents =
    difficultyFilter === "All"
      ? PRACTICE_QUESTIONS
      : PRACTICE_QUESTIONS.filter((q) => q.difficulty === difficultyFilter);

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-8 space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#1e1b18] font-heading">
            Put it to work
          </h1>
          <p className="text-sm sm:text-base text-zinc-700 mt-1.5 max-w-2xl">
            Short exercises on what the lessons taught: fix burning pipelines, spot weak points on the diagram, do napkin math, and run quick module checks.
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
            <span>{solvedIds.length}</span> of {totalExercises} done
          </div>
        </div>
      </div>

      {/* SECTION 1: FIX THE INCIDENT */}
      <section>
        <div className="mb-4">
          <div className="flex items-center gap-2 text-lg font-bold text-[#241e38] font-heading">
            <Wrench className="w-4 h-4 text-[#5b21b6]" />
            Fix the incident
          </div>
          <p className="text-xs sm:text-sm text-[#595075] mt-0.5">
            Something is on fire. Pick a fix and watch what it does to the system.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredIncidents.map((q) => {
            const solved = solvedIds.includes(q.id);
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setShowHint(false);
                  setActive({ kind: "incident", id: q.id });
                }}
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
      </section>

      {/* SECTION 2: SPOT THE WEAK POINT */}
      <section>
        <div className="mb-4">
          <div className="flex items-center gap-2 text-lg font-bold text-[#241e38] font-heading">
            <Crosshair className="w-4 h-4 text-[#5b21b6]" />
            Spot the weak point
          </div>
          <p className="text-xs sm:text-sm text-[#595075] mt-0.5">
            The diagram is the question: click the component that gives way.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {SPOT_EXERCISES.map((ex) => {
            const solved = solvedIds.includes(ex.id);
            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => setActive({ kind: "spot", id: ex.id })}
                className={`text-left p-5 transition-all cursor-pointer flex flex-col justify-between hover:-translate-y-1 ${
                  solved
                    ? "clay-card !bg-gradient-to-br !from-[#eefbf3] !to-[#d8f3dc]"
                    : "clay-card"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h2 className="text-base font-bold text-[#241e38] font-heading">
                      {ex.title}
                    </h2>
                    {solved && (
                      <span className="w-6 h-6 rounded-lg bg-[#10b981] text-white flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#595075] leading-relaxed">{ex.scenario}</p>
                </div>
                <div className="mt-4 pt-3 border-t border-[#4a4263]/10 flex items-center justify-between gap-2">
                  <span className="clay-pill px-2.5 py-0.5 bg-[#ede9fe] text-[#5b21b6] text-[10px] font-mono font-semibold">
                    {ex.moduleTitle} · {ex.durationMin} min
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#5b21b6]" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* SECTION 3: DO THE MATH */}
      <section>
        <div className="mb-4">
          <div className="flex items-center gap-2 text-lg font-bold text-[#241e38] font-heading">
            <Calculator className="w-4 h-4 text-[#5b21b6]" />
            Do the math
          </div>
          <p className="text-xs sm:text-sm text-[#595075] mt-0.5">
            Quick sums and estimates, with new numbers every round.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {MATH_EXERCISES.map((ex) => {
            const solved = solvedIds.includes(ex.id);
            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => {
                  setMathRound(generateMathRound(ex.kind));
                  setMathInput("");
                  setMathChecked(null);
                  setActive({ kind: "math", id: ex.id });
                }}
                className={`text-left p-5 transition-all cursor-pointer flex flex-col justify-between hover:-translate-y-1 ${
                  solved
                    ? "clay-card !bg-gradient-to-br !from-[#eefbf3] !to-[#d8f3dc]"
                    : "clay-card"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h2 className="text-base font-bold text-[#241e38] font-heading">
                      {ex.title}
                    </h2>
                    {solved && (
                      <span className="w-6 h-6 rounded-lg bg-[#10b981] text-white flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#595075] leading-relaxed">{ex.summary}</p>
                </div>
                <div className="mt-4 pt-3 border-t border-[#4a4263]/10 flex items-center justify-between gap-2">
                  <span className="clay-pill px-2.5 py-0.5 bg-[#fef3c7] text-[#78350f] text-[10px] font-mono font-semibold">
                    {ex.moduleTitle} · {ex.durationMin} min
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#5b21b6]" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* SECTION 4: QUICK CHECK */}
      <section>
        <div className="mb-4">
          <div className="flex items-center gap-2 text-lg font-bold text-[#241e38] font-heading">
            <HelpCircle className="w-4 h-4 text-[#5b21b6]" />
            Quick check
          </div>
          <p className="text-xs sm:text-sm text-[#595075] mt-0.5">
            Short module quizzes, with the reason behind each answer.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {QUICK_CHECK_EXERCISES.map((qc) => {
            const solved = solvedIds.includes(qc.id);
            return (
              <button
                key={qc.id}
                type="button"
                onClick={() => setActive({ kind: "quick", id: qc.id })}
                className={`text-left p-5 transition-all cursor-pointer flex flex-col justify-between hover:-translate-y-1 ${
                  solved
                    ? "clay-card !bg-gradient-to-br !from-[#eefbf3] !to-[#d8f3dc]"
                    : "clay-card"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h2 className="text-base font-bold text-[#241e38] font-heading">
                      {qc.title}
                    </h2>
                    {solved && (
                      <span className="w-6 h-6 rounded-lg bg-[#10b981] text-white flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#595075] leading-relaxed">{qc.summary}</p>
                </div>
                <div className="mt-4 pt-3 border-t border-[#4a4263]/10 flex items-center justify-between gap-2">
                  <span className="clay-pill px-2.5 py-0.5 bg-[#d8f3dc] text-[#134e32] text-[10px] font-mono font-semibold">
                    {qc.questions.length} questions · {qc.durationMin} min
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#5b21b6]" />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
