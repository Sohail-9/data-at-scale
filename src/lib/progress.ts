"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "datascale_completed_lessons_v1";

export function useProgress(totalLessons = 26) {
  const [completed, setCompleted] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setCompleted(parsed.filter((item): item is string => typeof item === "string"));
        }
      }
    } catch {
      // Ignore storage read errors
    } finally {
      setHydrated(true);
    }
  }, []);

  const persist = useCallback((next: string[]) => {
    setCompleted(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage write errors
    }
  }, []);

  const toggleLesson = useCallback(
    (slug: string) => {
      const exists = completed.includes(slug);
      const next = exists ? completed.filter((s) => s !== slug) : [...completed, slug];
      persist(next);
    },
    [completed, persist]
  );

  const markCompleted = useCallback(
    (slug: string) => {
      if (!completed.includes(slug)) {
        persist([...completed, slug]);
      }
    },
    [completed, persist]
  );

  const resetProgress = useCallback(() => {
    persist([]);
  }, [persist]);

  const isCompleted = useCallback(
    (slug: string) => completed.includes(slug),
    [completed]
  );

  const percentage = totalLessons > 0 ? Math.round((completed.length / totalLessons) * 100) : 0;

  return {
    completed,
    hydrated,
    totalLessons,
    percentage,
    isCompleted,
    toggleLesson,
    markCompleted,
    resetProgress,
  };
}

