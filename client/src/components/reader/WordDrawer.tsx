import React, { useEffect, useState } from 'react';
import type { WordToken, Sentence, WordAudio } from '../../types';
import { pronounceWord, preloadWordAudio, wordAudioSources } from '../../utils/pronounce';
import { isWordSaved, saveFlashcard, removeFlashcard, NO_DEFINITION } from '../../utils/srs';
import { Volume2, Bookmark, BookmarkCheck, X, Sparkles, PlayCircle } from 'lucide-react';
import { ChineseText } from '../common/ChineseText';
import { useWordDetails } from '../../dictionary/useWordDetails';
import { CEDICT_ATTRIBUTION_URL } from '../../dictionary/cedict';
import { hskLevelOf } from '../../utils/hsk';

interface WordDrawerProps {
  token: WordToken | null;
  sentenceContext?: Sentence | null;
  /** The story's standalone word recordings, if it has them. */
  wordAudio?: WordAudio;
  /** Play the story from this word (only for words in the story text). */
  onPlayFromHere?: () => void;
  onClose: () => void;
}

export const WordDrawer: React.FC<WordDrawerProps> = ({ token, ...rest }) =>
  // Keyed so each opened word starts with fresh state (e.g. its saved flag).
  token ? <WordDrawerBody key={`${token.text}@${token.startTime ?? ''}`} token={token} {...rest} /> : null;

