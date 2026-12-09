// Which word the mouse is resting on, so that word can show its gloss.
//
// A tiny store rather than React state: each word subscribes to "is it me?",
// so hovering one word re-renders only the words that start or stop showing.

import { useSyncExternalStore } from 'react';
import type { WordToken } from '../types';

/** Rest the mouse this long before the gloss appears, so sweeping across text doesn't flash glosses. */
const SHOW_DELAY_MS = 250;

let current: WordToken | null = null;
let timer = 0;
const listeners = new Set<() => void>();

function set(next: WordToken | null) {
  if (next === current) return;
  current = next;
  listeners.forEach(l => l());
}

/** The mouse came to rest on `token`. */
export function hoverWord(token: WordToken): void {
  clearTimeout(timer);
  timer = window.setTimeout(() => set(token), SHOW_DELAY_MS);
}

/** The mouse left the word (or it was clicked, or the page scrolled). */
export function clearHover(): void {
  clearTimeout(timer);
  set(null);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  // The gloss is placed over the word; once the page scrolls, let it go.
  if (listeners.size === 1) window.addEventListener('scroll', clearHover, { passive: true, capture: true });
  return () => {
    listeners.delete(l);
    if (listeners.size === 0) window.removeEventListener('scroll', clearHover, { capture: true });
  };
};

/** Whether the mouse is resting on this very token. */
export function useIsHovered(token: WordToken): boolean {
  return useSyncExternalStore(subscribe, () => current === token);
}
