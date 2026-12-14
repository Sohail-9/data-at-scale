"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Database, Moon, Search, Sun } from "lucide-react";
import { TOTAL_LESSONS } from "@/data/curriculum";
import { useProgress } from "@/lib/progress";
import SearchModal from "./SearchModal";

const NAV_ITEMS = [
  { label: "Learn", href: "/" },
  { label: "Practice", href: "/practice" },
  { label: "Blueprints", href: "/blueprints" },
  { label: "Cheatsheets", href: "/cheatsheets" },
];

export default function PlatformNavbar() {
  const pathname = usePathname();
  const [searchOpen, setSearchOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const { completed, hydrated } = useProgress(TOTAL_LESSONS);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("datascale_theme");
      if (saved === "dark") {
        document.documentElement.dataset.theme = "dark";
        const id = window.setTimeout(() => setIsDark(true), 0);
        return () => window.clearTimeout(id);
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = () => {
    setIsDark((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.dataset.theme = "dark";
        window.localStorage.setItem("datascale_theme", "dark");
      } else {
        delete document.documentElement.dataset.theme;
        window.localStorage.setItem("datascale_theme", "light");
      }
      return next;
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const isActive = (href: string) => {
    if (href === "/") {
      return pathname === "/" || pathname.startsWith("/lesson/");
    }
    return pathname.startsWith(href);
  };

  return (
    <>
      <header className="sticky top-0 z-40 px-4 sm:px-6 lg:px-8 pt-3 pb-1">
        <div className="clay-card w-full px-4 sm:px-5 h-14 flex items-center justify-between gap-4">
          {/* Brand */}
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <div className="clay-btn-mint w-9 h-9 rounded-2xl flex items-center justify-center">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-[#241e38] font-heading leading-none">
                DataScale
              </div>
              <div className="text-[10px] font-mono text-[#6a608a] mt-0.5 leading-none">
                Visual Data Engineering
              </div>
            </div>
          </Link>

          {/* 4 Primary Sections */}
          <nav className="hidden md:flex items-center gap-2">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-4 py-1.5 text-xs font-bold transition-all ${
                    active
                      ? "clay-btn-mint"
                      : "rounded-2xl text-[#595075] hover:text-[#241e38] hover:bg-white/60"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Search + Progress */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="clay-btn inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold text-[#241e38] cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-[#6a608a]" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono bg-[#f2effa] rounded-md text-[#595075]">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="clay-btn p-2 text-[#241e38] cursor-pointer"
              title={isDark ? "Switch to light mode" : "Switch to dark mode"}
              aria-label="Toggle color theme"
            >
              {isDark ? (
                <Sun className="w-3.5 h-3.5 text-amber-500" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-[#5b21b6]" />
              )}
            </button>

            <div
              className="clay-btn-violet px-3.5 py-1.5 text-xs font-mono font-bold"
              title="Completed lessons stored locally in your browser"
            >
              <span>{hydrated ? completed.length : 0}</span>
              <span className="opacity-75"> / {TOTAL_LESSONS}</span>
            </div>
          </div>
        </div>

        {/* Mobile Nav */}
        <div className="md:hidden mt-2 clay-panel px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap ${
                  active
                    ? "clay-btn-mint"
                    : "text-[#595075] hover:bg-white/50"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </header>

      <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}

