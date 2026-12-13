import type { Lesson, Module } from "@/types/curriculum";
import { module01Storage } from "./modules/module01-storage";
import { module02Compute } from "./modules/module02-compute";
import { module03Ingestion } from "./modules/module03-ingestion";
import { module04Warehousing } from "./modules/module04-warehousing";
import { module05Orchestration } from "./modules/module05-orchestration";
import { module06Pipelines } from "./modules/module06-pipelines";

export const CURRICULUM_MODULES: Module[] = [
  module01Storage,
  module02Compute,
  module03Ingestion,
  module04Warehousing,
  module05Orchestration,
  module06Pipelines,
];

export const ALL_LESSONS: Lesson[] = CURRICULUM_MODULES.flatMap((m) => m.lessons);

export const TOTAL_LESSONS = ALL_LESSONS.length;

export function getLessonBySlug(slug: string): {
  lesson: Lesson;
  module: Module;
  prevLesson?: Lesson;
  nextLesson?: Lesson;
} | null {
  const idx = ALL_LESSONS.findIndex((l) => l.slug === slug);
  if (idx === -1) return null;

  const lesson = ALL_LESSONS[idx];
  const mod = CURRICULUM_MODULES.find((m) => m.id === lesson.moduleId);
  if (!mod) return null;

  return {
    lesson,
    module: mod,
    prevLesson: idx > 0 ? ALL_LESSONS[idx - 1] : undefined,
    nextLesson: idx < ALL_LESSONS.length - 1 ? ALL_LESSONS[idx + 1] : undefined,
  };
}

