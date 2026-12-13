import { notFound } from "next/navigation";
import { ALL_LESSONS, getLessonBySlug } from "@/data/curriculum";
import LessonPlayer from "@/components/visualizer/LessonPlayer";

export function generateStaticParams() {
  return ALL_LESSONS.map((lesson) => ({ slug: lesson.slug }));
}

export default async function LessonPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = getLessonBySlug(slug);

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
