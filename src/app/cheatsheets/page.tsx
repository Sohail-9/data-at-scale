"use client";

import React, { useState } from "react";
import { Check, Code2, Copy, FileSpreadsheet } from "lucide-react";
import { CHEATSHEETS } from "@/data/extras";

export default function CheatsheetsPage() {
  const [category, setCategory] = useState("All");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const categories = ["All", "Storage", "Compute", "Streaming", "Orchestration", "Architecture", "Interviews"];

  const copyText = (key: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1500);
  };

  const filtered =
    category === "All"
      ? CHEATSHEETS
      : CHEATSHEETS.filter((c) => c.category === category);

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <div className="text-xs font-mono uppercase tracking-wider text-violet-600 font-semibold mb-1">
            Quick Reference
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 font-heading">
            Data Engineering Cheatsheets
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            High-signal comparisons, engine thresholds, and napkin-math formulas.
          </p>
        </div>

        <div className="clay-panel !rounded-2xl flex items-center gap-1.5 p-1.5 flex-wrap">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                category === cat
                  ? "clay-btn-violet"
                  : "text-[#595075] hover:bg-white/60"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-6">
        {filtered.map((sheet) => (
          <section
            key={sheet.id}
            id={sheet.id}
            className="clay-card p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h2 className="text-lg font-bold text-zinc-950 font-heading flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-violet-600" />
                {sheet.title}
              </h2>
              <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-md bg-zinc-100 text-zinc-700">
                {sheet.category}
              </span>
            </div>
            <p className="text-sm text-zinc-600 mb-4">{sheet.summary}</p>

            <div className="overflow-x-auto rounded-xl border border-zinc-200/80">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-zinc-50 border-b border-zinc-200/80">
                    {sheet.columns.map((col) => (
                      <th
                        key={col}
                        className="px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider text-zinc-500 font-semibold"
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {sheet.rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-zinc-50/70">
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className={`px-4 py-3 ${
                            cIdx === 0
                              ? "font-semibold text-zinc-900 whitespace-nowrap"
                              : "text-zinc-600"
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

            {sheet.formulas && sheet.formulas.length > 0 && (
              <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                {sheet.formulas.map((f) => (
                  <div
                    key={f.label}
                    className="rounded-xl bg-violet-50/60 border border-violet-200/80 px-4 py-2.5 flex items-start justify-between gap-2"
                  >
                    <div>
                      <div className="text-[11px] font-mono font-semibold text-violet-700">
                        {f.label}
                      </div>
                      <div className="text-xs font-mono text-zinc-800 mt-0.5">
                        {f.value}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(`${sheet.id}-${f.label}`, f.value)}
                      className="shrink-0 p-1.5 rounded-lg text-violet-700 hover:bg-violet-100 transition-colors cursor-pointer"
                      title="Copy formula"
                    >
                      {copiedKey === `${sheet.id}-${f.label}` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {sheet.snippets && sheet.snippets.length > 0 && (
              <div className="mt-4 space-y-3">
                {sheet.snippets.map((snip) => (
                  <div key={snip.label}>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-zinc-700">
                        <Code2 className="w-3.5 h-3.5 text-violet-600" />
                        {snip.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(`${sheet.id}-${snip.label}`, snip.code)}
                        className="inline-flex items-center gap-1 text-[11px] font-mono text-violet-700 hover:text-violet-900 cursor-pointer"
                      >
                        {copiedKey === `${sheet.id}-${snip.label}` ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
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
                    <pre className="overflow-x-auto rounded-xl bg-[#1e1b2e] p-3.5 text-xs leading-relaxed font-mono text-[#e2e8f0]">
                      <code>{snip.code}</code>
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

