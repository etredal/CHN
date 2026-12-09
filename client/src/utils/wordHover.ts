// Which word the mouse is resting on, for the hover definition card.
//
// A tiny store rather than React state, so hovering one word doesn't
// re-render every other word on the page.

import { useSyncExternalStore } from 'react';
import type { WordToken } from '../types';

export interface HoveredWord {
  token: WordToken;
  /** The word's box on screen, to place the card next to it. */
  rect: DOMRect;
}

/** Rest the mouse this long before the card appears, so sweeping across text doesn't flash cards. */
const SHOW_DELAY_MS = 250;

let current: HoveredWord | null = null;
let timer = 0;
const listeners = new Set<() => void>();

function set(next: HoveredWord | null) {
  if (next === current) return;
  current = next;
  listeners.forEach(l => l());
}

/** The mouse came to rest on `el`, showing `token`. */
export function hoverWord(token: WordToken, el: HTMLElement): void {
  clearTimeout(timer);
  timer = window.setTimeout(() => set({ token, rect: el.getBoundingClientRect() }), SHOW_DELAY_MS);
}

/** The mouse left the word (or it was clicked, or the page scrolled). */
export function clearHover(): void {
  clearTimeout(timer);
  set(null);
}

export function useHoveredWord(): HoveredWord | null {
  return useSyncExternalStore(
    l => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
