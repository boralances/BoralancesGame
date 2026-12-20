import { notFound } from 'next/navigation';
import { getWritingChapter } from '@/data/writingCurriculum';
import { WritingChapterArena } from '@/components/writing/WritingChapterArena';

export default async function WritingChapterPage({
  params,
}: {
  params: Promise<{ chapterId: string }>;
}) {
  const { chapterId } = await params;
  const exists = Boolean(getWritingChapter(chapterId));

  if (!exists) {
    notFound();
  }

  return <WritingChapterArena chapterId={chapterId} />;
}
