"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  Menu,
  RotateCcw,
  X,
} from "lucide-react";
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
    <div className="flex flex-col justify-between h-full space-y-4">
      <div>
        {/* Course Header */}
        <div className="flex items-center justify-between px-1.5 pb-3 border-b border-[#e5e0f5]">
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#241e38]">
            <Folder className="w-4 h-4 text-[#241e38] fill-[#241e38]" />
            Course
          </div>
          <span className="text-[11px] font-mono text-[#6a608a]">
            {TOTAL_LESSONS} lessons
          </span>
        </div>

        {/* Folder Tree */}
        <div className="mt-2.5 space-y-1">
          {CURRICULUM_MODULES.map((mod) => {
            const isOpen = openModules[mod.id] ?? false;
            const doneCount = hydrated
              ? mod.lessons.filter((l) => isCompleted(l.slug)).length
              : 0;

            return (
              <div key={mod.id}>
                <button
                  type="button"
                  onClick={() => toggleModule(mod.id)}
                  className="w-full px-1.5 py-2 flex items-center justify-between gap-2 text-left rounded-lg hover:bg-white/70 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 text-[#6a608a] shrink-0" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-[#6a608a] shrink-0" />
                    )}
                    <Folder
                      className="w-4 h-4 shrink-0"
                      style={{
                        color: mod.accentColor,
                        fill: `${mod.accentColor}30`,
                      }}
                    />
                    <span className="text-xs font-mono font-semibold text-[#241e38] truncate">
                      {mod.number}. {mod.title}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-[#6a608a] shrink-0">
                    {doneCount}/{mod.lessons.length}
                  </span>
                </button>

                {isOpen && (
                  <div className="ml-4 pl-3 border-l border-[#d8d0ec] my-1 space-y-1">
                    {mod.lessons.map((lesson) => {
                      const active = lesson.slug === activeSlug;
                      const done = hydrated && isCompleted(lesson.slug);

                      return (
                        <Link
                          key={lesson.slug}
                          href={`/lesson/${lesson.slug}`}
                          onClick={() => setMobileOpen(false)}
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-mono transition-all ${
                            active
                              ? "bg-[#c2ebd0] border border-[#1e1b2e] text-[#134e32] font-bold shadow-[0_2px_0_#1e1b2e]"
                              : "text-[#4a4263] hover:bg-white/70"
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <FileText className="w-3.5 h-3.5 shrink-0 opacity-70" />
                            <span className="truncate">{lesson.title}</span>
                          </span>
                          {done && (
                            <Check className="w-3 h-3 shrink-0 text-[#059669] stroke-[3]" />
                          )}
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

      {/* Compact Bottom Progress Footer */}
      <div className="pt-3 border-t border-[#e5e0f5] px-1.5 space-y-2">
        <div className="flex items-center justify-between text-[11px] font-mono">
          <span className="font-bold text-[#6a608a] tracking-wider">PROGRESS</span>
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#241e38]">
              {hydrated ? completed.length : 0} / {TOTAL_LESSONS}
            </span>
            {hydrated && completed.length > 0 && (
              <button
                type="button"
                onClick={resetProgress}
                className="inline-flex items-center gap-1 text-[10px] text-[#6a608a] hover:text-[#241e38] cursor-pointer"
                title="Reset completed lessons"
              >
                <RotateCcw className="w-2.5 h-2.5" />
              </button>
            )}
          </div>
        </div>
        <div className="h-1.5 w-full rounded-full bg-[#e5e0f5] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#059669] transition-all duration-300"
            style={{ width: `${hydrated ? percentage : 0}%` }}
          />
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div className="xl:hidden w-full mb-3">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="clay-btn w-full flex items-center justify-between px-4 py-2.5 text-xs font-bold text-[#241e38] cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <Menu className="w-4 h-4 text-[#5b21b6]" />
            Course Curriculum ({hydrated ? completed.length : 0}/{TOTAL_LESSONS})
          </span>
          <ChevronRight className="w-4 h-4 text-[#6a608a]" />
        </button>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 xl:hidden flex">
          <div
            className="fixed inset-0 bg-zinc-950/35 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-80 max-w-[85vw] h-full bg-[#f7f4fd] p-4 overflow-y-auto shadow-2xl border-r border-[#e5e0f5]">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#241e38]">
                Curriculum
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="clay-btn p-1.5 cursor-pointer"
              >
                <X className="w-4 h-4 text-[#241e38]" />
              </button>
            </div>
            {sidebarContent}
          </aside>
        </div>
      )}

      <aside className="hidden xl:block w-68 shrink-0 h-full pr-1">
        {sidebarContent}
      </aside>
    </>
  );
}
