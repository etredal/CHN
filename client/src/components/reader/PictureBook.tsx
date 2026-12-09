import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import type { LongStory, Sentence, WordToken as IWordToken } from '../../types';
import { useAudioPlayer } from '../../context/AudioPlayerContext';
import { useSettings, usePinyinVisible } from '../../context/SettingsContext';
import { CompactGloss } from './WordGloss';
import { EnglishLine } from '../common/ChineseText';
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

/** Stop this long before a word's end, so the highlight stays on that word. */
const STOP_EARLY_S = 0.03;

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
 * While the story reads on, ↑ pauses it on that word until the gloss goes away.
 */
export const PictureBook: React.FC<PictureBookProps> = ({ story, hidden, keysDisabled, onWordClick }) => {
  const {
    activeSentenceId, activeWord, isPlaying, hasAudioSource, currentTime,
    seekTo, playFrom, play, pause, stopAt,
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
    // The old page's stop point is behind the new page: don't let it pause there.
    stopAt(null);
    setPageDone(false);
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

  /** When words[i] has been said: the next word's start, or its sentence's end. */
  const wordEnd = (i: number): number => {
    const word = words[i];
    const next = words[i + 1];
    const token = word.sentence.tokens[word.tokenIndex];
    return Math.min(next?.sentence === word.sentence ? next.start : word.sentence.endTime, token.endTime ?? Infinity);
  };
  const pageNumberNow = pages.indexOf(page);
  /** The index (in `words`) of the last word on this page. */
  const lastWordOnPage = useMemo(() => {
    for (let p = page.pieces.length - 1; p >= 0; p--) {
      const { sentence, from, to } = page.pieces[p];
      for (let t = to - 1; t >= from; t--) {
        const i = wordIndex.get(tokenKey(sentence.id, t));
        if (i !== undefined) return i;
      }
    }
    return -1;
  }, [page, wordIndex]);
  const currentWordIndex = activeWord ? wordIndex.get(tokenKey(activeWord.sentenceId, activeWord.tokenIndex)) : undefined;
  const isLastPage = pageNumberNow === pages.length - 1;

  // Reading on stops after the page's last word; the next-page button then
  // lights up (as it does for → on the last word).
  const [pageDone, setPageDone] = useState(false);
  const pageStop = lastWordOnPage >= 0 && !isLastPage ? wordEnd(lastWordOnPage) - STOP_EARLY_S : null;
  useEffect(() => {
    if (isPlaying && glossRef.current === 'none') stopAt(pageStop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, pageStop]);
  // Reading on just stopped: if it was on the page's last word, the page is done.
  const wasReading = useRef(false);
  useEffect(() => {
    if (isPlaying) {
      wasReading.current = true;
      setPageDone(false);
      return;
    }
    if (wasReading.current && pageStop !== null && currentWordIndex === lastWordOnPage) setPageDone(true);
    wasReading.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying]);

  /** Space and the play button: read on, or pause; at the end of a page, go on to the next. */
  const togglePlaying = () => {
    if (isPlaying) {
      pause();
    } else if (pageDone && !isLastPage) {
      goToPage(pageNumberNow + 1);
      play();
    } else {
      play();
    }
  };

  // Fetch the word recordings now, so the first → speaks at once.
  useEffect(() => preloadWordAudio(story.wordAudio), [story.wordAudio]);

  /** Move the highlight (and the audio) to the next or previous word. */
  const stepWord = (dir: 1 | -1) => {
    if (!hasAudioSource || !words.length) return;
    const current = activeWord ? wordIndex.get(tokenKey(activeWord.sentenceId, activeWord.tokenIndex)) : undefined;
    let target: number;
    if (current !== undefined && pageOfToken.get(tokenKey(activeWord!.sentenceId, activeWord!.tokenIndex)) === pages.indexOf(page)) {
      // Past the page's last word: point at the next-page button instead.
      if (dir === 1 && current === lastWordOnPage && !isLastPage) {
        setPageDone(true);
        return;
      }
      target = current + dir;
    } else {
      // Nothing highlighted on this page yet: start at its first word.
      const first = page.pieces[0];
      target = wordIndex.get(tokenKey(first.sentence.id, firstWord(first))) ?? 0;
    }
    target = Math.max(0, Math.min(words.length - 1, target));
    turnedTo.current = null;
    setPageDone(false);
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
    // Reading stopped at the end of this page: Next reads on from the next one.
    const readOn = dir === 1 && pageDone;
    goToPage(pages.indexOf(page) + dir);
    if (readOn) play();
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
  // ↑ while the story reads on lets the word being read finish, then stops
  // there; when the gloss goes away it reads on again. A quick tap may be the
  // first of a double press, so wait a moment before reading on, rather than
  // stutter.
  const isPlayingRef = useRef(isPlaying);
  const playRef = useRef({ play, pause });
  const wordStopRef = useRef<number | null>(null);
  const pageStopRef = useRef(pageStop);
  useLayoutEffect(() => {
    isPlayingRef.current = isPlaying;
    playRef.current = { play, pause };
    wordStopRef.current = currentWordIndex !== undefined ? wordEnd(currentWordIndex) - STOP_EARLY_S : null;
    pageStopRef.current = pageStop;
  });
  const resumeAfterGloss = useRef(false);
  const resumeTimer = useRef(0);
  const setGlossBoth = (g: Gloss) => {
    clearTimeout(resumeTimer.current);
    if (g !== 'none' && glossRef.current === 'none' && isPlayingRef.current) {
      resumeAfterGloss.current = true;
      if (wordStopRef.current !== null) stopAt(wordStopRef.current);
      else playRef.current.pause();
    }
    if (g === 'none' && resumeAfterGloss.current) {
      const fromWordHold = glossRef.current === 'word';
      resumeTimer.current = window.setTimeout(() => {
        if (glossRef.current !== 'none' || !resumeAfterGloss.current) return;
        resumeAfterGloss.current = false;
        // Let go before the word finished: carry on as if nothing happened.
        if (isPlayingRef.current) stopAt(pageStopRef.current);
        else playRef.current.play();
      }, fromWordHold ? DOUBLE_PRESS_MS : 0);
    }
    glossRef.current = g;
    setGloss(g);
  };
  useEffect(() => () => clearTimeout(resumeTimer.current), []);
  const lastRelease = useRef(0);
  const pressedAt = useRef(0);
  const sentenceAt = useRef(0);

  // Keyboard: ← / → words, ↑ glosses.
  const arrowRef = useRef(arrow);
  const togglePlayingRef = useRef(togglePlaying);
  useLayoutEffect(() => {
    arrowRef.current = arrow;
    togglePlayingRef.current = togglePlaying;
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
      } else if (e.code === 'Space') {
        if (e.repeat || (e.target as HTMLElement | null)?.closest('button, [role="button"]')) return;
        e.preventDefault();
        togglePlayingRef.current();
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
              {settings.showEnglish && (
                <span className="block mt-1 text-lg sm:text-xl tracking-normal"><EnglishLine text={story.title.en} /></span>
              )}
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
                {settings.showEnglish && <EnglishLine text={page.section.partTitle.en} />}
              </h2>
            ) : (
              // A section carried over from the previous page: still words you can look up.
              <p className={`text-sm text-slate-400 dark:text-slate-500 ${showPinyin ? 'leading-[2.4]' : ''}`}>
                <WordLine block={page.section.partTitle} id={`part-${page.section.partNumber}`} onWordClick={onWordClick} />
              </p>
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
          isPlaying={isPlaying}
          onTogglePlay={togglePlaying}
          highlightNext={pageDone && !isLastPage}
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
  isPlaying: boolean;
  onTogglePlay: () => void;
  /** Reading has reached the end of the page: point at the next-page button. */
  highlightNext: boolean;
  currentTime: number;
  onSeek: (time: number) => void;
}

/** Bottom bar: page arrows around a slider through this page's stretch of the recording. */
const PageSlider: React.FC<PageSliderProps> = ({ page, pageNumber, pageCount, onTurn, isPlaying, onTogglePlay, highlightNext, currentTime, onSeek }) => {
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
        <button
          onClick={onTogglePlay}
          // Don't take focus, so Space still plays rather than pressing this twice.
          onMouseDown={e => e.preventDefault()}
          title={isPlaying ? 'Pause' : 'Play'}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          className="shrink-0 w-11 h-11 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white flex items-center justify-center shadow-md shadow-amber-500/20 active:scale-95 transition-all"
        >
          {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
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
          data-highlight={highlightNext || undefined}
          className={highlightNext
            ? 'shrink-0 w-11 h-11 flex items-center justify-center rounded-full bg-amber-500 text-white shadow-md shadow-amber-500/30 ring-4 ring-amber-300/50 animate-pulse transition-colors'
            : turn}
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
            gloss={idx === glossTokenIndex}
          />
        );
        const isWord = !isPunctuation(token.text);
        if (glossAll && isWord) {
          return (
            // The gloss sits over the word, no wider than it, so showing it
            // doesn't move the words.
            <span key={idx} className="relative inline-block">
              <span className="absolute bottom-full inset-x-0 px-px pointer-events-none">
                <CompactGloss token={token} />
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
