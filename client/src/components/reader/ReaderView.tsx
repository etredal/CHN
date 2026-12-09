import React, { useState, useEffect, useRef } from 'react';
import type { LongStory, WordToken, Sentence } from '../../types';
import { WordDrawer } from './WordDrawer';
import { GrammarTab } from './GrammarTab';
import { QuizTab } from './QuizTab';
import { PictureBook } from './PictureBook';
import { useAudioPlayer } from '../../context/AudioPlayerContext';
import { useSettings, usePinyinVisible } from '../../context/SettingsContext';
import {
  ArrowLeft,
  HelpCircle,
  FileText,
  Sparkles,
  Settings2,
  Bookmark,
  Eye,
  EyeOff,
} from 'lucide-react';
import { ChineseText } from '../common/ChineseText';
import { PinyinToggle } from '../common/PinyinToggle';
import { pronounceWord, wordAudioSources } from '../../utils/pronounce';
import { SPEEDS } from '../../utils/rate';

interface ReaderViewProps {
  story: LongStory;
  onBack: () => void;
}

export const ReaderView: React.FC<ReaderViewProps> = ({ story, onBack }) => {
  const { loadStoryAudio, play, pause, togglePlay, playFrom, isStorySentence, isPlaying } = useAudioPlayer();
  const showPinyin = usePinyinVisible();
  const { settings, setPinyinMode, toggleShowEnglish, setTheme, setHskMarks, setPlaybackSpeed } = useSettings();

  const [activeTab, setActiveTabState] = useState<'text' | 'grammar' | 'quiz' | 'vocab'>('text');
  // Each tab keeps its own scroll position, so going to the quiz and back
  // returns to the same place in the text.
  const tabScroll = useRef<Record<string, number>>({});
  const setActiveTab = (tab: typeof activeTab) => {
    if (tab === activeTab) return;
    tabScroll.current[activeTab] = window.scrollY;
    setActiveTabState(tab);
    requestAnimationFrame(() => window.scrollTo({ top: tabScroll.current[tab] ?? 0, behavior: 'auto' }));
  };
  const [selectedWord, setSelectedWord] = useState<WordToken | null>(null);
  const [selectedSentence, setSelectedSentence] = useState<Sentence | null>(null);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const settingsMenuRef = useRef<HTMLDivElement>(null);

  // Close the settings popover on a click outside it or Escape.
  useEffect(() => {
    if (!showSettingsMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!settingsMenuRef.current?.contains(e.target as Node)) setShowSettingsMenu(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowSettingsMenu(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [showSettingsMenu]);

  // Space plays/pauses the story, unless focus is on something that uses it.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || selectedWord) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (e.code !== 'Space' || e.repeat) return;
      // The picture book handles Space itself (it stops at the end of a page).
      if (activeTab === 'text') return;
      if (el?.closest('button, [role="button"]')) return;
      e.preventDefault();
      togglePlay();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, selectedWord, activeTab]);

  // Collect all sentences from all sections for audio player
  useEffect(() => {
    const allSentences = story.sections.flatMap(sec =>
      sec.paragraphs.flatMap(p => p.sentences)
    );
    loadStoryAudio(story.audioUrl, allSentences);
  }, [story, loadStoryAudio]);

  // Whether the story was playing when the word popup opened, so closing the
  // popup carries on from the same place.
  const resumeOnClose = useRef(false);

  const handleWordClick = (token: WordToken, sentenceContext?: Sentence) => {
    // Looking a word up shouldn't talk over it: pause the story and leave the
    // playback position where it is.
    if (!selectedWord) resumeOnClose.current = isPlaying;
    pause();
    // Say the word straight away. Started here, inside the tap, so phones
    // that only allow audio from a user gesture still play it.
    pronounceWord(token.text, wordAudioSources(token.text, story.wordAudio));
    setSelectedWord(token);
    setSelectedSentence(sentenceContext || null);
  };

  // The tapped word's place in the story, if it is in the story text (not a
  // title, heading or the vocabulary list).
  const tokenIndex = selectedWord && selectedSentence ? selectedSentence.tokens.indexOf(selectedWord) : -1;
  const playFromHere = selectedSentence && tokenIndex >= 0 && isStorySentence(selectedSentence.id)
    ? () => playFrom(selectedSentence, tokenIndex)
    : undefined;

  return (
    <div className="min-h-screen pb-32 transition-colors duration-200">
      {/* Top sticky navigation */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 transition-colors">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <button
            onClick={onBack}
            aria-label="返回文库"
            className="flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white p-1 rounded-lg"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">返回文库</span>
          </button>

          {/* Center Title */}
          <div className="text-center truncate px-4">
            <h1 className="text-base font-bold text-slate-900 dark:text-white truncate font-chinese-sans">
              {story.title.cn}
            </h1>
            <span className="text-xs text-slate-400 font-sans">{story.level}</span>
          </div>

          {/* Quick Reader Settings Trigger */}
          <div ref={settingsMenuRef} className="relative flex items-center gap-1">
            <PinyinToggle />
            <button
              onClick={() => setShowSettingsMenu(!showSettingsMenu)}
              aria-expanded={showSettingsMenu}
              aria-label="Reading settings"
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
              title="Reading Settings"
            >
              <Settings2 className="w-5 h-5" />
            </button>

            {/* Settings Popover Dropdown */}
            {showSettingsMenu && (
              <div className="absolute right-0 top-full mt-2 w-64 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 text-sm space-y-4 animate-in fade-in zoom-in-95 duration-150">
                {/* Pinyin Mode */}
                <div>
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">Pinyin</span>
                  <div className="grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                    <button
                      onClick={() => setPinyinMode('off')}
                      className={`py-1 text-xs rounded-lg font-medium transition-all ${
                        settings.pinyinMode === 'off' ? 'bg-white dark:bg-slate-700 shadow-xs text-amber-600 dark:text-amber-400' : 'text-slate-500'
                      }`}
                    >
                      Hide
                    </button>
                    <button
                      onClick={() => setPinyinMode('below')}
                      className={`py-1 text-xs rounded-lg font-medium transition-all ${
                        settings.pinyinMode === 'below' ? 'bg-white dark:bg-slate-700 shadow-xs text-amber-600 dark:text-amber-400' : 'text-slate-500'
                      }`}
                    >
                      Show
                    </button>
                  </div>
                </div>

                {/* English Global Toggle */}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">English translation</span>
                  <button
                    onClick={toggleShowEnglish}
                    className={`p-1.5 rounded-lg border flex items-center gap-1 text-xs font-medium ${
                      settings.showEnglish
                        ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/40 dark:text-amber-300'
                        : 'text-slate-500 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {settings.showEnglish ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{settings.showEnglish ? 'Shown' : 'Hidden'}</span>
                  </button>
                </div>

                {/* HSK 5–6 word marks */}
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Mark HSK 5–6 words</span>
                  <button
                    onClick={() => setHskMarks(!settings.hskMarks)}
                    aria-pressed={settings.hskMarks}
                    className={`p-1.5 rounded-lg border flex items-center gap-1 text-xs font-medium ${
                      settings.hskMarks
                        ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/40 dark:text-amber-300'
                        : 'text-slate-500 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {settings.hskMarks ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{settings.hskMarks ? 'Shown' : 'Hidden'}</span>
                  </button>
                </div>

                {/* Reading speed (1x is 0.6 of the recording, see utils/rate.ts) */}
                <div>
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">Reading speed</span>
                  <div className="flex items-center justify-between gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                    {SPEEDS.map(speed => (
                      <button
                        key={speed}
                        onClick={() => setPlaybackSpeed(speed)}
                        aria-pressed={settings.playbackSpeed === speed}
                        className={`flex-1 py-1 text-xs rounded-lg font-medium tabular-nums ${
                          settings.playbackSpeed === speed ? 'bg-white dark:bg-slate-700 text-amber-600 dark:text-amber-400 shadow-xs' : 'text-slate-500'
                        }`}
                      >
                        {speed}x
                      </button>
                    ))}
                  </div>
                </div>

                {/* Theme Selector */}
                <div>
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">Theme</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={() => setTheme('light')}
                      className={`py-1.5 rounded-xl text-xs font-medium border ${
                        settings.theme === 'light' ? 'border-amber-500 bg-slate-100 font-bold' : 'border-slate-200'
                      }`}
                    >
                      Light
                    </button>
                    <button
                      onClick={() => setTheme('sepia')}
                      className={`py-1.5 rounded-xl text-xs font-medium border bg-[#fbf0d9] text-[#5f4b32] ${
                        settings.theme === 'sepia' ? 'border-amber-600 font-bold' : 'border-[#eed9b3]'
                      }`}
                    >
                      Sepia
                    </button>
                    <button
                      onClick={() => setTheme('dark')}
                      className={`py-1.5 rounded-xl text-xs font-medium border bg-slate-800 text-slate-100 ${
                        settings.theme === 'dark' ? 'border-amber-400 font-bold' : 'border-slate-700'
                      }`}
                    >
                      Dark
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Tab switch bar */}
        <div className="max-w-4xl mx-auto px-2 sm:px-4 flex items-center justify-start sm:justify-center gap-1 sm:gap-2 overflow-x-auto border-t border-slate-100 dark:border-slate-800 py-1.5">
          <button
            onClick={() => setActiveTab('text')}
            className={`flex items-center gap-1.5 px-2 sm:px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'text'
                ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200 font-bold'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5 hidden sm:block" />
            <span>正文</span>
          </button>

          <button
            onClick={() => setActiveTab('grammar')}
            className={`flex items-center gap-1.5 px-2 sm:px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'grammar'
                ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200 font-bold'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 hidden sm:block" />
            <span>语法点 ({story.grammarNotes.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('quiz')}
            className={`flex items-center gap-1.5 px-2 sm:px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'quiz'
                ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200 font-bold'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5 hidden sm:block" />
            <span>随堂测验 ({story.quiz.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('vocab')}
            className={`flex items-center gap-1.5 px-2 sm:px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-all ${
              activeTab === 'vocab'
                ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200 font-bold'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5 hidden sm:block" />
            <span>重点生词 ({story.targetVocabulary.length})</span>
          </button>
        </div>
      </header>

      {/* Main Canvas */}
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
        {/* Every tab stays mounted (hidden when not shown), so quiz answers and
            the place in the text survive a look at another tab. */}
        <PictureBook
          story={story}
          hidden={activeTab !== 'text'}
          keysDisabled={!!selectedWord}
          onWordClick={handleWordClick}
        />

        {/* Tab 2: Grammar Notes */}
        <div hidden={activeTab !== 'grammar'}>
          <GrammarTab notes={story.grammarNotes} />
        </div>

        {/* Tab 3: Comprehension Quiz */}
        <div hidden={activeTab !== 'quiz'}>
          <QuizTab quiz={story.quiz} />
        </div>

        {/* Tab 4: Target Vocabulary List */}
        <div hidden={activeTab !== 'vocab'}>
          <div className="space-y-4 max-w-3xl mx-auto py-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white font-sans border-b border-slate-200 dark:border-slate-800 pb-3">
              <ChineseText pinyin={false} text={`本课重点考纲词汇 (${story.targetVocabulary.length} 词)`} en={`Key exam vocabulary in this lesson (${story.targetVocabulary.length} words)`} />
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {story.targetVocabulary.map((v, idx) => (
                <div
                  key={idx}
                  onClick={() => handleWordClick({
                    text: v.word,
                    pinyin: v.pinyin,
                    tone: v.tone,
                    definitions: v.definitions,
                    hskLevel: v.hsk,
                  }, v.exampleSentence && {
                    // The word's example, shown in the popup as 语境例句.
                    id: `example-${idx}`,
                    ...v.exampleSentence,
                    startTime: 0,
                    endTime: 0,
                    tokens: [],
                  })}
                  className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-400 cursor-pointer transition-all shadow-xs"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xl font-bold text-slate-900 dark:text-white font-chinese-sans">
                      {v.word}
                    </span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                      {v.hsk}
                    </span>
                  </div>
                  {showPinyin && (
                    <span className="text-xs text-amber-600 dark:text-amber-400 font-medium block mb-2 font-sans">
                      {v.pinyin}
                    </span>
                  )}
                  {v.exampleSentence && (
                    <p data-testid="key-word-example" className="mt-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400 font-chinese-sans line-clamp-2">
                      {v.exampleSentence.cn}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>

      {/* Word Inspector Drawer */}
      <WordDrawer
        token={selectedWord}
        sentenceContext={selectedSentence}
        wordAudio={story.wordAudio}
        onPlayFromHere={playFromHere && (() => {
          resumeOnClose.current = false;
          playFromHere();
        })}
        onClose={() => {
          setSelectedWord(null);
          setSelectedSentence(null);
          if (resumeOnClose.current) play();
          resumeOnClose.current = false;
        }}
      />

    </div>
  );
};
