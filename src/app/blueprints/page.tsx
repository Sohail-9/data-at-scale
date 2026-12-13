import Link from "next/link";
import { ArrowRight, Layers, Play, Scale } from "lucide-react";
import { BLUEPRINTS } from "@/data/extras";

export default function BlueprintsPage() {
  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-6 sm:py-8">
      <div className="mb-8">
        <div className="text-xs font-mono uppercase tracking-wider text-violet-600 font-semibold mb-1">
          Reference Architectures
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 font-heading">
          Production Pipeline Blueprints
        </h1>
        <p className="text-sm text-zinc-600 mt-1 max-w-2xl">
          End-to-end data architectures with concrete throughput targets, stack choices, and key engineering trade-offs.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {BLUEPRINTS.map((bp) => (
          <section
            key={bp.id}
            id={bp.id}
            className="clay-card p-6 flex flex-col justify-between"
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold px-2.5 py-1 rounded-md bg-violet-50 text-violet-700 border border-violet-200">
                  <Layers className="w-3.5 h-3.5" />
                  {bp.scale}
                </span>
                <span className="text-xs font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
                  {bp.latencyTarget}
                </span>
              </div>

              <h2 className="text-xl font-bold text-zinc-950 font-heading">
                {bp.title}
              </h2>
              <p className="text-sm text-zinc-600 mt-1">{bp.subtitle}</p>

              {/* Stack */}
              <div className="mt-4 flex flex-wrap gap-1.5">
                {bp.stack.map((tech) => (
                  <span
                    key={tech}
                    className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-zinc-100 text-zinc-700 border border-zinc-200/60"
                  >
                    {tech}
                  </span>
                ))}
              </div>

              {/* Flow */}
              <div className="mt-5 rounded-xl bg-zinc-50 border border-zinc-200/70 p-4">
                <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-zinc-500 mb-2.5">
                  Data Flow
                </div>
                <ol className="space-y-2">
                  {bp.flow.map((step, i) => (
                    <li key={step} className="flex items-start gap-2.5 text-xs text-zinc-800">
                      <span className="w-5 h-5 rounded-md bg-white border border-zinc-200 font-mono text-[11px] flex items-center justify-center shrink-0 font-semibold text-zinc-600">
                        {i + 1}
                      </span>
                      <span className="pt-0.5">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Tradeoffs */}
              <div className="mt-4 space-y-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-wider text-zinc-500">
                  <Scale className="w-3.5 h-3.5 text-violet-600" />
                  Key Trade-offs
                </div>
                {bp.tradeoffs.map((t) => (
                  <div
                    key={t.decision}
                    className="rounded-xl border border-zinc-200/70 p-3 text-xs"
                  >
                    <div className="font-semibold text-zinc-900">{t.decision}</div>
                    <div className="text-zinc-600 mt-0.5">{t.why}</div>
                  </div>
                ))}
              </div>

              {(bp.costEstimate || bp.failureMode) && (
                <div className="mt-4 grid grid-cols-1 gap-2.5">
                  {bp.costEstimate && (
                    <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 px-3.5 py-2.5 text-xs">
                      <span className="font-mono font-bold text-emerald-800 uppercase text-[10px] tracking-wider">
                        Est. Cost:{" "}
                      </span>
                      <span className="text-emerald-950 font-medium">{bp.costEstimate}</span>
                    </div>
                  )}
                  {bp.failureMode && (
                    <div className="rounded-xl bg-rose-50/70 border border-rose-200/80 px-3.5 py-2.5 text-xs">
                      <span className="font-mono font-bold text-rose-800 uppercase text-[10px] tracking-wider">
                        Failure Runbook:{" "}
                      </span>
                      <span className="text-rose-950">{bp.failureMode}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-[#4a4263]/10 flex justify-end">
              <Link
                href={`/lesson/${bp.relatedLessonSlug}`}
                className="clay-btn-mint inline-flex items-center gap-2 px-4 py-2 text-xs font-bold"
              >
                <Play className="w-3.5 h-3.5" />
                Open Interactive Walkthrough
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

