import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { LongStory, Sentence, WordToken as IWordToken } from '../../types';
import { useAudioPlayer } from '../../context/AudioPlayerContext';
import { useSettings, usePinyinVisible } from '../../context/SettingsContext';
import { useWordDetails } from '../../dictionary/useWordDetails';
import { isPunctuation } from '../../utils/punctuation';
import { pictureBookPages, tokenKey } from '../../utils/storyPages';
import type { PagePiece, StoryPage } from '../../utils/storyPages';
import { WordToken } from './WordToken';
import { WordLine } from './WordLine';
import { toPlaybackRate } from '../../utils/rate';
import { playAudioClip, stopAudioClip } from '../../utils/audioClip';
import { buildWordTimeline } from '../../utils/wordTimeline';
import { preloadWordAudio, wordAudioSources } from '../../utils/pronounce';

/** Two presses of a key closer together than this are a double press. */
const DOUBLE_PRESS_MS = 350;
/** Seek this far into a word, so the audio is surely on it and not the one before. */
const INTO_WORD_S = 0.01;

type Gloss = 'none' | 'word' | 'sentence';

/** Lines of story text on a page. */
const LINES_PER_PAGE = 3;
/**
 * Story text size in px (text-[32px]); one Chinese character is this wide.
 * Big enough that a word's pinyin and English fit over it without pushing
 * the words apart.
 */
const TEXT_PX = 32;
/** The text column's widest (max-w-2xl). */
const MAX_TEXT_WIDTH = 672;

/** A sideways swipe on the page turns it: far enough, mostly sideways, quick. */
const SWIPE_MIN_PX = 60;
const SWIPE_MAX_MS = 700;

/** How long to wait for a page turn's seek before following the audio again. */
const SEEK_WAIT_MS = 3000;

/** Characters that fill LINES_PER_PAGE lines of a column `width` px wide. */
function pageCapacity(width: number, withPinyin: boolean): number {
  // Pinyin over the characters can make some of them wider than 1em.
  const perLine = Math.max(6, Math.floor((width / TEXT_PX) * (withPinyin ? 0.85 : 1)));
  // One spare, for punctuation that may not start a line and pushes a character down.
  return perLine * LINES_PER_PAGE - 1;
}

interface PictureBookProps {
  story: LongStory;
  /** Another tab (grammar, quiz…) is showing: keep state, hide the page. */
  hidden: boolean;
  /** The word drawer is open, so the keyboard belongs to it. */
  keysDisabled: boolean;
  onWordClick: (token: IWordToken, sentence?: Sentence) => void;
}

/**
 * The picture-book reader: one picture and three lines per page.
 *
 * The bar below holds a slider through this page's audio between page
 * arrows; a swipe also turns the page. ← / → (or a tap on the right / left
 * half of the picture) step to the next / previous word and say it. Space reads on from the highlighted word and pauses. Hold ↑ to see the pinyin and English of the word being read;
 * press ↑ twice to see them for the whole sentence (↑ again or Esc hides them).
 */
