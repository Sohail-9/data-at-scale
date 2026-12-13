"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpen, FileSpreadsheet, Layers, Search, X } from "lucide-react";
import { ALL_LESSONS, CURRICULUM_MODULES } from "@/data/curriculum";
import { BLUEPRINTS, CHEATSHEETS } from "@/data/extras";

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
}

interface SearchItem {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  group: "Lesson" | "Blueprint" | "Cheatsheet";
}

export default function SearchModal({ open, onClose }: SearchModalProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const router = useRouter();

  const items = useMemo<SearchItem[]>(() => {
    const moduleMap = new Map(CURRICULUM_MODULES.map((m) => [m.id, m]));
    const lessonItems: SearchItem[] = ALL_LESSONS.map((l) => {
      const m = moduleMap.get(l.moduleId);
      return {
        id: `lesson-${l.slug}`,
        title: `${String(l.number).padStart(2, "0")}. ${l.title}`,
        subtitle: m ? `${m.number}. ${m.title} · ${l.difficulty}` : l.difficulty,
        href: `/lesson/${l.slug}`,
        group: "Lesson",
      };
    });

    const bpItems: SearchItem[] = BLUEPRINTS.map((b) => ({
      id: `bp-${b.id}`,
      title: b.title,
      subtitle: b.scale,
      href: `/blueprints#${b.id}`,
      group: "Blueprint",
    }));

    const csItems: SearchItem[] = CHEATSHEETS.map((c) => ({
      id: `cs-${c.id}`,
      title: c.title,
      subtitle: `${c.category} · ${c.summary}`,
      href: `/cheatsheets#${c.id}`,
      group: "Cheatsheet",
    }));

    return [...lessonItems, ...bpItems, ...csItems];
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 10);
    return items
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [items, query]);

  const handleQueryChange = (val: string) => {
    setQuery(val);
    setSelectedIndex(0);
  };

  const handleClose = () => {
    setQuery("");
    setSelectedIndex(0);
    onClose();
  };

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((i) =>
          filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === "Enter" && filtered[selectedIndex]) {
        e.preventDefault();
        router.push(filtered[selectedIndex].href);
        handleClose();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/35 backdrop-blur-xs flex items-start justify-center pt-[12vh] px-4"
      onClick={handleClose}
    >
      <div
        className="clay-card w-full max-w-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-zinc-100">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="Search 26 lessons, blueprints, or cheatsheets..."
            className="w-full text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none bg-transparent"
          />
          <button
            type="button"
            onClick={handleClose}
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-zinc-500">
              No matching lessons or blueprints found.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon =
                item.group === "Lesson"
                  ? BookOpen
                  : item.group === "Blueprint"
                  ? Layers
                  : FileSpreadsheet;
              const isSelected = idx === selectedIndex;

              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    router.push(item.href);
                    handleClose();
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isSelected ? "bg-violet-50 text-violet-950" : "hover:bg-zinc-50 text-zinc-800"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected
                          ? "bg-violet-600 text-white"
                          : "bg-zinc-100 text-zinc-500"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{item.title}</div>
                      <div className="text-xs text-zinc-500 truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-600">
                      {item.group}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-zinc-400" />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 bg-zinc-50 border-t border-zinc-100 flex items-center justify-between text-[11px] font-mono text-zinc-500">
          <span>↑↓ Navigate · ↵ Open</span>
          <span>ESC Close</span>
        </div>
      </div>
    </div>
  );
}
