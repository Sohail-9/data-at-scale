"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, ChevronRight, Menu, RotateCcw, X } from "lucide-react";
import { CURRICULUM_MODULES, TOTAL_LESSONS } from "@/data/curriculum";
import { useProgress } from "@/lib/progress";

interface CourseSidebarProps {
  activeSlug: string;
}

export default function CourseSidebar({ activeSlug }: CourseSidebarProps) {
  const { completed, hydrated, percentage, isCompleted, resetProgress } =
    useProgress(TOTAL_LESSONS);
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeLessonModuleId =
    CURRICULUM_MODULES.find((m) => m.lessons.some((l) => l.slug === activeSlug))?.id ??
    CURRICULUM_MODULES[0].id;

  const [openModules, setOpenModules] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const m of CURRICULUM_MODULES) {
      init[m.id] = m.id === activeLessonModuleId || m.number === "01";
    }
    return init;
  });

  const toggleModule = (id: string) => {
    setOpenModules((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const sidebarContent = (
    <div className="space-y-4">
      {/* Clay Progress Card */}
      <div className="clay-btn-violet p-4 rounded-2xl">
        <div className="flex items-center justify-between text-[11px] font-mono tracking-wider text-violet-100">
          <span>PROGRESS</span>
          <span className="font-bold text-white">
            {hydrated ? `${percentage}%` : "0%"}
          </span>
        </div>
        <div className="mt-1 flex items-baseline justify-between gap-2">
          <div className="text-xl font-mono font-bold text-white">
            {hydrated ? completed.length : 0}{" "}
            <span className="text-xs font-normal text-violet-200">/ {TOTAL_LESSONS}</span>
          </div>
          {hydrated && completed.length > 0 && (
            <button
              type="button"
              onClick={resetProgress}
              className="inline-flex items-center gap-1 text-[10px] font-mono text-violet-200 hover:text-white cursor-pointer"
              title="Reset completed lessons"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>
        <div className="mt-2.5 h-2.5 w-full rounded-full bg-white/20 overflow-hidden p-0.5">
          <div
            className="h-full rounded-full bg-[#b7f0cd] transition-all duration-300"
            style={{ width: `${hydrated ? percentage : 0}%` }}
          />
        </div>
      </div>

      {/* Collapsible Module Tree */}
      <div className="space-y-2.5">
        {CURRICULUM_MODULES.map((mod) => {
          const isOpen = openModules[mod.id] ?? false;
          const doneCount = hydrated
            ? mod.lessons.filter((l) => isCompleted(l.slug)).length
            : 0;

          return (
            <div
              key={mod.id}
              className="clay-card !rounded-2xl overflow-hidden"
            >
              <button
                type="button"
                onClick={() => toggleModule(mod.id)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-white/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 shadow-xs"
                    style={{ backgroundColor: mod.accentColor }}
                  />
                  <span className="text-xs font-bold text-[#241e38] truncate">
                    {mod.number}. {mod.title}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] font-mono text-[#6a608a]">
                    {doneCount}/{mod.lessons.length}
                  </span>
                  {isOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-[#6a608a]" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-[#6a608a]" />
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="px-2 pb-2 space-y-1">
                  {mod.lessons.map((lesson) => {
                    const active = lesson.slug === activeSlug;
                    const done = hydrated && isCompleted(lesson.slug);

                    return (
                      <Link
                        key={lesson.slug}
                        href={`/lesson/${lesson.slug}`}
                        onClick={() => setMobileOpen(false)}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs transition-all ${
                          active
                            ? "clay-btn-mint font-bold"
                            : "text-[#4a4263] hover:bg-white/70"
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 ${
                            done
                              ? "bg-[#10b981] text-white shadow-xs"
                              : "bg-[#ebe6f7] text-transparent"
                          }`}
                        >
                          {done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </span>
                        <span className="truncate">{lesson.title}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Sidebar Toggle */}
      <div className="xl:hidden mb-3">
        <button
          type="button"
          onClick={() => setMobileOpen((o) => !o)}
          className="clay-btn inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-[#241e38] cursor-pointer"
        >
          {mobileOpen ? <X className="w-3.5 h-3.5" /> : <Menu className="w-3.5 h-3.5" />}
          Course Modules ({hydrated ? completed.length : 0}/{TOTAL_LESSONS})
        </button>
        {mobileOpen && (
          <div className="mt-3 p-3.5 clay-panel">
            {sidebarContent}
          </div>
        )}
      </div>

      {/* Desktop Left Rail */}
      <aside className="hidden xl:block w-[280px] shrink-0 clay-panel p-3.5 self-start sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto">
        {sidebarContent}
      </aside>
    </>
  );
}

