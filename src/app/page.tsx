import { notFound } from "next/navigation";
import { getLessonBySlug } from "@/data/curriculum";
import LessonPlayer from "@/components/visualizer/LessonPlayer";

export default function HomePage() {
  const data = getLessonBySlug("row-vs-columnar");

  if (!data) {
    notFound();
  }

  return (
    <LessonPlayer
      key={data.lesson.slug}
      lesson={data.lesson}
      module={data.module}
      prevLesson={data.prevLesson}
      nextLesson={data.nextLesson}
    />
  );
}
