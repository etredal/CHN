import React, { createContext, useContext, useState, useRef, useEffect, useCallback } from 'react';
import type { Sentence } from '../types';
import { useSettings } from './SettingsContext';
import { speechService } from '../utils/speech';
import { stopAudioClip } from '../utils/audioClip';
import { buildWordTimeline, sentenceIndexAt, wordAt } from '../utils/wordTimeline';
import type { ActiveWord, WordTimeline } from '../utils/wordTimeline';
import { getSavedTime, saveTime, clearTime } from '../utils/readingProgress';
import { toPlaybackRate } from '../utils/rate';

interface AudioPlayerContextType {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  activeSentenceId: string | null;
  activeSentence: Sentence | null;
  /** The word currently being spoken, for karaoke-style highlighting. */
  activeWord: ActiveWord | null;
  isLoopingSentence: boolean;
  hasAudioSource: boolean;
  /** URL of the loaded story's recording, if it has one. */
  audioUrl: string | null;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  /**
   * Pause once playback reaches `time` (seconds), e.g. the end of a word or
   * a page; null cancels. Pausing by hand also cancels it.
   */
  stopAt: (time: number | null) => void;
  seekTo: (timeSeconds: number) => void;
  seekToSentence: (sentence: Sentence) => void;
  /** Whether `sentenceId` is part of the loaded story (titles and headings aren't). */
  isStorySentence: (sentenceId: string) => boolean;
  /** Start playing from a word in the story. */
  playFrom: (sentence: Sentence, tokenIndex: number) => void;
  nextSentence: () => void;
  prevSentence: () => void;
  toggleLoopSentence: () => void;
  /**
   * Load a story's recording and sentences, resuming where the reader left
   * off. Opening the story that is already loaded leaves playback alone.
   */
  loadStoryAudio: (audioUrl?: string, storySentences?: Sentence[]) => void;
  playSentenceSpeech: (sentence: Sentence) => void;
}

const AudioPlayerContext = createContext<AudioPlayerContextType | undefined>(undefined);

