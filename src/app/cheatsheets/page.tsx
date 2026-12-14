"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calculator,
  Check,
  Code2,
  Copy,
  Folder,
  GitBranch,
  Lightbulb,
  Link2,
  Play,
  ShieldAlert,
} from "lucide-react";
import { CHEATSHEETS } from "@/data/extras";

const MODULE_ACCENTS = [
  "#d97706",
  "#7c3aed",
  "#0891b2",
  "#059669",
  "#e11d48",
  "#4f46e5",
];

const COURSE_ICONS = {
  "cs-numbers": Calculator,
  "cs-pick": GitBranch,
  "cs-failures": ShieldAlert,
  "cs-interview": BookOpen,
} as const;

export default function CheatsheetsPage() {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyText = (key: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1500);
  };

  const activeSheet = activeId
    ? CHEATSHEETS.find((c) => c.id === activeId) ?? null
    : null;

  // TIER 2: STRUCTURED MODULE / CROSS-COURSE DETAIL VIEW
  if (activeSheet) {
    return (
      <div className="w-full px-4 sm:px-6 lg:px-10 py-6 space-y-6">
        {/* Top Breadcrumb + Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={() => setActiveId(null)}
              className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[#595075] hover:text-[#241e38] mb-2 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              All cheatsheets
            </button>
            <div className="text-[11px] font-mono text-[#6a608a] mb-1">
              Cheatsheet · {activeSheet.badgeLabel ?? activeSheet.category}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#241e38] font-heading flex items-center gap-2.5">
              <Folder className="w-6 h-6 text-[#059669] fill-[#059669]/20" />
              {activeSheet.title}
            </h1>
            <p className="text-sm text-[#595075] mt-1 max-w-2xl">
              {activeSheet.summary}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeSheet.metaText && (
              <span className="clay-pill px-3 py-1 bg-[#fef3c7] text-[#78350f] text-[11px] font-mono font-semibold inline-flex items-center gap-1.5">
                <BookOpen className="w-3 h-3" />
                {activeSheet.metaText}
              </span>
            )}
            <span className="clay-pill px-3 py-1 bg-[#d8f3dc] text-[#134e32] text-[11px] font-mono font-semibold inline-flex items-center gap-1.5">
              <Play className="w-3 h-3" />
              Every card links to its step
            </span>
          </div>
        </div>

        {/* Horizontal Progression Strip (01 -> 02 -> 03 -> 04 -> 05) */}
        {activeSheet.progression && (
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-baseline gap-2">
              <h2 className="text-sm font-bold text-[#241e38] font-heading">
                {activeSheet.progression.title}
              </h2>
              <span className="text-xs text-[#6a608a]">
                {activeSheet.progression.subtitle}
              </span>
            </div>
            <div className="clay-card overflow-hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#e5e0f5]">
              {activeSheet.progression.steps.map((st) => (
                <div key={st.num} className="p-3.5">
                  <div className="text-[10px] font-mono font-bold text-[#6a608a]">
                    {st.num}
                  </div>
                  <div className="text-sm font-bold text-[#241e38] mt-0.5">
                    {st.title}
                  </div>
                  <p className="text-xs text-[#595075] mt-1 leading-snug">
                    {st.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Lesson-by-Lesson Structured 3-Column Card Sections */}
        {activeSheet.sections &&
          activeSheet.sections.map((sec) => (
            <section key={sec.lessonTitle} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#241e38] font-heading flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[#ede9fe] text-[#5b21b6] flex items-center justify-center">
                    <Link2 className="w-3.5 h-3.5" />
                  </span>
                  {sec.lessonTitle}
                </h2>
                {sec.lessonSlug && (
                  <Link
                    href={`/lesson/${sec.lessonSlug}`}
                    className="text-xs font-mono font-semibold text-[#5b21b6] hover:underline inline-flex items-center gap-1"
                  >
                    Lesson: {sec.lessonTitle}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
                {sec.cards.map((card) => (
                  <div
                    key={card.title}
                    className="clay-card p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-3">
                      <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6a608a]">
                        {card.title}
                      </div>

                      {card.table && (
                        <div className="overflow-x-auto rounded-xl border border-[#e5e0f5]">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-[#f5f3ff] border-b border-[#e5e0f5]">
                                {card.table.headers.map((h, hi) => (
                                  <th
                                    key={hi}
                                    className="px-2.5 py-1.5 font-mono text-[10px] font-bold text-[#5b21b6]"
                                  >
                                    {h}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#ebe6f7]">
                              {card.table.rows.map((r, ri) => (
                                <tr key={ri}>
                                  {r.map((cell, ci) => (
                                    <td
                                      key={ci}
                                      className={`px-2.5 py-2 ${
                                        ci === 0
                                          ? "font-mono text-[11px] text-[#6a608a]"
                                          : "text-[#241e38]"
                                      }`}
                                    >
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {card.bullets && (
                        <ul className="space-y-2 text-xs text-[#3b3355] leading-relaxed">
                          {card.bullets.map((b) => (
                            <li key={b}>• {b}</li>
                          ))}
                        </ul>
                      )}

                      {card.orderedSteps && (
                        <ol className="space-y-2 text-xs text-[#3b3355] leading-relaxed">
                          {card.orderedSteps.map((os, oi) => (
                            <li key={os} className="flex items-start gap-2">
                              <span className="w-4 h-4 rounded-full border border-[#d8d0ec] bg-white text-[10px] font-mono font-bold flex items-center justify-center shrink-0 mt-0.5">
                                {oi + 1}
                              </span>
                              <span>{os}</span>
                            </li>
                          ))}
                        </ol>
                      )}

                      {card.callout && (
                        <div
                          className={`rounded-xl border p-2.5 text-xs leading-snug flex items-start gap-2 ${
                            card.callout.tone === "warn"
                              ? "bg-[#fff1f2] border-[#fecdd3] text-[#9f1239]"
                              : "bg-[#ecfdf5] border-[#a7f3d0] text-[#065f46]"
                          }`}
                        >
                          {card.callout.tone === "warn" ? (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          ) : (
                            <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          )}
                          <span>{card.callout.text}</span>
                        </div>
                      )}
                    </div>

                    {card.seeSteps && card.seeSteps.length > 0 && (
                      <div className="pt-2 border-t border-[#4a4263]/10 flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-[#6a608a]">
                        <span>See it</span>
                        {card.seeSteps.map((st) => (
                          <Link
                            key={st.href}
                            href={st.href}
                            className="inline-flex items-center gap-1 rounded-full border border-[#d8d0ec] bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#241e38] hover:border-[#7c3aed] hover:text-[#5b21b6]"
                          >
                            <Play className="w-2.5 h-2.5" />
                            {st.label}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}

        {/* Quick Reference Summary Table + Formulas + Copyable Snippets */}
        <section className="clay-card p-5 space-y-4">
          <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6a608a]">
            REFERENCE MATRIX &amp; SNIPPETS
          </div>
          <div className="overflow-x-auto rounded-xl border border-[#e5e0f5]">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#f8f6fd] border-b border-[#e5e0f5]">
                  {activeSheet.columns.map((col) => (
                    <th
                      key={col}
                      className="px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider text-[#6a608a] font-semibold"
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ebe6f7]">
                {activeSheet.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#faf8ff]">
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className={`px-4 py-2.5 ${
                          cIdx === 0
                            ? "font-semibold text-[#241e38] whitespace-nowrap"
                            : "text-[#4a4263]"
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {activeSheet.formulas && activeSheet.formulas.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {activeSheet.formulas.map((f) => (
                <div
                  key={f.label}
                  className="rounded-xl bg-[#f5f3ff] border border-[#ddd6fe] px-4 py-2.5 flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="text-[11px] font-mono font-bold text-[#5b21b6]">
                      {f.label}
                    </div>
                    <div className="text-xs font-mono text-[#241e38] mt-0.5">
                      {f.value}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(`${activeSheet.id}-${f.label}`, f.value)}
                    className="shrink-0 p-1.5 rounded-lg text-[#5b21b6] hover:bg-[#ede9fe] cursor-pointer"
                    title="Copy formula"
                  >
                    {copiedKey === `${activeSheet.id}-${f.label}` ? (
                      <Check className="w-3.5 h-3.5 text-[#059669]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeSheet.snippets && activeSheet.snippets.length > 0 && (
            <div className="space-y-3">
              {activeSheet.snippets.map((snip) => (
                <div key={snip.label}>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-[#241e38]">
                      <Code2 className="w-3.5 h-3.5 text-[#5b21b6]" />
                      {snip.label}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(`${activeSheet.id}-${snip.label}`, snip.code)
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-mono text-[#5b21b6] hover:underline cursor-pointer"
                    >
                      {copiedKey === `${activeSheet.id}-${snip.label}` ? (
                        <>
                          <Check className="w-3 h-3 text-[#059669]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="overflow-x-auto rounded-2xl bg-[#1e1b2e] p-4 text-xs leading-relaxed font-mono text-[#e2e8f0]">
                    <code>{snip.code}</code>
                  </pre>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // TIER 1: "THE COURSE ON A PAGE" GRID
  const moduleSheets = CHEATSHEETS.filter((c) => c.group === "module");
  const courseSheets = CHEATSHEETS.filter((c) => c.group === "course");

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-6 sm:py-8 space-y-8">
      <div>
        <div className="text-xs font-mono uppercase tracking-wider text-[#5b21b6] font-semibold mb-1">
          Cheatsheets
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#241e38] font-heading">
          The course on a page
        </h1>
        <p className="text-sm text-[#595075] mt-1.5 max-w-2xl">
          The ideas, the trade-offs and the numbers of each module on one page, for when you know it but need it in front of you. Every card links back to the step that shows it in motion.
        </p>
      </div>

      {/* BY MODULE */}
      <section>
        <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6a608a] mb-3">
          BY MODULE
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {moduleSheets.map((sheet, idx) => (
            <button
              key={sheet.id}
              type="button"
              onClick={() => setActiveId(sheet.id)}
              className="clay-card p-4 text-left flex flex-col justify-between transition-all hover:-translate-y-0.5 cursor-pointer min-h-[148px]"
            >
              <div>
                <div className="flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-wider text-[#6a608a] mb-2">
                  <Folder
                    className="w-4 h-4 shrink-0"
                    style={{
                      color: MODULE_ACCENTS[idx % MODULE_ACCENTS.length],
                      fill: `${MODULE_ACCENTS[idx % MODULE_ACCENTS.length]}26`,
                    }}
                  />
                  {sheet.badgeLabel}
                </div>
                <h2 className="text-base font-bold text-[#241e38] font-heading">
                  {sheet.title}
                </h2>
                <p className="text-xs text-[#595075] mt-1 leading-relaxed line-clamp-2">
                  {sheet.summary}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between text-[11px] font-mono text-[#6a608a]">
                <span>{sheet.metaText}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#5b21b6]" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* ACROSS THE COURSE */}
      <section>
        <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6a608a] mb-3">
          ACROSS THE COURSE
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {courseSheets.map((sheet) => {
            const Icon =
              COURSE_ICONS[sheet.id as keyof typeof COURSE_ICONS] ?? BookOpen;
            return (
              <button
                key={sheet.id}
                type="button"
                onClick={() => setActiveId(sheet.id)}
                className="clay-card p-4 text-left flex flex-col justify-between transition-all hover:-translate-y-0.5 cursor-pointer min-h-[148px]"
              >
                <div>
                  <div className="flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-wider text-[#6a608a] mb-2">
                    <span className="w-5 h-5 rounded-md border border-[#d8d0ec] bg-white flex items-center justify-center">
                      <Icon className="w-3 h-3 text-[#241e38]" />
                    </span>
                    {sheet.badgeLabel}
                  </div>
                  <h2 className="text-base font-bold text-[#241e38] font-heading">
                    {sheet.title}
                  </h2>
                  <p className="text-xs text-[#595075] mt-1 leading-relaxed line-clamp-2">
                    {sheet.summary}
                  </p>
                </div>
                <div className="mt-4 flex justify-end">
                  <ArrowRight className="w-3.5 h-3.5 text-[#5b21b6]" />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
