import { notFound } from 'next/navigation';
import { getLessonById } from '@/data/lessons';
import { LessonArena } from '@/components/lesson/LessonArena';

export default async function LessonPage({
  params,
}: {
  params: Promise<{ lessonId: string }>;
}) {
  const { lessonId } = await params;
  const exists = Boolean(getLessonById(lessonId));

  if (!exists) {
    notFound();
  }

  // Pass only serializable string lessonId across the RSC -> Client boundary
  return <LessonArena lessonId={lessonId} />;
}