export const AudioPlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { settings } = useSettings();
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [activeSentenceId, setActiveSentenceId] = useState<string | null>(null);
  const [isLoopingSentence, setIsLoopingSentence] = useState(false);
  const [sentences, setSentences] = useState<Sentence[]>([]);
  const [hasAudioSource, setHasAudioSource] = useState(false);
  // The same, readable at once by handlers registered before the next render.
  const hasAudioSourceRef = useRef(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [activeWord, setActiveWord] = useState<ActiveWord | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const currentSentenceRef = useRef<Sentence | null>(null);
  const timelineRef = useRef<WordTimeline>({ words: [], sentenceStarts: [] });
  const activeWordRef = useRef<ActiveWord | null>(null);
  /** A seek waiting for the recording to be ready (see whenReady). */
  const pendingSeekRef = useRef<(() => void) | null>(null);
  /** See stopAt. */
  const stopAtRef = useRef<number | null>(null);
  const stopAt = useCallback((time: number | null) => {
    stopAtRef.current = time;
  }, []);
  /** Pause if playback has reached the stop point, landing exactly on it. */
  const checkStop = (audio: HTMLAudioElement): boolean => {
    const stop = stopAtRef.current;
    if (stop === null || audio.paused || audio.currentTime < stop) return false;
    stopAtRef.current = null;
    audio.pause();
    // Frames can come late (a busy or background tab): don't leave it
    // part-way into the next word.
    audio.currentTime = stop;
    return true;
  };

  // Update playback speed whenever settings change
  useEffect(() => {
    if (audioRef.current) {
      // Loading a new story resets playbackRate to the default rate, so set both.
      audioRef.current.defaultPlaybackRate = toPlaybackRate(settings.playbackSpeed);
      audioRef.current.playbackRate = toPlaybackRate(settings.playbackSpeed);
    }
  }, [settings.playbackSpeed]);

  const loadStoryAudio = useCallback((audioUrl?: string, storySentences: Sentence[] = []) => {
    // Coming back to the story that's playing (e.g. from the library):
    // keep going rather than rewinding.
    if (audioUrl && audioRef.current?.getAttribute('src') === audioUrl) {
      setSentences(storySentences);
      timelineRef.current = buildWordTimeline(storySentences);
      return;
    }

    setSentences(storySentences);
    const timeline = buildWordTimeline(storySentences);
    timelineRef.current = timeline;
    activeWordRef.current = null;
    setActiveWord(null);
    // Resume where the reader left off.
    const resumeAt = audioUrl ? getSavedTime(audioUrl) : 0;
    const resumeIdx = Math.max(0, sentenceIndexAt(timeline, resumeAt));
    const startSentence = storySentences[resumeIdx] ?? null;
    setActiveSentenceId(startSentence?.id ?? null);
    currentSentenceRef.current = startSentence;

    hasAudioSourceRef.current = !!audioUrl;
    setHasAudioSource(!!audioUrl);
    setAudioUrl(audioUrl || null);

    speechService.stop();
    if (audioRef.current) {
      audioRef.current.pause();
      if (audioUrl) {
        audioRef.current.src = audioUrl;
        audioRef.current.load();
      } else {
        audioRef.current.removeAttribute('src');
      }
      audioRef.current.currentTime = 0;
      setCurrentTime(resumeAt);
      setIsPlaying(false);
      if (resumeAt > 0) {
        const audio = audioRef.current;
        audio.addEventListener('loadedmetadata', () => {
          if (audio.getAttribute('src') === audioUrl) audio.currentTime = resumeAt;
        }, { once: true });
      }
    }
  }, []);

  // Work out which sentence and word are being spoken at `time`, and only
  // touch React state when either actually changes.
  const syncToTime = useCallback((time: number) => {
    const timeline = timelineRef.current;
    const sIdx = sentenceIndexAt(timeline, time);
    const sentence = sIdx >= 0 ? sentences[sIdx] : null;
    if (sentence && sentence.id !== currentSentenceRef.current?.id) {
      currentSentenceRef.current = sentence;
      setActiveSentenceId(sentence.id);
      if (settings.autoScroll) {
        document.getElementById(`sentence-${sentence.id}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }

    const word = wordAt(timeline, sentences, time);
    const prev = activeWordRef.current;
    if (word?.sentenceId !== prev?.sentenceId || word?.tokenIndex !== prev?.tokenIndex) {
      activeWordRef.current = word;
      setActiveWord(word);
    }
  }, [sentences, settings.autoScroll]);

  // While playing, follow the audio every animation frame. The media
  // 'timeupdate' event only fires ~4 times a second, which makes word
  // highlighting visibly lag and stutter.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !isPlaying) return;
    let frame = 0;
    const tick = () => {
      const cur = currentSentenceRef.current;
      if (isLoopingSentence && cur && audio.currentTime >= cur.endTime) {
        audio.currentTime = cur.startTime;
      }
      checkStop(audio);
      syncToTime(audio.currentTime);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isPlaying, isLoopingSentence, syncToTime]);

  // Attach audio event listeners when the <audio> element is ready
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    // Drives the progress bar; word/sentence tracking runs per frame above.
    // Remember the position every few seconds while playing, and on pause.
    let lastSaved = 0;
    const remember = () => {
      const src = audio.getAttribute('src');
      if (src && audio.readyState >= HTMLMediaElement.HAVE_METADATA) saveTime(src, audio.currentTime, audio.duration);
    };
    const onTimeUpdate = () => {
      if (checkStop(audio)) syncToTime(audio.currentTime);
      setCurrentTime(audio.currentTime);
      if (!audio.paused && Date.now() - lastSaved > 3000) {
        lastSaved = Date.now();
        remember();
      }
    };
    // Keep highlighting right after a seek while paused.
    const onSeeked = () => {
      // A newer seek is already under way (e.g. two quick key presses):
      // this one's position is out of date, so don't jump the highlight back.
      if (audio.seeking || pendingSeekRef.current) return;
      syncToTime(audio.currentTime);
      if (audio.paused) remember();
    };
    const onLoadedMetadata = () => setDuration(audio.duration || 0);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => {
      setIsPlaying(false);
      remember();
    };
    const onEnded = () => {
      // Finished: next time start from the beginning.
      const src = audio.getAttribute('src');
      if (src) clearTime(src);
      setIsPlaying(false);
      setActiveSentenceId(null);
      currentSentenceRef.current = null;
      activeWordRef.current = null;
      setActiveWord(null);
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('seeked', onSeeked);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('seeked', onSeeked);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
    };
  }, [syncToTime]);

  const pause = useCallback(() => {
    stopAtRef.current = null;
    speechService.stop();
    if (audioRef.current) {
      audioRef.current.pause();
    }
    speechService.stop();
    setIsPlaying(false);
  }, []);

  // Seek once the recording's metadata has loaded. Only the latest request is kept, so
  // clicking around before the file has loaded doesn't stack up seeks.
  const whenReady = useCallback((action: () => void) => {
    const audio = audioRef.current;
    if (!audio) return;
    if (pendingSeekRef.current) {
      audio.removeEventListener('loadedmetadata', pendingSeekRef.current);
      pendingSeekRef.current = null;
    }
    // Seeking only needs the recording's metadata (its length).
    if (audio.readyState >= HTMLMediaElement.HAVE_METADATA) {
      action();
      return;
    }
    const onCanPlay = () => {
      pendingSeekRef.current = null;
      action();
    };
    pendingSeekRef.current = onCanPlay;
    audio.addEventListener('loadedmetadata', onCanPlay, { once: true });
  }, []);

  // Point the looped/active sentence at whatever is playing at `time`, so a
  // manual seek isn't immediately undone by the sentence loop.
  const followSentenceAt = useCallback((time: number) => {
    const sIdx = sentenceIndexAt(timelineRef.current, time);
    const sentence = sIdx >= 0 ? sentences[sIdx] : null;
    if (sentence && sentence.id !== currentSentenceRef.current?.id) {
      currentSentenceRef.current = sentence;
      setActiveSentenceId(sentence.id);
      if (settings.autoScroll) {
        document.getElementById(`sentence-${sentence.id}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [sentences, settings.autoScroll]);

  const seekTo = useCallback((timeSeconds: number) => {
    if (!audioRef.current || !hasAudioSourceRef.current) return;
    followSentenceAt(timeSeconds);
    setCurrentTime(timeSeconds);
    // Highlight the word there now: until the reader first presses play,
    // many browsers (phones, Safari) haven't loaded the recording, and the
    // seek below waits for it.
    syncToTime(timeSeconds);
    whenReady(() => {
      audioRef.current!.currentTime = timeSeconds;
    });
  }, [followSentenceAt, syncToTime, whenReady]);

  const playSentenceSpeech = useCallback((sentence: Sentence) => {
    setActiveSentenceId(sentence.id);
    currentSentenceRef.current = sentence;
    setIsPlaying(true);
    speechService.speak(sentence.cn, {
      rate: toPlaybackRate(settings.playbackSpeed),
      onEnd: () => {
        setIsPlaying(false);
      },
    });
  }, [settings.playbackSpeed]);

  const play = useCallback(() => {
    if (audioRef.current && hasAudioSourceRef.current) {
      stopAudioClip();
      audioRef.current.play().catch(e => console.warn('Audio play prevented', e));
    } else if (currentSentenceRef.current) {
      // No recording: read the current sentence with the device's voice.
      playSentenceSpeech(currentSentenceRef.current);
    }
  }, [playSentenceSpeech]);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      pause();
    } else {
      play();
    }
  }, [isPlaying, play, pause]);

  const seekToSentence = useCallback((sentence: Sentence) => {
    setActiveSentenceId(sentence.id);
    currentSentenceRef.current = sentence;
    if (audioRef.current && hasAudioSourceRef.current) {
      stopAudioClip();
      setCurrentTime(sentence.startTime);
      whenReady(() => {
        audioRef.current!.currentTime = sentence.startTime;
        audioRef.current!.play().catch(console.warn);
      });
    } else {
      // Fallback to on-device Web Speech API for this sentence
      playSentenceSpeech(sentence);
    }
  }, [whenReady, playSentenceSpeech]);

  const isStorySentence = useCallback(
    (sentenceId: string) => sentences.some(s => s.id === sentenceId),
    [sentences],
  );

  const playFrom = useCallback((sentence: Sentence, tokenIndex: number) => {
    if (!audioRef.current || !hasAudioSourceRef.current) {
      // No recording: the device voice can only read whole sentences.
      playSentenceSpeech(sentence);
      return;
    }
    // The word's measured onset, else where the timeline places it, else the
    // start of its sentence.
    const sIdx = sentences.findIndex(s => s.id === sentence.id);
    const timed = timelineRef.current.words.find(w => w.sentenceIndex === sIdx && w.tokenIndex === tokenIndex);
    const time = sentence.tokens[tokenIndex]?.startTime ?? timed?.start ?? sentence.startTime;

    stopAudioClip();
    currentSentenceRef.current = sentence;
    setActiveSentenceId(sentence.id);
    setCurrentTime(time);
    whenReady(() => {
      audioRef.current!.currentTime = time;
      audioRef.current!.play().catch(console.warn);
    });
  }, [sentences, whenReady, playSentenceSpeech]);

  const nextSentence = useCallback(() => {
    if (!sentences.length) return;
    const currentIndex = sentences.findIndex(s => s.id === activeSentenceId);
    if (currentIndex >= 0 && currentIndex < sentences.length - 1) {
      seekToSentence(sentences[currentIndex + 1]);
    }
  }, [sentences, activeSentenceId, seekToSentence]);

  const prevSentence = useCallback(() => {
    if (!sentences.length) return;
    const currentIndex = sentences.findIndex(s => s.id === activeSentenceId);
    if (currentIndex > 0) {
      seekToSentence(sentences[currentIndex - 1]);
    }
  }, [sentences, activeSentenceId, seekToSentence]);

  const toggleLoopSentence = useCallback(() => {
    setIsLoopingSentence(prev => !prev);
  }, []);

  const activeSentence = sentences.find(s => s.id === activeSentenceId) || null;

  return (
    <AudioPlayerContext.Provider
      value={{
        isPlaying,
        currentTime,
        duration,
        activeSentenceId,
        activeSentence,
        activeWord,
        isLoopingSentence,
        hasAudioSource,
        audioUrl,
        play,
        pause,
        togglePlay,
        stopAt,
        seekTo,
        seekToSentence,
        isStorySentence,
        playFrom,
        nextSentence,
        prevSentence,
        toggleLoopSentence,
        loadStoryAudio,
        playSentenceSpeech,
      }}
    >
      {/* Hidden audio element used by the player */}
      <audio ref={audioRef} style={{ display: 'none' }} data-testid="audio-player" />
      {children}
    </AudioPlayerContext.Provider>
  );
};

export const useAudioPlayer = (): AudioPlayerContextType => {
  const context = useContext(AudioPlayerContext);
  if (!context) {
    throw new Error('useAudioPlayer must be used within an AudioPlayerProvider');
  }
  return context;
};