const WordDrawerBody: React.FC<WordDrawerProps & { token: WordToken }> = ({ token, sentenceContext, wordAudio, onPlayFromHere, onClose }) => {
  const [saved, setSaved] = useState(() => isWordSaved(token.text));
  const level = token.hskLevel ?? hskLevelOf(token.text);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const details = useWordDetails(token);

  const sources = wordAudioSources(token.text, wordAudio);
  useEffect(() => preloadWordAudio(wordAudio), [wordAudio]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSpeak = (slow: boolean = false) => {
    setIsPlayingAudio(true);
    pronounceWord(token.text, sources, slow).finally(() => setIsPlayingAudio(false));
  };

  const handleToggleSave = () => {
    if (saved) {
      removeFlashcard(token.text);
      setSaved(false);
    } else {
      saveFlashcard({
        word: token.text,
        pinyin: token.pinyin,
        tone: token.tone,
        definitions: details.definitions.length > 0 ? details.definitions : [NO_DEFINITION],
        hskLevel: level,
        exampleSentence: sentenceContext ? { cn: sentenceContext.cn, en: sentenceContext.en } : undefined,
        audioClip: sources.clip,
      });
      setSaved(true);
    }
  };

  const iconButton = 'whitespace-nowrap flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-sm font-medium transition-colors disabled:opacity-60';

  return (
    <div role="dialog" aria-modal="true" aria-label={token.text} className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40 backdrop-blur-xs transition-opacity animate-in fade-in duration-200">
      {/* Background click to dismiss */}
      <div className="absolute inset-0" onClick={onClose} />

      {/* Drawer content */}
      <div className="relative z-10 w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden max-h-[85vh] flex flex-col">
        {/* Mobile handle */}
        <div className="sm:hidden w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-2.5" />

        {/* Header: the word, its pinyin and level; save and close */}
        <div className="px-5 pt-4 pb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-baseline flex-wrap gap-x-3 gap-y-1">
              <h2 className="text-3xl font-bold leading-tight text-slate-900 dark:text-white font-chinese-sans">
                {token.text}
              </h2>
              {token.pinyin && token.pinyin !== token.text && (
                <span className="text-lg text-amber-600 dark:text-amber-400 font-sans">{token.pinyin}</span>
              )}
            </div>
            <div className="flex items-center gap-2 mt-1.5 text-xs">
              {level && (
                <span className="px-2 py-0.5 font-semibold rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                  {level}
                </span>
              )}
              {/* A tone belongs to one syllable, so only label single characters. */}
              {Array.from(token.text).length === 1 && token.tone >= 1 && token.tone <= 5 && (
                <span className="text-slate-400">{token.tone === 5 ? '轻声' : `第 ${token.tone} 声`}</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={handleToggleSave}
              className={`p-2 rounded-xl border transition-all ${
                saved
                  ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                  : 'text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700 hover:text-amber-500'
              }`}
              title={saved ? "Remove from Flashcards" : "Save to Flashcards"}
            >
              {saved ? <BookmarkCheck className="w-5 h-5" /> : <Bookmark className="w-5 h-5" />}
            </button>
            <button
              onClick={onClose}
              aria-label="关闭"
              className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Audio: the word, slowly, and the story from this word */}
        <div className={`px-5 pb-3 grid gap-2 border-b ${onPlayFromHere ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'} border-slate-100 dark:border-slate-800`}>
          <button
            onClick={() => handleSpeak(false)}
            disabled={isPlayingAudio}
            className={`${iconButton} bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200`}
          >
            <Volume2 className="w-4 h-4 text-amber-500" />
            <span>标准发音</span>
          </button>
          <button
            onClick={() => handleSpeak(true)}
            disabled={isPlayingAudio}
            className={`${iconButton} bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200`}
          >
            <Volume2 className="w-4 h-4 text-blue-500" />
            <span>慢速 (0.6x)</span>
          </button>
          {onPlayFromHere && (
            <button
              onClick={() => {
                onPlayFromHere();
                onClose();
              }}
              title="提示：在正文中长按任意词语，也可以直接从那里播放"
              className={`${iconButton} col-span-2 sm:col-span-1 border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40`}
            >
              <PlayCircle className="w-4 h-4" />
              <span>从这里播放</span>
            </button>
          )}
        </div>

        {/* Body content */}
        <div className="px-5 py-4 overflow-y-auto space-y-5">
          {/* Definitions */}
          <section>
            <h4 className="text-xs font-semibold text-slate-400 tracking-wider mb-2">释义</h4>
            {details.fromParts && (
              <p className="mb-1.5 text-xs text-slate-400 font-chinese-sans">词典未单独收录，按组成部分解释：</p>
            )}
            {details.definitions.length > 0 ? (
              <ol className="space-y-1 text-[15px] leading-snug text-slate-800 dark:text-slate-100">
                {details.definitions.map((def, idx) => (
                  <li key={idx} className="flex gap-2">
                    <span className="w-4 shrink-0 text-right text-xs leading-[1.6] font-semibold text-amber-500">{idx + 1}</span>
                    <span>{def}</span>
                  </li>
                ))}
              </ol>
            ) : details.loading ? (
              <p className="text-sm text-slate-400 font-chinese-sans animate-pulse">查询中…</p>
            ) : (
              <p className="text-sm text-slate-400 font-chinese-sans">
                暂无词典释义{details.characters.length > 0 && '，可参考下方字义'}
              </p>
            )}
            {details.fromCedict && (
              <p className="mt-2 text-[10px] text-slate-400">
                释义来自{' '}
                <a href={CEDICT_ATTRIBUTION_URL} target="_blank" rel="noreferrer" className="underline hover:text-slate-600 dark:hover:text-slate-200">
                  CC-CEDICT
                </a>
                {' '}(CC BY-SA 4.0)
              </p>
            )}
          </section>

          {/* Character Breakdown (for multi-character words) */}
          {details.characters.length > 0 && (
            <section>
              <h4 className="text-xs font-semibold text-slate-400 tracking-wider mb-2">字义分解</h4>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-100 dark:border-slate-800">
                {details.characters.map((ch, idx) => (
                  <li key={idx} className="flex items-baseline gap-3 px-3 py-2">
                    <span className="text-lg font-bold text-slate-900 dark:text-white font-chinese-sans">{ch.char}</span>
                    <span className="w-12 shrink-0 text-sm text-amber-600 dark:text-amber-400">{ch.pinyin}</span>
                    {ch.definition && (
                      <span className="min-w-0 text-sm text-slate-500 dark:text-slate-400 line-clamp-2">{ch.definition}</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Context Sentence */}
          {sentenceContext && (
            <section>
              <h4 className="text-xs font-semibold text-slate-400 tracking-wider mb-2 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>语境例句</span>
              </h4>
              <div className="px-3.5 py-3 rounded-xl bg-amber-50/60 dark:bg-slate-800/40 border border-amber-100 dark:border-slate-800">
                <p className="word-drawer-example text-[15px] leading-relaxed text-slate-800 dark:text-slate-100 font-chinese-sans">
                  <ChineseText text={sentenceContext.cn} en={sentenceContext.en} />
                </p>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