export const PictureBook: React.FC<PictureBookProps> = ({ story, hidden, keysDisabled, onWordClick }) => {
  const {
    activeSentenceId, activeWord, isPlaying, hasAudioSource, currentTime,
    seekTo, playFrom,
  } = useAudioPlayer();
  const { settings } = useSettings();
  const showPinyin = usePinyinVisible();

  // Fill exactly three lines at the width the text actually has.
  const columnRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(() => Math.min(MAX_TEXT_WIDTH, window.innerWidth - 32));
  useEffect(() => {
    const el = columnRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth > 0) setWidth(el.clientWidth);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const capacity = pageCapacity(width, showPinyin);

  const pages = useMemo(() => pictureBookPages(story, capacity), [story, capacity]);
  /** Every word -> the page it is on; every sentence -> the page it starts on. */
  const { pageOfToken, pageOfSentence } = useMemo(() => {
    const byToken = new Map<string, number>();
    const bySentence = new Map<string, number>();
    pages.forEach((p, i) => p.pieces.forEach(({ sentence, from, to }) => {
      if (!bySentence.has(sentence.id)) bySentence.set(sentence.id, i);
      for (let t = from; t < to; t++) byToken.set(tokenKey(sentence.id, t), i);
    }));
    return { pageOfToken: byToken, pageOfSentence: bySentence };
  }, [pages]);
  const pageOfAudio = (): number | undefined =>
    activeWord ? pageOfToken.get(tokenKey(activeWord.sentenceId, activeWord.tokenIndex))
      : activeSentenceId ? pageOfSentence.get(activeSentenceId) : undefined;

  const [pageIndex, setPageIndex] = useState(() => pageOfAudio() ?? 0);
  const [turn, setTurn] = useState<'next' | 'prev' | null>(null);
  const page = pages[Math.min(pageIndex, pages.length - 1)];
  const pageIndexRef = useRef(pageIndex);
  useLayoutEffect(() => {
    pageIndexRef.current = pageIndex;
  });

  // Pages re-flow when the width changes: stay on the words that were shown.
  const firstWordRef = useRef<string | null>(null);
  useEffect(() => {
    const key = firstWordRef.current;
    const target = key ? pageOfToken.get(key) : undefined;
    if (target !== undefined) setPageIndex(target);
  }, [pageOfToken]);
  useEffect(() => {
    const first = page.pieces[0];
    firstWordRef.current = tokenKey(first.sentence.id, first.from);
  }, [page]);

  // Follow the audio: when the word being read is on another page, turn to it.
  // After the reader turns a page, wait for the audio to arrive there: seeks
  // can land late or out of order (two quick page turns), and the old
  // position must not pull the page back.
  const turnedTo = useRef<{ page: number; at: number } | null>(null);
  useEffect(() => {
    const target = pageOfAudio();
    if (target === undefined) return;
    const turned = turnedTo.current;
    if (turned) {
      // Only the word actually being read counts as arriving: the current
      // sentence is moved ahead of the seek, so it would end the wait early.
      const arrived = !!activeWord && target === turned.page;
      // Should the seek never land, playing on for a while ends the wait.
      const gaveUp = isPlaying && Date.now() - turned.at > SEEK_WAIT_MS;
      if (!arrived && !gaveUp) return;
      turnedTo.current = null;
    }
    const prev = pageIndexRef.current;
    if (target === prev) return;
    setTurn(target > prev ? 'next' : 'prev');
    setPageIndex(target);
    // Only the audio's position matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWord, activeSentenceId, isPlaying, pageOfToken, pageOfSentence]);

  /** Turn to a page and move the audio to its start (still playing if it was). */
  const goToPage = (next: number) => {
    if (next < 0 || next >= pages.length) return;
    // Already there (e.g. a word step moved onto it): just go to its start.
    if (next !== pageIndex) {
      setTurn(next > pageIndex ? 'next' : 'prev');
      setPageIndex(next);
    }
    if (hasAudioSource) {
      turnedTo.current = { page: next, at: Date.now() };
      seekTo(pages[next].start);
    }
  };

  // ---- ← / →: word by word ----
  // Every spoken word of the story, in reading order.
  const words = useMemo(() => {
    const all = story.sections.flatMap(sec => sec.paragraphs.flatMap(p => p.sentences));
    return buildWordTimeline(all).words.map(w => ({ sentence: all[w.sentenceIndex], tokenIndex: w.tokenIndex, start: w.start }));
  }, [story]);
  const wordIndex = useMemo(() => new Map(words.map((w, i) => [tokenKey(w.sentence.id, w.tokenIndex), i])), [words]);

  // Fetch the word recordings now, so the first → speaks at once.
  useEffect(() => preloadWordAudio(story.wordAudio), [story.wordAudio]);

  /** Move the highlight (and the audio) to the next or previous word. */
  const stepWord = (dir: 1 | -1) => {
    if (!hasAudioSource || !words.length) return;
    const current = activeWord ? wordIndex.get(tokenKey(activeWord.sentenceId, activeWord.tokenIndex)) : undefined;
    let target: number;
    if (current !== undefined && pageOfToken.get(tokenKey(activeWord!.sentenceId, activeWord!.tokenIndex)) === pages.indexOf(page)) {
      target = current + dir;
    } else {
      // Nothing highlighted on this page yet: start at its first word.
      const first = page.pieces[0];
      target = wordIndex.get(tokenKey(first.sentence.id, firstWord(first))) ?? 0;
    }
    target = Math.max(0, Math.min(words.length - 1, target));
    turnedTo.current = null;
    const word = words[target];
    seekTo(word.start + INTO_WORD_S);
    // While the story is reading on, it carries on from the new word.
    // Otherwise say just this word, from its own recording: a slice of the
    // story's recording runs into the words either side.
    if (isPlaying) return;
    const token = word.sentence.tokens[word.tokenIndex];
    let clip = wordAudioSources(token.text, story.wordAudio).clip;
    if (!clip && story.audioUrl) {
      const next = words[target + 1];
      clip = {
        url: story.audioUrl,
        start: word.start,
        end: Math.min(next?.sentence === word.sentence ? next.start : word.sentence.endTime, token.endTime ?? Infinity),
      };
    }
    if (!clip) return;
    playAudioClip(clip, toPlaybackRate(settings.playbackSpeed))
      .catch(err => console.warn('Word could not be played', err));
  };

  /** ← / → (or a picture tap): step a word. */
  const arrow = (dir: 1 | -1) => stepWord(dir);

  /** The bar's page buttons. */
  const turnPage = (dir: 1 | -1) => {
    stopAudioClip();
    goToPage(pages.indexOf(page) + dir);
  };

  // Swipe the page sideways to turn it (touch screens).
  const swipeStart = useRef<{ x: number; y: number; t: number } | null>(null);
  const swipeHandlers = {
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      swipeStart.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, t: Date.now() } : null;
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const start = swipeStart.current;
      swipeStart.current = null;
      if (!start || window.getSelection()?.toString()) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5 || Date.now() - start.t > SWIPE_MAX_MS) return;
      goToPage(pageIndex + (dx < 0 ? 1 : -1));
    },
    onTouchCancel: () => { swipeStart.current = null; },
  };

  // ---- Which word and sentence ↑ explains ----
  const activeHere = activeWord && pageOfToken.get(tokenKey(activeWord.sentenceId, activeWord.tokenIndex)) === pages.indexOf(page)
    ? activeWord : null;
  const firstWord = (piece: PagePiece) => {
    for (let t = piece.from; t < piece.to; t++) if (!isPunctuation(piece.sentence.tokens[t].text)) return t;
    return piece.from;
  };
  const focusPiece = page.pieces.find(p => p.sentence.id === activeHere?.sentenceId) ?? page.pieces[0];
  const focusSentence = focusPiece.sentence;
  const focusTokenIndex = activeHere ? activeHere.tokenIndex : firstWord(focusPiece);

  const [gloss, setGloss] = useState<Gloss>('none');
  const glossRef = useRef<Gloss>('none');
  const setGlossBoth = (g: Gloss) => {
    glossRef.current = g;
    setGloss(g);
  };
  const lastRelease = useRef(0);
  const pressedAt = useRef(0);
  const sentenceAt = useRef(0);

  // Keyboard: ← / → words, ↑ glosses.
  const arrowRef = useRef(arrow);
  useLayoutEffect(() => {
    arrowRef.current = arrow;
  });
  useEffect(() => {
    if (hidden || keysDisabled) return;
    const typing = (e: KeyboardEvent) =>
      (e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]');

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e)) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        arrowRef.current(e.key === 'ArrowRight' ? 1 : -1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (e.repeat) return;
        if (glossRef.current === 'sentence') {
          // ↑ again hides it, but not a third press of a quick run of taps.
          if (Date.now() - sentenceAt.current < DOUBLE_PRESS_MS) return;
          setGlossBoth('none');
          lastRelease.current = 0;
        } else if (Date.now() - lastRelease.current < DOUBLE_PRESS_MS) {
          setGlossBoth('sentence');
          sentenceAt.current = Date.now();
        } else {
          setGlossBoth('word');
          pressedAt.current = Date.now();
        }
      } else if ((e.key === 'Escape' || e.key === 'ArrowDown') && glossRef.current !== 'none') {
        e.preventDefault();
        setGlossBoth('none');
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowUp' || glossRef.current !== 'word') return;
      setGlossBoth('none');
      // A quick tap can start a double press; a hold that was read can't.
      lastRelease.current = Date.now() - pressedAt.current < DOUBLE_PRESS_MS ? Date.now() : 0;
    };
    const onBlur = () => {
      if (glossRef.current === 'word') setGlossBoth('none');
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [hidden, keysDisabled]);

  const pageNumber = pages.indexOf(page);

  return (
    <>
      <div hidden={hidden} data-testid="picture-book">
        {/* Measures the text column's width (pages hold three lines of it). */}
        <div ref={columnRef} aria-hidden className="max-w-2xl mx-auto h-0" />
        <article
          key={pageNumber}
          {...swipeHandlers}
          className={`max-w-2xl mx-auto font-chinese-sans${turn ? ` page-turn-${turn}` : ''}`}
          data-testid="story-page"
        >
          {pageNumber === 0 && (
            <h1 className={`mb-4 text-center text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight ${showPinyin ? 'leading-[2.2]' : ''}`}>
              <WordLine block={story.title} id="title" onWordClick={onWordClick} />
            </h1>
          )}

          {page.image && (
            <div className="relative">
              <img
                src={page.image}
                alt=""
                className="w-full aspect-[16/9] sm:aspect-[2/1] object-cover rounded-2xl shadow-sm bg-slate-200 dark:bg-slate-800"
              />
              {/* Tap the left / right half of the picture: previous / next word. */}
              {([-1, 1] as const).map(dir => (
                <button
                  key={dir}
                  type="button"
                  tabIndex={-1}
                  data-testid={dir < 0 ? 'tap-prev' : 'tap-next'}
                  aria-label={dir < 0 ? '上一个词' : '下一个词'}
                  // Don't take focus, so Space still plays rather than pressing this.
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => arrow(dir)}
                  className={`group absolute inset-y-0 w-1/2 flex items-center ${dir < 0 ? 'left-0 justify-start pl-2 rounded-l-2xl' : 'right-0 justify-end pr-2 rounded-r-2xl'} select-none [-webkit-tap-highlight-color:transparent] touch-manipulation`}
                >
                  <span className="w-9 h-9 rounded-full flex items-center justify-center bg-black/25 text-white/90 opacity-60 group-hover:opacity-100 group-active:bg-black/40 transition-opacity">
                    {dir < 0 ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="mt-5 mb-2 flex items-baseline justify-between gap-3">
            {page.startsSection ? (
              <h2 className={`text-sm font-semibold text-slate-400 dark:text-slate-500 ${showPinyin ? 'leading-[2.4]' : ''}`}>
                <WordLine block={page.section.partTitle} id={`part-${page.section.partNumber}`} onWordClick={onWordClick} />
              </h2>
            ) : (
              <p className="text-sm text-slate-400 dark:text-slate-500">{page.section.partTitle.cn}</p>
            )}
            <span data-testid="page-count" className="shrink-0 text-xs font-semibold tabular-nums text-slate-400 dark:text-slate-500">
              {pageNumber + 1} / {pages.length}
            </span>
          </div>

          {gloss === 'sentence' && (
            <p lang="en" data-testid="sentence-gloss" className="mb-2 text-base leading-snug text-slate-500 dark:text-slate-400 font-sans">
              {focusSentence.en}
            </p>
          )}

          {/* Three lines, so the page doesn't jump as the text changes. */}
          <p data-testid="page-text" className={`story-text text-[32px] text-slate-800 dark:text-slate-100 ${
            gloss === 'sentence'
              // Room over every line (and the first) for the words' glosses.
              // (Pinyin under the words gives way to the glosses' own.)
              ? 'leading-[3] min-h-[9em] pt-[0.9em]'
              : showPinyin ? 'leading-[2.4] min-h-[7.2em]' : 'leading-[2.1] min-h-[6.3em]'
          }`}>
            {page.pieces.map(piece => (
              <PageSentence
                key={piece.sentence.id}
                piece={piece}
                glossAll={gloss === 'sentence' && piece === focusPiece}
                glossTokenIndex={gloss === 'word' && piece === focusPiece ? focusTokenIndex : -1}
                onWordClick={onWordClick}
                onLongPress={idx => playFrom(piece.sentence, idx)}
              />
            ))}
          </p>

          {settings.showEnglish && gloss !== 'sentence' && (
            <p lang="en" className="mt-3 text-base leading-relaxed text-slate-500 dark:text-slate-400 font-sans">
              {page.pieces.map(p => p.sentence.en).join(' ')}
            </p>
          )}

          <p data-testid="key-help" className="hidden sm:block mt-6 text-center text-xs text-slate-400 dark:text-slate-500">
            ← → hear the previous / next word · Space reads on / pauses · Hold ↑ for a word's pinyin and English · ↑ twice for the whole sentence
          </p>
        </article>
      </div>

      {!hidden && hasAudioSource && (
        <PageSlider
          page={page}
          pageNumber={pages.indexOf(page)}
          pageCount={pages.length}
          onTurn={turnPage}
          currentTime={currentTime}
          onSeek={time => {
            turnedTo.current = null;
            seekTo(time);
          }}
        />
      )}
    </>
  );
};

interface PageSliderProps {
  page: StoryPage;
  pageNumber: number;
  pageCount: number;
  onTurn: (dir: 1 | -1) => void;
  currentTime: number;
  onSeek: (time: number) => void;
}

/** Bottom bar: page arrows around a slider through this page's stretch of the recording. */
const PageSlider: React.FC<PageSliderProps> = ({ page, pageNumber, pageCount, onTurn, currentTime, onSeek }) => {
  const span = Math.max(0.01, page.end - page.start);
  const within = Math.min(Math.max(currentTime - page.start, 0), span);
  const pct = (within / span) * 100;
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const turn = 'shrink-0 w-11 h-11 flex items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent transition-colors';

  return (
    <div data-testid="page-bar" className="fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800">
      <div className="max-w-3xl mx-auto px-2 sm:px-4 py-2 flex items-center gap-2 sm:gap-3 text-[11px] tabular-nums text-slate-400">
        <button
          onClick={() => onTurn(-1)}
          onMouseDown={e => e.preventDefault()}
          disabled={pageNumber === 0}
          aria-label="上一页"
          title="Previous page"
          className={turn}
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
        <span className="w-8 text-right">{fmt(within)}</span>
        <div className="relative flex-1 h-6 flex items-center">
          <div className="absolute inset-x-0 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700" />
          <div className="absolute left-0 h-1.5 rounded-full bg-amber-500" style={{ width: `${pct}%` }} />
          <div
            className="absolute w-3.5 h-3.5 -ml-[7px] rounded-full bg-white border-2 border-amber-500 shadow"
            style={{ left: `${pct}%` }}
          />
          <input
            type="range"
            aria-label="本页进度"
            min={0}
            max={span}
            step="any"
            value={within}
            tabIndex={-1}
            onChange={e => onSeek(page.start + Number(e.target.value))}
            // Let go of focus, so ← / → and Space keep working on the page.
            onPointerUp={e => e.currentTarget.blur()}
            className="absolute inset-0 w-full opacity-0 cursor-pointer"
          />
        </div>
        <span className="w-8">{fmt(span)}</span>
        <button
          onClick={() => onTurn(1)}
          onMouseDown={e => e.preventDefault()}
          disabled={pageNumber === pageCount - 1}
          aria-label="下一页"
          title="Next page"
          className={turn}
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
};

interface PageSentenceProps {
  /** The part of a sentence that is on this page. */
  piece: PagePiece;
  /** Show pinyin and English over every word. */
  glossAll: boolean;
  /** Show pinyin and English over this one word (-1: none). */
  glossTokenIndex: number;
  onWordClick: (token: IWordToken, sentence?: Sentence) => void;
  onLongPress: (tokenIndex: number) => void;
}

const PageSentence: React.FC<PageSentenceProps> = ({ piece, glossAll, glossTokenIndex, onWordClick, onLongPress }) => {
  const { activeSentenceId, activeWord, isPlaying, currentTime } = useAudioPlayer();
  const isActive = activeSentenceId === piece.sentence.id && (isPlaying || currentTime > 0);
  const { sentence, from, to } = piece;
  const spoken = activeWord?.sentenceId === sentence.id ? activeWord.tokenIndex : -1;

  return (
    <span id={`sentence-${sentence.id}`} className={`story-sentence${isActive ? ' is-active' : ''}`}>
      {sentence.tokens.slice(from, to).map((token, i) => {
        const idx = from + i;
        const word = (
          <WordToken
            token={token}
            onClick={tok => onWordClick(tok, sentence)}
            onLongPress={() => onLongPress(idx)}
            highlight={isActive && idx === spoken}
            // The glosses over the words carry the pinyin.
            noPinyin={glossAll}
          />
        );
        const isWord = !isPunctuation(token.text);
        if (glossAll && isWord) {
          return (
            // The gloss sits over the word, no wider than it, so showing it
            // doesn't move the words.
            <span key={idx} className="relative inline-block">
              <span className="absolute bottom-full inset-x-0 px-px pointer-events-none">
                <WordGloss token={token} compact />
              </span>
              {word}
            </span>
          );
        }
        if (idx === glossTokenIndex && isWord) {
          return (
            <span key={idx} className="relative inline-block">
              <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 z-10 px-3 py-1.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-lg whitespace-nowrap pointer-events-none">
                <WordGloss token={token} />
              </span>
              {word}
            </span>
          );
        }
        return <React.Fragment key={idx}>{word}</React.Fragment>;
      })}
    </span>
  );
};

/** A word's pinyin and a short English meaning. */
const WordGloss: React.FC<{ token: IWordToken; compact?: boolean }> = ({ token, compact }) => {
  const { definitions, loading } = useWordDetails(token);
  const english = loading ? '…' : shorten(definitions[0] ?? '');
  if (compact) {
    // Long meanings wrap onto a second line rather than pushing the words apart.
    return (
      <span data-testid="word-gloss" lang="en" className="flex flex-col items-center font-sans select-none">
        <span className="w-full text-center text-[9px] leading-[1.1] text-slate-500 dark:text-slate-400 line-clamp-2 break-words hyphens-auto">{english}</span>
        <span className="text-[11px] leading-tight font-medium whitespace-nowrap text-amber-600 dark:text-amber-400">{token.pinyin}</span>
      </span>
    );
  }
  return (
    <span data-testid="word-gloss" className="flex flex-col items-center leading-tight font-sans">
      <span className="text-sm font-semibold text-amber-300 dark:text-amber-600">{token.pinyin}</span>
      <span className="text-sm">{english}</span>
    </span>
  );
};

/** The first sense of a definition, without notes in brackets. */
function shorten(def: string): string {
  const first = def.split(/[;；]/)[0].replace(/\s*\([^)]*\)/g, '').trim();
  return first.length > 28 ? `${first.slice(0, 26)}…` : first;
}
