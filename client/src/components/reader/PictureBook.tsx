import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Gauge, Pause, Play } from 'lucide-react';
import type { LongStory, Sentence, WordToken as IWordToken } from '../../types';
import { useAudioPlayer } from '../../context/AudioPlayerContext';
import { useSettings, usePinyinVisible } from '../../context/SettingsContext';
import { useWordDetails } from '../../dictionary/useWordDetails';
import { isPunctuation } from '../../utils/punctuation';
import { pictureBookPages, tokenKey } from '../../utils/storyPages';
import type { PagePiece, StoryPage } from '../../utils/storyPages';
import { WordToken } from './WordToken';
import { WordLine } from './WordLine';
import { nextSpeed } from '../../utils/rate';
import { buildWordTimeline } from '../../utils/wordTimeline';

/** Two presses of a key closer together than this are a double press. */
const DOUBLE_PRESS_MS = 350;
/** Seek this far into a word, so the audio is surely on it and not the one before. */
const INTO_WORD_S = 0.01;

type Gloss = 'none' | 'word' | 'sentence';

/** Lines of story text on a page. */
const LINES_PER_PAGE = 3;
/** Story text size in px (text-2xl); one Chinese character is this wide. */
const TEXT_PX = 24;
/** The text column's widest (max-w-2xl). */
const MAX_TEXT_WIDTH = 672;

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
 * The picture-book reader: one picture and three lines per page. The
 * audio plays on from page to page; the bar at the bottom scrubs within the
 * page and turns pages.
 *
 * Keyboard: ← / → move to the previous / next word; press them twice to turn
 * the page. Hold ↑ to see the pinyin and English of the word being read;
 * press ↑ twice to see them for the whole sentence (↑ again or Esc hides them).
 */
