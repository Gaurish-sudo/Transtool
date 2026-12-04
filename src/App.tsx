import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  FileAudio,
  FileText,
  History,
  Loader2,
  Mic,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import {AudioRecorder, type CapturedAudio} from './components/AudioRecorder';
import {AudioUploader} from './components/AudioUploader';
import {LanguageSelector} from './components/LanguageSelector';
import {
  FEATURED_LANGUAGE_CODES,
  LANGUAGES,
  SAMPLE_PHRASES,
  TTS_VOICES,
  type InputMode,
  type LanguageOption,
  type TranslationTone,
  type TtsVoiceId,
} from './data/languages';

interface TranslationOutput {
  transcript?: string;
  translatedText: string;
  transliteration: string;
  nuanceNote: string;
}

interface HistoryItem {
  id: string;
  mode: InputMode;
  sourceText: string;
  targetLanguage: LanguageOption;
  tone: TranslationTone;
  translatedText: string;
  transliteration: string;
  nuanceNote: string;
  createdAt: number;
}

const HISTORY_STORAGE_KEY = 'linguabridge_history_v1';

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(timestamp).toLocaleDateString();
}

export default function App() {
  const [inputMode, setInputMode] = useState<InputMode>('text');
  const [sourceText, setSourceText] = useState('');
  const [targetLanguage, setTargetLanguage] = useState<LanguageOption>(LANGUAGES[0]);
  const [tone, setTone] = useState<TranslationTone>('natural');

  const [recordedAudio, setRecordedAudio] = useState<CapturedAudio | null>(null);
  const [uploadedAudio, setUploadedAudio] = useState<CapturedAudio | null>(null);
  const [detectedTranscript, setDetectedTranscript] = useState('');

  const [output, setOutput] = useState<TranslationOutput | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [loadingStage, setLoadingStage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);

  // TTS state
  const [ttsVoice, setTtsVoice] = useState<TtsVoiceId>('Kore');
  const [isGeneratingTts, setIsGeneratingTts] = useState(false);
  const [isPlayingTts, setIsPlayingTts] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const [cachedTts, setCachedTts] = useState<{
    cacheKey: string;
    audioUrl: string;
  } | null>(null);

  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [history, setHistory] = useState<HistoryItem[]>(() => {
    try {
      const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as HistoryItem[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  useEffect(() => {
    return () => {
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current = null;
      }
    };
  }, []);

  const stopTtsPlayback = useCallback(() => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current.currentTime = 0;
    }
    setIsPlayingTts(false);
  }, []);

  const appendHistory = useCallback(
    (
      mode: InputMode,
      englishText: string,
      lang: LanguageOption,
      selectedTone: TranslationTone,
      result: TranslationOutput,
    ) => {
      if (!result.translatedText.trim()) return;
      const entry: HistoryItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        mode,
        sourceText: englishText,
        targetLanguage: lang,
        tone: selectedTone,
        translatedText: result.translatedText,
        transliteration: result.transliteration,
        nuanceNote: result.nuanceNote,
        createdAt: Date.now(),
      };
      setHistory((prev) => [entry, ...prev].slice(0, 15));
    },
    [],
  );

  const translateText = useCallback(
    async (
      textToTranslate: string,
      lang: LanguageOption = targetLanguage,
      selectedTone: TranslationTone = tone,
      modeOverride: InputMode = inputMode,
    ) => {
      const trimmed = textToTranslate.trim();
      if (!trimmed) {
        setErrorMessage('Please enter some English text to translate.');
        return;
      }

      stopTtsPlayback();
      setTtsError(null);
      setErrorMessage(null);
      setIsTranslating(true);
      setLoadingStage(`Translating to ${lang.name}...`);

      try {
        const res = await fetch('/api/translate/text', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            text: trimmed,
            targetLanguage: lang.name,
            tone: selectedTone,
          }),
        });
        const data = (await res.json()) as TranslationOutput & {error?: string};
        if (!res.ok) {
          throw new Error(data.error || 'Translation request failed.');
        }
        setOutput(data);
        appendHistory(modeOverride, trimmed, lang, selectedTone, data);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to complete translation.',
        );
      } finally {
        setIsTranslating(false);
        setLoadingStage('');
      }
    },
    [appendHistory, inputMode, stopTtsPlayback, targetLanguage, tone],
  );

  const translateAudio = useCallback(
    async (
      audio: CapturedAudio,
      lang: LanguageOption = targetLanguage,
      selectedTone: TranslationTone = tone,
      modeSource: InputMode = inputMode,
    ) => {
      stopTtsPlayback();
      setTtsError(null);
      setErrorMessage(null);
      setIsTranslating(true);
      setLoadingStage(`Transcribing English audio & translating to ${lang.name}...`);

      try {
        const res = await fetch('/api/translate/audio', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            audioBase64: audio.base64,
            mimeType: audio.mimeType,
            targetLanguage: lang.name,
            tone: selectedTone,
          }),
        });
        const data = (await res.json()) as TranslationOutput & {error?: string};
        if (!res.ok) {
          throw new Error(data.error || 'Audio translation failed.');
        }
        const transcript = data.transcript || '';
        setDetectedTranscript(transcript);
        setOutput(data);
        appendHistory(modeSource, transcript || audio.label, lang, selectedTone, data);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to process audio file.',
        );
      } finally {
        setIsTranslating(false);
        setLoadingStage('');
      }
    },
    [appendHistory, inputMode, stopTtsPlayback, targetLanguage, tone],
  );

  function handlePrimaryTranslate() {
    if (inputMode === 'text') {
      void translateText(sourceText);
      return;
    }
    const activeAudio = inputMode === 'record' ? recordedAudio : uploadedAudio;
    if (detectedTranscript.trim()) {
      void translateText(detectedTranscript, targetLanguage, tone, inputMode);
      return;
    }
    if (activeAudio) {
      void translateAudio(activeAudio);
      return;
    }
    setErrorMessage(
      inputMode === 'record'
        ? 'Record English speech first, then click Translate.'
        : 'Upload an English audio file first, then click Translate.',
    );
  }

  function handleLanguageChange(nextLang: LanguageOption) {
    setTargetLanguage(nextLang);
    stopTtsPlayback();
    setTtsError(null);

    if (inputMode === 'text' && sourceText.trim()) {
      void translateText(sourceText, nextLang, tone, 'text');
    } else if (inputMode !== 'text' && detectedTranscript.trim()) {
      void translateText(detectedTranscript, nextLang, tone, inputMode);
    } else if (inputMode === 'record' && recordedAudio) {
      void translateAudio(recordedAudio, nextLang, tone, 'record');
    } else if (inputMode === 'upload' && uploadedAudio) {
      void translateAudio(uploadedAudio, nextLang, tone, 'upload');
    }
  }

  function handleToneChange(nextTone: TranslationTone) {
    setTone(nextTone);
    if (inputMode === 'text' && sourceText.trim() && output) {
      void translateText(sourceText, targetLanguage, nextTone, 'text');
    } else if (inputMode !== 'text' && detectedTranscript.trim() && output) {
      void translateText(detectedTranscript, targetLanguage, nextTone, inputMode);
    }
  }

  function handleClearWorkspace() {
    stopTtsPlayback();
    setSourceText('');
    setRecordedAudio(null);
    setUploadedAudio(null);
    setDetectedTranscript('');
    setOutput(null);
    setErrorMessage(null);
    setTtsError(null);
    setCachedTts(null);
    if (inputMode === 'text') {
      setTimeout(() => textareaRef.current?.focus(), 20);
    }
  }

  async function handlePasteText() {
    try {
      const clipboardText = await navigator.clipboard.readText();
      if (clipboardText) {
        setSourceText(clipboardText);
        setErrorMessage(null);
      }
    } catch {
      setErrorMessage('Clipboard access is blocked. Paste directly into the text box.');
    }
  }

  async function handleCopy(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
      }, 2000);
    } catch {
      setErrorMessage('Could not copy text to clipboard.');
    }
  }

  async function getOrFetchTtsUrl(): Promise<string | null> {
    if (!output?.translatedText.trim()) return null;
    const cacheKey = `${output.translatedText}::${targetLanguage.name}::${ttsVoice}`;
    if (cachedTts && cachedTts.cacheKey === cacheKey) {
      return cachedTts.audioUrl;
    }

    setIsGeneratingTts(true);
    setTtsError(null);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          text: output.translatedText,
          targetLanguage: targetLanguage.name,
          voiceName: ttsVoice,
        }),
      });
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Could not generate spoken audio.');
      }

      const audioUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
      setCachedTts({cacheKey, audioUrl});
      return audioUrl;
    } catch (err) {
      setTtsError(
        err instanceof Error ? err.message : 'Unable to generate spoken audio.',
      );
      return null;
    } finally {
      setIsGeneratingTts(false);
    }
  }

  async function handleListenToggle() {
    if (isPlayingTts) {
      stopTtsPlayback();
      return;
    }

    const audioUrl = await getOrFetchTtsUrl();
    if (!audioUrl) return;

    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
    }
    const audio = new Audio(audioUrl);
    audioPlayerRef.current = audio;

    audio.onended = () => setIsPlayingTts(false);
    audio.onerror = () => {
      setIsPlayingTts(false);
      setTtsError('Audio playback failed in this browser.');
    };

    try {
      await audio.play();
      setIsPlayingTts(true);
    } catch {
      setIsPlayingTts(false);
      setTtsError('Browser blocked audio playback. Click Listen again.');
    }
  }

  async function handleDownloadTts() {
    const audioUrl = await getOrFetchTtsUrl();
    if (!audioUrl) return;
    const link = document.createElement('a');
    link.href = audioUrl;
    const safeLang = targetLanguage.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.download = `translation-${safeLang}.wav`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function handleRestoreHistory(item: HistoryItem) {
    stopTtsPlayback();
    setInputMode('text');
    setSourceText(item.sourceText);
    setTargetLanguage(item.targetLanguage);
    setTone(item.tone);
    setDetectedTranscript('');
    setOutput({
      translatedText: item.translatedText,
      transliteration: item.transliteration,
      nuanceNote: item.nuanceNote,
    });
    setErrorMessage(null);
    setTtsError(null);
    window.scrollTo({top: 0, behavior: 'smooth'});
  }

  const featuredLanguages = useMemo(
    () => LANGUAGES.filter((l) => FEATURED_LANGUAGE_CODES.includes(l.code)),
    [],
  );

  const wordCount = countWords(sourceText);
  const charCount = sourceText.length;

  const canTranslate =
    inputMode === 'text'
      ? sourceText.trim().length > 0
      : inputMode === 'record'
        ? Boolean(recordedAudio || detectedTranscript.trim())
        : Boolean(uploadedAudio || detectedTranscript.trim());

  const currentTtsCacheKey = output
    ? `${output.translatedText}::${targetLanguage.name}::${ttsVoice}`
    : '';
  const hasReadyAudio = Boolean(cachedTts && cachedTts.cacheKey === currentTtsCacheKey);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-20 bg-[#F8FAFC]/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-[1200px] mx-auto px-6 lg:px-10 h-16 flex items-center justify-between gap-8">
          <a
            href="#translator"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            LinguaBridge
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#translator"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Translator
            </a>
            <a
              href="#languages"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Languages
            </a>
            <a
              href="#history"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              History
            </a>
          </nav>

          <button
            type="button"
            onClick={handleClearWorkspace}
            className="px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            New Translation
          </button>
        </div>
      </header>

      <main id="translator" className="flex-1 max-w-[1200px] w-full mx-auto px-6 lg:px-10 py-8 lg:py-10">
        {/* Compact Studio Intro */}
        <section className="mb-7">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 text-balance max-w-2xl">
            Convert English audio or text into any language
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-slate-600 max-w-2xl">
            Type English text, record from your microphone, or upload an audio clip for instant translation and spoken playback.
          </p>
        </section>

        {/* Language & Tone Toolbar */}
        <section
          aria-label="Language and translation settings"
          className="flex flex-wrap items-center justify-between gap-4 mb-4"
        >
          <div className="flex flex-wrap items-center gap-3">
            <div className="h-10 px-3.5 inline-flex items-center bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-800 whitespace-nowrap shrink-0">
              English
              <span className="text-slate-400 font-normal ml-1.5">Source</span>
            </div>

            <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />

            <LanguageSelector
              selectedLanguage={targetLanguage}
              onSelect={handleLanguageChange}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Translation tone"
              className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg"
            >
              {(['natural', 'formal', 'casual'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => handleToneChange(option)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                    tone === option
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={isTranslating || !canTranslate}
              onClick={handlePrimaryTranslate}
              className="inline-flex items-center justify-center gap-2 h-10 px-5 bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-500 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              {isTranslating && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isTranslating ? 'Translating...' : 'Translate'}</span>
            </button>
          </div>
        </section>

        {/* Dual-Pane Studio Workspace (Single Elevation) */}
        <section
          aria-label="Translation studio"
          className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-2"
        >
          {/* Left Pane: English Input */}
          <div className="flex flex-col border-b lg:border-b-0 lg:border-r border-slate-200">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="English input method"
                className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={inputMode === 'text'}
                  onClick={() => {
                    setInputMode('text');
                    setErrorMessage(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    inputMode === 'text'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Type Text</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={inputMode === 'record'}
                  onClick={() => {
                    setInputMode('record');
                    setErrorMessage(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    inputMode === 'record'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Record Audio</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={inputMode === 'upload'}
                  onClick={() => {
                    setInputMode('upload');
                    setErrorMessage(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    inputMode === 'upload'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileAudio className="w-3.5 h-3.5" />
                  <span>Upload Audio</span>
                </button>
              </div>
            </div>

            <div className="p-5 flex-1 flex flex-col">
              {inputMode === 'text' && (
                <>
                  <textarea
                    ref={textareaRef}
                    value={sourceText}
                    onChange={(e) => {
                      setSourceText(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                        e.preventDefault();
                        handlePrimaryTranslate();
                      }
                    }}
                    placeholder="Type or paste English text here..."
                    aria-label="English source text"
                    maxLength={15000}
                    className="w-full flex-1 min-h-[220px] resize-none bg-transparent text-base sm:text-[17px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  />

                  {!sourceText.trim() && (
                    <div className="pt-3 pb-1 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100">
                      <span className="text-xs text-slate-400">Try a sample:</span>
                      {SAMPLE_PHRASES.map((sample) => (
                        <button
                          key={sample.label}
                          type="button"
                          onClick={() => {
                            setSourceText(sample.text);
                            void translateText(sample.text);
                          }}
                          className="text-xs font-medium text-blue-700 hover:text-blue-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                        >
                          {sample.label}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}

              {inputMode === 'record' && (
                <AudioRecorder
                  capturedAudio={recordedAudio}
                  isBusy={isTranslating}
                  onAudioCaptured={(audio, autoTranslate) => {
                    setRecordedAudio(audio);
                    setDetectedTranscript('');
                    if (autoTranslate) {
                      void translateAudio(audio, targetLanguage, tone, 'record');
                    }
                  }}
                  onClearAudio={() => {
                    setRecordedAudio(null);
                    setDetectedTranscript('');
                  }}
                />
              )}

              {inputMode === 'upload' && (
                <AudioUploader
                  uploadedAudio={uploadedAudio}
                  isBusy={isTranslating}
                  onAudioSelected={(audio, autoTranslate) => {
                    setUploadedAudio(audio);
                    setDetectedTranscript('');
                    if (autoTranslate) {
                      void translateAudio(audio, targetLanguage, tone, 'upload');
                    }
                  }}
                  onClearAudio={() => {
                    setUploadedAudio(null);
                    setDetectedTranscript('');
                  }}
                />
              )}

              {inputMode !== 'text' && detectedTranscript && (
                <div className="mt-4 pt-3.5 border-t border-slate-100">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-xs font-medium text-slate-500">
                      Detected English transcript
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSourceText(detectedTranscript);
                        setInputMode('text');
                      }}
                      className="text-xs font-medium text-blue-700 hover:text-blue-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                    >
                      Edit in text mode
                    </button>
                  </div>
                  <p className="text-sm text-slate-800 leading-relaxed bg-slate-50 border border-slate-200/80 rounded-lg px-3.5 py-2.5">
                    {detectedTranscript}
                  </p>
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between gap-3 bg-slate-50/50">
              {inputMode === 'text' ? (
                <>
                  <span className="text-xs text-slate-500 font-mono tabular-nums">
                    {wordCount} {wordCount === 1 ? 'word' : 'words'} · {charCount.toLocaleString()} chars
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handlePasteText}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                      <span>Paste</span>
                    </button>
                    {sourceText && (
                      <button
                        type="button"
                        onClick={() => {
                          setSourceText('');
                          setOutput(null);
                          setErrorMessage(null);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-red-700 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Clear</span>
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <span className="text-xs text-slate-500">
                  English speech is transcribed verbatim before translation
                </span>
              )}
            </div>
          </div>

          {/* Right Pane: Translated Output */}
          <div className="flex flex-col bg-white">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="text-sm font-medium text-slate-900 truncate">
                <span>{targetLanguage.name}</span>
                {targetLanguage.nativeName !== targetLanguage.name && (
                  <span className="text-slate-500 font-normal ml-2">
                    {targetLanguage.nativeName}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <label htmlFor="tts-voice" className="text-xs text-slate-500 hidden sm:inline">
                  Voice
                </label>
                <select
                  id="tts-voice"
                  value={ttsVoice}
                  onChange={(e) => {
                    stopTtsPlayback();
                    setTtsVoice(e.target.value as TtsVoiceId);
                  }}
                  className="h-8 px-2.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
                >
                  {TTS_VOICES.map((voice) => (
                    <option key={voice.id} value={voice.id}>
                      {voice.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="p-5 flex-1 flex flex-col justify-between min-h-[260px]">
              {isTranslating ? (
                <div className="space-y-3 py-2" aria-live="polite">
                  <p className="text-xs font-medium text-blue-700 mb-4">
                    {loadingStage || 'Translating...'}
                  </p>
                  <div className="h-5 bg-slate-100 rounded w-11/12 animate-pulse" />
                  <div className="h-5 bg-slate-100 rounded w-4/5 animate-pulse" />
                  <div className="h-5 bg-slate-100 rounded w-3/5 animate-pulse" />
                </div>
              ) : errorMessage ? (
                <div
                  role="alert"
                  className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3"
                >
                  <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                  <div className="text-sm text-red-900">
                    <p className="font-medium">Translation could not be completed</p>
                    <p className="mt-1 text-red-800">{errorMessage}</p>
                    {canTranslate && (
                      <button
                        type="button"
                        onClick={handlePrimaryTranslate}
                        className="mt-3 px-3.5 py-1.5 text-xs font-medium text-red-900 bg-white border border-red-300 rounded-md hover:bg-red-50"
                      >
                        Try again
                      </button>
                    )}
                  </div>
                </div>
              ) : output?.translatedText ? (
                <div>
                  <p
                    dir={targetLanguage.rtl ? 'rtl' : 'ltr'}
                    className="text-lg sm:text-[19px] leading-relaxed text-slate-900 whitespace-pre-wrap"
                  >
                    {output.translatedText}
                  </p>

                  {output.transliteration && (
                    <div className="mt-5 pt-3.5 border-t border-slate-100">
                      <p className="text-xs font-medium text-slate-500 mb-1">
                        Pronunciation guide
                      </p>
                      <p className="text-sm text-slate-700 leading-relaxed">
                        {output.transliteration}
                      </p>
                    </div>
                  )}

                  {output.nuanceNote && (
                    <p className="mt-3 text-xs text-slate-500 leading-relaxed">
                      Note: {output.nuanceNote}
                    </p>
                  )}

                  {ttsError && (
                    <p role="alert" className="mt-3 text-xs text-red-700">
                      {ttsError}
                    </p>
                  )}
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4">
                  <p className="text-sm font-medium text-slate-700">
                    Translation output appears here
                  </p>
                  <p className="mt-1 text-xs text-slate-500 max-w-xs">
                    Enter English text or record/upload audio on the left, then click Translate.
                  </p>
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between gap-3 bg-slate-50/50">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!output?.translatedText || isTranslating || isGeneratingTts}
                  onClick={handleListenToggle}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
                >
                  {isGeneratingTts ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-700" />
                  ) : isPlayingTts ? (
                    <Square className="w-3.5 h-3.5 fill-current text-blue-700" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-blue-700" />
                  )}
                  <span>
                    {isGeneratingTts
                      ? 'Generating audio...'
                      : isPlayingTts
                        ? 'Stop'
                        : 'Listen'}
                  </span>
                </button>

                {output?.translatedText && (
                  <button
                    type="button"
                    disabled={isGeneratingTts || isTranslating}
                    onClick={handleDownloadTts}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
                    title={hasReadyAudio ? 'Download WAV audio' : 'Generate and download WAV audio'}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Download WAV</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={!output?.translatedText || isTranslating}
                onClick={() =>
                  output?.translatedText && void handleCopy(output.translatedText, 'main')
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
              >
                {copiedId === 'main' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    <span className="text-emerald-800">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Quick-Switch Popular Languages */}
        <section id="languages" className="mt-12">
          <div className="flex items-baseline justify-between gap-4 mb-4">
            <h2 className="text-lg font-semibold text-slate-900">
              Popular Target Languages
            </h2>
            <span className="text-xs text-slate-500">
              Click any language to switch and translate immediately
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {featuredLanguages.map((lang) => {
              const isSelected = lang.code === targetLanguage.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => handleLanguageChange(lang)}
                  className={`px-3.5 py-2.5 text-left rounded-lg border transition-colors ${
                    isSelected
                      ? 'bg-blue-50/80 border-blue-600 text-blue-900'
                      : 'bg-white border-slate-200 text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-sm font-medium truncate">{lang.name}</div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">
                    {lang.nativeName}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Recent Translations History */}
        <section id="history" className="mt-12">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-slate-500" />
              <h2 className="text-lg font-semibold text-slate-900">
                Recent Translations
              </h2>
            </div>

            {history.length > 0 && (
              <button
                type="button"
                onClick={() => setHistory([])}
                className="text-xs font-medium text-slate-600 hover:text-red-700 transition-colors"
              >
                Clear History
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
              <p className="text-sm font-medium text-slate-700">
                No translations saved yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Completed text and audio translations appear here for quick reuse.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                      <span className="font-medium text-slate-700">
                        English → {item.targetLanguage.name}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {item.mode === 'text' ? 'Text' : 'Audio'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{item.tone}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 truncate">
                      {item.sourceText}
                    </p>
                    <p
                      dir={item.targetLanguage.rtl ? 'rtl' : 'ltr'}
                      className="text-sm font-medium text-slate-900 truncate mt-0.5"
                    >
                      {item.translatedText}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRestoreHistory(item)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy(item.translatedText, item.id)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      {copiedId === item.id ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-[1200px] mx-auto px-6 lg:px-10 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>LinguaBridge · English Audio &amp; Text Translation</span>
          <span>Supports 32+ languages, live recording, file upload, and spoken playback</span>
        </div>
      </footer>
    </div>
  );
}
