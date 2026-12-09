import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Gauge, Pause, Play } from 'lucide-react';
import type { LongStory, Sentence, WordToken as IWordToken } from '../../types';
import { useAudioPlayer } from '../../context/AudioPlayerContext';
import { useSettings, usePinyinVisible } from '../../context/SettingsContext';
import { useWordDetails } from '../../dictionary/useWordDetails';
import { isPunctuation } from '../../utils/punctuation';
import { pictureBookPages } from '../../utils/storyPages';
import type { StoryPage } from '../../utils/storyPages';
import { WordToken } from './WordToken';
import { WordLine } from './WordLine';

/** Two presses of ↑ closer together than this show the whole sentence. */
const DOUBLE_PRESS_MS = 350;

type Gloss = 'none' | 'word' | 'sentence';

interface PictureBookProps {
  story: LongStory;
  /** Another tab (grammar, quiz…) is showing: keep state, hide the page. */
  hidden: boolean;
  /** The word drawer is open, so the keyboard belongs to it. */
  keysDisabled: boolean;
  onWordClick: (token: IWordToken, sentence?: Sentence) => void;
}

/**
 * The picture-book reader: one picture and about three lines per page. The
 * audio plays on from page to page; the bar at the bottom scrubs within the
 * page and turns pages.
 *
 * Keyboard: ← / → turn pages. Hold ↑ to see the pinyin and English of the
 * word being read; press ↑ twice to see them for the whole sentence (↑ again
 * or Esc hides them).
 */
export const PictureBook: React.FC<PictureBookProps> = ({ story, hidden, keysDisabled, onWordClick }) => {
  const {
    activeSentenceId, activeWord, isPlaying, currentTime, hasAudioSource,
    togglePlay, seekTo, playFrom,
  } = useAudioPlayer();
  const { settings, setPlaybackSpeed } = useSettings();
  const showPinyin = usePinyinVisible();

  const pages = useMemo(() => pictureBookPages(story), [story]);
  const pageOf = useMemo(() => {
    const map = new Map<string, number>();
    pages.forEach((p, i) => p.sentences.forEach(s => map.set(s.id, i)));
    return map;
  }, [pages]);

  const [pageIndex, setPageIndex] = useState(() => pageOf.get(activeSentenceId ?? '') ?? 0);
  const [turn, setTurn] = useState<'next' | 'prev' | null>(null);
  const page = pages[Math.min(pageIndex, pages.length - 1)];
  const pageIndexRef = useRef(pageIndex);
  useLayoutEffect(() => {
    pageIndexRef.current = pageIndex;
  });

  // Follow the audio: when it reaches a sentence on another page, turn to it.
  useEffect(() => {
    const target = activeSentenceId ? pageOf.get(activeSentenceId) : undefined;
    if (target === undefined) return;
    const prev = pageIndexRef.current;
    if (target === prev) return;
    setTurn(target > prev ? 'next' : 'prev');
    setPageIndex(target);
  }, [activeSentenceId, pageOf]);

  /** Turn to a page and move the audio to its start (still playing if it was). */
  const goToPage = (next: number) => {
    if (next < 0 || next >= pages.length || next === pageIndex) return;
    setTurn(next > pageIndex ? 'next' : 'prev');
    setPageIndex(next);
    if (hasAudioSource) seekTo(pages[next].start);
  };

  // ---- Which word and sentence ↑ explains ----
  const activeHere = activeWord && page.sentences.some(s => s.id === activeWord.sentenceId) ? activeWord : null;
  const focusSentence = page.sentences.find(s => s.id === (activeHere?.sentenceId ?? activeSentenceId)) ?? page.sentences[0];
  const focusTokenIndex = activeHere?.sentenceId === focusSentence.id
    ? activeHere.tokenIndex
    : focusSentence.tokens.findIndex(t => !isPunctuation(t.text));

  const [gloss, setGloss] = useState<Gloss>('none');
  const glossRef = useRef<Gloss>('none');
  const setGlossBoth = (g: Gloss) => {
    glossRef.current = g;
    setGloss(g);
  };
  const lastRelease = useRef(0);
  const pressedAt = useRef(0);
  const sentenceAt = useRef(0);

  // Keyboard: ← / → pages, ↑ glosses.
  const goRef = useRef(goToPage);
  useLayoutEffect(() => {
    goRef.current = goToPage;
  });
  useEffect(() => {
    if (hidden || keysDisabled) return;
    const typing = (e: KeyboardEvent) =>
      (e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]');

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e)) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        goRef.current(pageIndexRef.current + (e.key === 'ArrowRight' ? 1 : -1));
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

          {/* About three lines, so the page doesn't jump as sentences change. */}
          <p className={`story-text text-2xl text-slate-800 dark:text-slate-100 min-h-[7.5em] ${gloss === 'sentence' || showPinyin ? 'leading-[2.6]' : 'leading-[2.4]'}`}>
            {page.sentences.map(sentence => (
              <PageSentence
                key={sentence.id}
                sentence={sentence}
                glossAll={gloss === 'sentence' && sentence === focusSentence}
                glossTokenIndex={gloss === 'word' && sentence === focusSentence ? focusTokenIndex : -1}
                onWordClick={onWordClick}
                onLongPress={idx => playFrom(sentence, idx)}
              />
            ))}
          </p>

          {settings.showEnglish && gloss !== 'sentence' && (
            <p lang="en" className="mt-3 text-base leading-relaxed text-slate-500 dark:text-slate-400 font-sans">
              {page.sentences.map(s => s.en).join(' ')}
            </p>
          )}

          <p className="hidden sm:block mt-6 text-center text-xs text-slate-400 dark:text-slate-500">
            按住 ↑ 看这个词的拼音和英文 · 连按两下 ↑ 看整句 · ← → 翻页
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
            playFrom(page.sentences[0], 0);
          } else {
            togglePlay();
          }
        }}
        onSeek={seekTo}
        onGo={goToPage}
      />
    </>
  );
};

interface PageSentenceProps {
  sentence: Sentence;
  /** Show pinyin and English over every word. */
  glossAll: boolean;
  /** Show pinyin and English over this one word (-1: none). */
  glossTokenIndex: number;
  onWordClick: (token: IWordToken, sentence?: Sentence) => void;
  onLongPress: (tokenIndex: number) => void;
}

const PageSentence: React.FC<PageSentenceProps> = ({ sentence, glossAll, glossTokenIndex, onWordClick, onLongPress }) => {
  const { activeSentenceId, activeWord, isPlaying, currentTime } = useAudioPlayer();
  const isActive = activeSentenceId === sentence.id && (isPlaying || currentTime > 0);
  const spoken = activeWord?.sentenceId === sentence.id ? activeWord.tokenIndex : -1;

  return (
    <span id={`sentence-${sentence.id}`} className={`story-sentence${isActive ? ' is-active' : ''}`}>
      {sentence.tokens.map((token, idx) => {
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

const SPEEDS = [0.75, 0.85, 1.0, 1.25];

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
              onClick={() => onSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}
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
