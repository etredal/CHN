import React, { useRef } from 'react';
import type { WordToken as IWordToken } from '../../types';
import { usePinyinVisible, useSettings } from '../../context/SettingsContext';
import { hskLevelOf } from '../../utils/hsk';
import { isPunctuation } from '../../utils/punctuation';
import { useSavedWords } from '../../utils/useSavedWords';
import { hoverWord, clearHover, useIsHovered } from '../../utils/wordHover';
import { GlossBubble } from './WordGloss';

interface WordTokenProps {
  token: IWordToken;
  onClick: (token: IWordToken) => void;
  /** Press and hold (mouse or touch). Holding doesn't also count as a click. */
  onLongPress?: (token: IWordToken) => void;
  highlight?: boolean;
  /** Leave out the pinyin, even if it's turned on (something else shows it). */
  noPinyin?: boolean;
  /** Show the word's pinyin and meaning over it (↑ held in the picture book). */
  gloss?: boolean;
}

const LONG_PRESS_MS = 450;
/** A finger that moves this far is scrolling, not holding. */
const MOVE_TOLERANCE_PX = 10;

export const WordToken: React.FC<WordTokenProps> = ({ token, onClick, onLongPress, highlight, noPinyin, gloss }) => {
  const showPinyin = usePinyinVisible() && !noPinyin;
  const savedWords = useSavedWords();
  const { settings } = useSettings();
  const pressTimer = useRef(0);
  const pressStart = useRef<{ x: number; y: number } | null>(null);
  const longPressed = useRef(false);
  const hovered = useIsHovered(token);

  if (isPunctuation(token.text)) {
    return <span className="select-none">{token.text}</span>;
  }

  const isTarget = token.isTargetWord;
  // Words in the vocabulary list are marked wherever they appear.
  const isSaved = savedWords.has(token.text);
  // HSK 5 and HSK 6 words get a coloured underline (reading settings can turn it off).
  const level = settings.hskMarks ? (token.hskLevel ?? hskLevelOf(token.text)) : undefined;
  const hskClass = level === 'HSK 5' ? ' hsk-5' : level === 'HSK 6' ? ' hsk-6' : '';

  const renderContent = () => {
    if (showPinyin && token.pinyin && token.pinyin !== token.text) {
      // Pinyin is one syllable per character, space separated: annotate each
      // character so syllables sit over their own character.
      const chars = Array.from(token.text);
      const syllables = token.pinyin.split(' ');
      const pairs: [string, string][] = chars.length === syllables.length
        ? chars.map((c, i) => [c, syllables[i]])
        : [[token.text, token.pinyin]];
      return (
        <>
          {pairs.map(([text, py], i) => (
            py === text ? text : (
              <ruby key={i}>
                {text}
                <rt>{py}</rt>
              </ruby>
            )
          ))}
        </>
      );
    }

    return token.text;
  };

  const cancelPress = () => {
    clearTimeout(pressTimer.current);
    pressStart.current = null;
  };

  const pressHandlers = onLongPress ? {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      longPressed.current = false;
      pressStart.current = { x: e.clientX, y: e.clientY };
      clearTimeout(pressTimer.current);
      pressTimer.current = window.setTimeout(() => {
        pressStart.current = null;
        longPressed.current = true;
        navigator.vibrate?.(15);
        onLongPress(token);
      }, LONG_PRESS_MS);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const start = pressStart.current;
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > MOVE_TOLERANCE_PX) cancelPress();
    },
    onPointerUp: cancelPress,
    onPointerCancel: cancelPress,
    // Stop the phone's long-press menu from opening over the text.
    onContextMenu: (e: React.MouseEvent) => {
      if (longPressed.current || pressStart.current) e.preventDefault();
    },
  } : {};

  const word = (
    <span
        {...pressHandlers}
        data-word={token.text}
        // Resting the mouse on a word shows its pinyin and meaning, like ↑.
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') hoverWord(token);
        }}
        onPointerLeave={() => {
          cancelPress();
          clearHover();
        }}
        onClick={(e) => {
          e.stopPropagation();
          clearHover();
          if (longPressed.current) {
            longPressed.current = false;
            return;
          }
          onClick(token);
        }}
        className={`word-token${isTarget ? ' is-target' : ''}${hskClass}${isSaved ? ' is-saved' : ''}${highlight ? ' is-spoken' : ''}${onLongPress ? ' can-hold' : ''}`}
      >
      {renderContent()}
    </span>
  );

  if (!gloss && !hovered) return word;
  // The bubble sits over the word without taking room, so nothing moves.
  return (
    <span className="relative">
      <GlossBubble token={token} />
      {word}
    </span>
  );
};
