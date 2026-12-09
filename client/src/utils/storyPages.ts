import type { LongStory, Section, Sentence } from '../types';

/**
 * The picture-book layout: one picture and about three lines of text per
 * page. Trying it on one story first; add a story here to switch it over.
 */
const PICTURE_BOOK: Record<string, { sectionImages: string[] }> = {
  hsk5_night_train: {
    sectionImages: [
      'illustrations/hsk5_night_train/act1.svg',
      'illustrations/hsk5_night_train/act2.svg',
      'illustrations/hsk5_night_train/act3.svg',
      'illustrations/hsk5_night_train/act4.svg',
    ],
  },
};

export const isPictureBook = (storyId: string): boolean => storyId in PICTURE_BOOK;

/** About three lines of large text on a phone. */
const PAGE_MAX_CHARS = 60;

export interface StoryPage {
  section: Section;
  /** The page is the first of its section. */
  startsSection: boolean;
  sentences: Sentence[];
  image?: string;
  /** Where this page's audio starts and ends, in seconds. */
  start: number;
  end: number;
}

/**
 * Split a story into short pages, breaking only between sentences and never
 * across sections. Sentences are added to a page until the next one would
 * take it past PAGE_MAX_CHARS; a long sentence gets a page to itself.
 */
export function pictureBookPages(story: LongStory): StoryPage[] {
  const images = PICTURE_BOOK[story.id]?.sectionImages ?? [];
  const pages: StoryPage[] = [];

  story.sections.forEach((section, sectionIndex) => {
    const sentences = section.paragraphs.flatMap(p => p.sentences);
    let current: Sentence[] = [];
    let chars = 0;
    const flush = () => {
      if (!current.length) return;
      pages.push({
        section,
        startsSection: !pages.some(p => p.section === section),
        sentences: current,
        image: images[sectionIndex],
        start: current[0].startTime,
        end: current[current.length - 1].endTime,
      });
      current = [];
      chars = 0;
    };
    for (const sentence of sentences) {
      if (current.length && chars + sentence.cn.length > PAGE_MAX_CHARS) flush();
      current.push(sentence);
      chars += sentence.cn.length;
    }
    flush();
  });

  return pages;
}
