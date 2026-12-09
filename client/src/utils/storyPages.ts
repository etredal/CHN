import type { LongStory, Section, Sentence } from '../types';
import { buildWordTimeline } from './wordTimeline';
import { isPunctuation } from './punctuation';

/** `count` pictures named `<prefix>1.svg`, `<prefix>2.svg`, … in illustrations/<storyId>/. */
const pictures = (storyId: string, prefix: string, count: number): string[] =>
  Array.from({ length: count }, (_, i) => `illustrations/${storyId}/${prefix}${i + 1}.svg`);

/**
 * The picture-book layout: one picture per section and three lines of text
 * per page. Every story reads this way; a new story needs its pictures here.
 */
const PICTURE_BOOK: Record<string, { sectionImages: string[] }> = {
  hsk5_night_train: { sectionImages: pictures('hsk5_night_train', 'act', 4) },
  hsk6_battle_of_julu: { sectionImages: pictures('hsk6_battle_of_julu', 'act', 4) },
  hsk5_digital_nomads: { sectionImages: pictures('hsk5_digital_nomads', 'act', 3) },
  hsk6_zhuangzi_oak: { sectionImages: pictures('hsk6_zhuangzi_oak', 'act', 3) },
  hsk5_hometown: { sectionImages: pictures('hsk5_hometown', 'part', 5) },
  hsk6_school_611: { sectionImages: pictures('hsk6_school_611', 'part', 12) },
};

export const isPictureBook = (storyId: string): boolean => storyId in PICTURE_BOOK;

/** The words of one sentence that fall on a page: tokens [from, to). */
export interface PagePiece {
  sentence: Sentence;
  from: number;
  to: number;
}

export interface StoryPage {
  section: Section;
  /** The page is the first of its section. */
  startsSection: boolean;
  pieces: PagePiece[];
  image?: string;
  /** Where this page's audio starts and ends, in seconds. */
  start: number;
  end: number;
}

/** A page may end after these (end of a clause or sentence, closing quotes included). */
const CLAUSE_END = /[，。！？；：、”’」』）)!?,;:]$/;
/** Don't end a page at a clause if that leaves it less full than this. */
const MIN_FILL = 0.6;

export const tokenKey = (sentenceId: string, tokenIndex: number) => `${sentenceId}:${tokenIndex}`;

/**
 * Split a story into pages of at most `maxChars` characters (three lines at
 * the reader's width), never across sections. A page ends at the last clause
 * break that keeps it reasonably full, else between two words; a sentence can
 * run on to the next page, since every word has its own place in the audio.
 */
export function pictureBookPages(story: LongStory, maxChars: number): StoryPage[] {
  const images = PICTURE_BOOK[story.id]?.sectionImages ?? [];
  const all = story.sections.flatMap(s => s.paragraphs.flatMap(p => p.sentences));
  const timeline = buildWordTimeline(all);
  const wordStart = new Map<string, number>();
  for (const w of timeline.words) wordStart.set(tokenKey(all[w.sentenceIndex].id, w.tokenIndex), w.start);

  type Tok = { sentence: Sentence; index: number; chars: number };
  const pages: StoryPage[] = [];

  const emit = (section: Section, sectionIndex: number, toks: Tok[]) => {
    const pieces: PagePiece[] = [];
    for (const t of toks) {
      const last = pieces[pieces.length - 1];
      if (last?.sentence === t.sentence && last.to === t.index) last.to++;
      else pieces.push({ sentence: t.sentence, from: t.index, to: t.index + 1 });
    }
    const first = toks.find(t => wordStart.has(tokenKey(t.sentence.id, t.index)));
    pages.push({
      section,
      startsSection: !pages.some(p => p.section === section),
      pieces,
      image: images[sectionIndex],
      start: first ? wordStart.get(tokenKey(first.sentence.id, first.index))! : toks[0].sentence.startTime,
      end: 0, // filled in below
    });
  };

  story.sections.forEach((section, sectionIndex) => {
    const toks: Tok[] = section.paragraphs
      .flatMap(p => p.sentences)
      .flatMap(sentence => sentence.tokens.map((t, index) => ({ sentence, index, chars: Array.from(t.text).length })));

    let page: Tok[] = [];
    let chars = 0;
    for (const tok of toks) {
      const punct = isPunctuation(tok.sentence.tokens[tok.index].text);
      // Punctuation stays with the word before it, even on a full page.
      if (page.length && !punct && chars + tok.chars > maxChars) {
        let cut = page.length;
        let filled = 0;
        let best = -1;
        page.forEach((t, i) => {
          filled += t.chars;
          if (CLAUSE_END.test(t.sentence.tokens[t.index].text) && filled >= maxChars * MIN_FILL) best = i + 1;
        });
        if (best > 0) cut = best;
        emit(section, sectionIndex, page.slice(0, cut));
        page = page.slice(cut);
        chars = page.reduce((n, t) => n + t.chars, 0);
      }
      page.push(tok);
      chars += tok.chars;
    }
    if (page.length) emit(section, sectionIndex, page);
  });

  pages.forEach((p, i) => {
    const lastPiece = p.pieces[p.pieces.length - 1];
    p.end = pages[i + 1]?.start ?? lastPiece.sentence.endTime;
  });
  return pages;
}