export const PictureBook: React.FC<PictureBookProps> = ({ story, hidden, keysDisabled, onWordClick }) => {
  const {
    activeSentenceId, activeWord, isPlaying, currentTime, hasAudioSource,
    togglePlay, seekTo, playFrom,
  } = useAudioPlayer();
  const { settings, setPlaybackSpeed } = useSettings();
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
    seekTo(words[target].start + INTO_WORD_S);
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

  // Keyboard: ← / → words (twice: pages), ↑ glosses.
  const goRef = useRef(goToPage);
  const stepRef = useRef(stepWord);
  useLayoutEffect(() => {
    goRef.current = goToPage;
    stepRef.current = stepWord;
  });
  /** The last ← / → press, and the page it was pressed on. */
  const lastArrow = useRef<{ key: string; at: number; page: number } | null>(null);
  useEffect(() => {
    if (hidden || keysDisabled) return;
    const typing = (e: KeyboardEvent) =>
      // The page's own scrubber doesn't count: ← / → still step words there.
      (e.target as HTMLElement | null)?.closest('input:not([type="range"]), textarea, select, [contenteditable="true"]');

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e)) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const dir = e.key === 'ArrowRight' ? 1 : -1;
        const last = lastArrow.current;
        if (!e.repeat && last?.key === e.key && Date.now() - last.at < DOUBLE_PRESS_MS) {
          // Second press: turn the page from where the first press was, even
          // if its word step already moved onto another page.
          lastArrow.current = null;
          goRef.current(last.page + dir);
        } else {
          // Held keys repeat word by word but never count as a double press.
          lastArrow.current = e.repeat ? null : { key: e.key, at: Date.now(), page: pageIndexRef.current };
          stepRef.current(dir);
        }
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
          className={`max-w-2xl mx-auto font-chinese-sans${turn ? ` page-turn-${turn}` : ''}`}
          data-testid="story-page"
        >
          {pageNumber === 0 && (
            <h1 className={`mb-4 text-center text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight ${showPinyin ? 'leading-[2.2]' : ''}`}>
              <WordLine block={story.title} id="title" onWordClick={onWordClick} />
            </h1>
          )}

          {page.image && (
            <img
              src={page.image}
              alt=""
              className="w-full aspect-[16/9] sm:aspect-[2/1] object-cover rounded-2xl shadow-sm bg-slate-200 dark:bg-slate-800"
            />
          )}

          {page.startsSection ? (
            <h2 className={`mt-5 mb-2 text-sm font-semibold text-slate-400 dark:text-slate-500 ${showPinyin ? 'leading-[2.4]' : ''}`}>
              <WordLine block={page.section.partTitle} id={`part-${page.section.partNumber}`} onWordClick={onWordClick} />
            </h2>
          ) : (
            <p className="mt-5 mb-2 text-sm text-slate-400 dark:text-slate-500">{page.section.partTitle.cn}</p>
          )}

          {gloss === 'sentence' && (
            <p lang="en" data-testid="sentence-gloss" className="mb-2 text-base leading-snug text-slate-500 dark:text-slate-400 font-sans">
              {focusSentence.en}
            </p>
          )}

          {/* Three lines, so the page doesn't jump as the text changes. */}
          <p data-testid="page-text" className={`story-text text-2xl text-slate-800 dark:text-slate-100 ${gloss === 'sentence' || showPinyin ? 'leading-[2.6] min-h-[7.8em]' : 'leading-[2.4] min-h-[7.2em]'}`}>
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
            Hold ↑ for a word's pinyin and English · ↑ twice for the whole sentence · ← → move word by word · ← → twice to turn the page
          </p>
        </article>
      </div>

      <PageBar
        page={page}
        pageNumber={pageNumber}
        pageCount={pages.length}
        isPlaying={isPlaying}
        currentTime={currentTime}
        speed={settings.playbackSpeed}
        onSpeed={setPlaybackSpeed}
        onToggle={() => {
          // Paused on another page's audio (e.g. the story ended): start this page.
          if (!isPlaying && hasAudioSource && (currentTime < page.start || currentTime >= page.end)) {
            playFrom(page.pieces[0].sentence, firstWord(page.pieces[0]));
          } else {
            togglePlay();
          }
        }}
        onSeek={time => {
          turnedTo.current = null;
          seekTo(time);
        }}
        onGo={goToPage}
      />
    </>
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
          />
        );
        const isWord = !isPunctuation(token.text);
        if (glossAll && isWord) {
          return (
            <span key={idx} className="inline-flex flex-col items-center align-bottom mx-0.5">
              <WordGloss token={token} compact />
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
      <span data-testid="word-gloss" className="flex flex-col items-center font-sans select-none">
        <span className="max-w-[5.5rem] text-center text-[10px] leading-[1.15] text-slate-500 dark:text-slate-400 line-clamp-2">{english}</span>
        <span className="text-xs leading-tight font-medium whitespace-nowrap text-amber-600 dark:text-amber-400">{token.pinyin}</span>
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

interface PageBarProps {
  page: StoryPage;
  pageNumber: number;
  pageCount: number;
  isPlaying: boolean;
  currentTime: number;
  speed: number;
  onSpeed: (speed: number) => void;
  onToggle: () => void;
  onSeek: (time: number) => void;
  onGo: (page: number) => void;
}


/** Bottom bar: a scrubber for this page's audio, then page arrows around play. */
const PageBar: React.FC<PageBarProps> = ({
  page, pageNumber, pageCount, isPlaying, currentTime, speed, onSpeed, onToggle, onSeek, onGo,
}) => {
  const span = Math.max(0.01, page.end - page.start);
  const within = Math.min(Math.max(currentTime - page.start, 0), span);
  const pct = (within / span) * 100;
  const fmt = (s: number) => `0:${String(Math.floor(s)).padStart(2, '0')}`;
  const arrow = 'w-11 h-11 flex items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent transition-colors';

  return (
    <div data-testid="page-bar" className="fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 shadow-2xl">
      <div className="max-w-3xl mx-auto px-4 pt-3 pb-2">
        {/* This page's audio */}
        <div className="flex items-center gap-3 text-[11px] tabular-nums text-slate-400">
          <span className="w-8 text-right">{fmt(within)}</span>
          <div className="relative flex-1 h-5 flex items-center">
            <div className="absolute inset-x-0 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700" />
            <div className="absolute left-0 h-1.5 rounded-full bg-amber-500" style={{ width: `${pct}%` }} />
            <div
              className="absolute w-3.5 h-3.5 -ml-[7px] rounded-full bg-white border-2 border-amber-500 shadow"
              style={{ left: `${pct}%` }}
            />
            <input
              type="range"
              aria-label="本页进度"
              min={page.start}
              max={page.end}
              step={0.05}
              value={page.start + within}
              onChange={e => onSeek(Number(e.target.value))}
              className="absolute inset-0 w-full opacity-0 cursor-pointer"
            />
          </div>
          <span className="w-8">{fmt(span)}</span>
        </div>

        <div className="mt-1 flex items-center justify-between">
          <span className="w-16 text-xs font-semibold tabular-nums text-slate-400">
            {pageNumber + 1} / {pageCount}
          </span>
          <div className="flex items-center gap-4">
            <button onClick={() => onGo(pageNumber - 1)} disabled={pageNumber === 0} aria-label="上一页" className={arrow}>
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button
              onClick={onToggle}
              aria-label={isPlaying ? '暂停' : '播放'}
              title={isPlaying ? 'Pause' : 'Play'}
              className="w-12 h-12 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white flex items-center justify-center shadow-md shadow-amber-500/20 active:scale-95 transition-all"
            >
              {isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-0.5" />}
            </button>
            <button onClick={() => onGo(pageNumber + 1)} disabled={pageNumber === pageCount - 1} aria-label="下一页" className={arrow}>
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>
          <div className="w-16 flex justify-end">
            <button
              onClick={() => onSpeed(nextSpeed(speed))}
              title="Adjust Speed"
              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1"
            >
              <Gauge className="w-3.5 h-3.5 text-amber-500" />
              {speed}x
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
