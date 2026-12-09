import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { clearHover, useHoveredWord } from '../../utils/wordHover';
import type { HoveredWord } from '../../utils/wordHover';
import { useWordDetails } from '../../dictionary/useWordDetails';
import { hskLevelOf } from '../../utils/hsk';
import { useSavedWords } from '../../utils/useSavedWords';

const GAP = 8;
const MARGIN = 8;

/**
 * A small card with a word's pinyin and meaning, shown while the mouse rests
 * on a word. Clicking still opens the full popup.
 */
export const WordHoverCard: React.FC<{ disabled?: boolean }> = ({ disabled }) => {
  const hovered = useHoveredWord();

  // The card is placed for where the word was; scrolling moves the word.
  useEffect(() => {
    if (!hovered) return;
    window.addEventListener('scroll', clearHover, { passive: true, capture: true });
    return () => window.removeEventListener('scroll', clearHover, { capture: true });
  }, [hovered]);

  if (!hovered || disabled) return null;
  return <Card key={`${hovered.token.text}|${hovered.token.pinyin}`} hovered={hovered} />;
};

const Card: React.FC<{ hovered: HoveredWord }> = ({ hovered: { token, rect } }) => {
  const details = useWordDetails(token);
  const level = token.hskLevel ?? hskLevelOf(token.text);
  const isSaved = useSavedWords().has(token.text);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  // Above the word, or below it when there isn't room; kept on screen.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const left = Math.min(
      Math.max(rect.left + rect.width / 2 - width / 2, MARGIN),
      window.innerWidth - width - MARGIN,
    );
    const above = rect.top - GAP - height;
    const top = above >= MARGIN ? above : rect.bottom + GAP;
    setPos({ left, top });
  }, [rect, details.definitions.length, details.loading]);

  const defs = details.definitions.slice(0, 3);

  return (
    <div
      ref={ref}
      role="tooltip"
      data-testid="word-hover-card"
      style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: 0 }}
      className="fixed z-40 w-max max-w-72 pointer-events-none px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-lg text-left"
    >
      <div className="flex items-baseline gap-2">
        <span className="text-lg font-bold text-slate-900 dark:text-white font-chinese-sans">{token.text}</span>
        {token.pinyin && token.pinyin !== token.text && (
          <span className="text-sm text-amber-600 dark:text-amber-400 font-sans">{token.pinyin}</span>
        )}
        {(level || isSaved) && (
          <span className="ml-auto pl-2 text-[10px] font-semibold text-slate-400 font-sans whitespace-nowrap">
            {[level, isSaved && '已在生词本'].filter(Boolean).join(' · ')}
          </span>
        )}
      </div>
      {defs.length > 0 ? (
        <ul className="mt-1 space-y-0.5 text-sm leading-snug text-slate-600 dark:text-slate-300 font-sans">
          {defs.map((d, i) => <li key={i}>{d}</li>)}
        </ul>
      ) : (
        <p className="mt-1 text-xs text-slate-400 font-chinese-sans">{details.loading ? '查询中…' : '暂无词典释义'}</p>
      )}
    </div>
  );
};
