import React from 'react';
import type { WordToken } from '../../types';
import { useWordDetails } from '../../dictionary/useWordDetails';

/**
 * The card over a word while ↑ is held or the mouse rests on it: the word's
 * pinyin and its first meanings. Placed by the caller (centred over the word).
 */
export const GlossBubble: React.FC<{ token: WordToken }> = ({ token }) => {
  const { definitions, loading } = useWordDetails(token);
  const meanings = senses(definitions).slice(0, 2);
  return (
    <span
      data-testid="word-gloss"
      role="tooltip"
      className="gloss-bubble absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-20 w-max max-w-[15rem] px-3 py-2 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-lg pointer-events-none select-none text-left font-sans font-normal not-italic leading-snug tracking-normal whitespace-normal"
    >
      <span className="block text-[15px] font-semibold text-amber-300 dark:text-amber-700">{token.pinyin}</span>
      <span lang="en" className="block text-[13px] text-slate-200 dark:text-slate-700">
        {loading ? '…' : meanings.length ? meanings.join('; ') : '—'}
      </span>
    </span>
  );
};

/** A word's short pinyin and English, sitting over it in a sentence gloss (↑ twice). */
export const CompactGloss: React.FC<{ token: WordToken }> = ({ token }) => {
  const { definitions, loading } = useWordDetails(token);
  const english = loading ? '…' : senses(definitions)[0] ?? '';
  // Long meanings wrap onto a second line rather than pushing the words apart.
  return (
    <span data-testid="word-gloss" lang="en" className="flex flex-col items-center font-sans select-none">
      <span className="w-full text-center text-[9px] leading-[1.1] text-slate-500 dark:text-slate-400 line-clamp-2 break-words hyphens-auto">{english}</span>
      <span className="text-[11px] leading-tight font-medium whitespace-nowrap text-amber-600 dark:text-amber-400">{token.pinyin}</span>
    </span>
  );
};

/**
 * Short meanings from dictionary definitions: each sense on its own, without
 * notes in brackets, cut at a word boundary if very long.
 */
function senses(definitions: string[]): string[] {
  const out: string[] = [];
  for (const def of definitions) {
    for (const part of def.split(/[;；]/)) {
      let s = part.replace(/\s*\([^)]*\)/g, '').replace(/^\s*(CL|variant of|see)\b.*$/i, '').trim();
      if (!s) continue;
      if (s.length > 60) s = `${s.slice(0, 60).replace(/\s+\S*$/, '')}…`;
      if (!out.includes(s)) out.push(s);
    }
  }
  return out;
}
