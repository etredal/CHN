/**
 * Speeds are shown on a scale where 1x is comfortable listening for a
 * learner, which is 0.6 of the recordings' natural speed. Every place that
 * plays sound (story audio, word recordings, the device voice) converts the
 * shown speed with `toPlaybackRate`.
 */
export const BASE_RATE = 0.6;

/** The speeds offered, on the shown scale. */
export const SPEEDS = [0.75, 0.85, 1, 1.25, 1.5];

/** The rate to play audio at for a speed on the shown scale (1x = BASE_RATE). */
export const toPlaybackRate = (speed = 1): number => speed * BASE_RATE;

/** The next speed in the cycle (a saved speed not in the list starts over). */
export const nextSpeed = (speed: number): number => SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
