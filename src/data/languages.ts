export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
  region: string;
  rtl?: boolean;
}

export const LANGUAGES: LanguageOption[] = [
  {code: 'es', name: 'Spanish', nativeName: 'Español', region: 'Europe & Americas'},
  {code: 'fr', name: 'French', nativeName: 'Français', region: 'Europe & Africa'},
  {code: 'de', name: 'German', nativeName: 'Deutsch', region: 'Europe'},
  {code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', region: 'South Asia'},
  {code: 'ja', name: 'Japanese', nativeName: '日本語', region: 'East Asia'},
  {code: 'zh', name: 'Mandarin Chinese', nativeName: '中文 (简体)', region: 'East Asia'},
  {code: 'zh-TW', name: 'Traditional Chinese', nativeName: '中文 (繁體)', region: 'East Asia'},
  {code: 'ar', name: 'Arabic', nativeName: 'العربية', region: 'Middle East & North Africa', rtl: true},
  {code: 'pt', name: 'Portuguese', nativeName: 'Português', region: 'Americas & Europe'},
  {code: 'ko', name: 'Korean', nativeName: '한국어', region: 'East Asia'},
  {code: 'it', name: 'Italian', nativeName: 'Italiano', region: 'Europe'},
  {code: 'ru', name: 'Russian', nativeName: 'Русский', region: 'Eastern Europe & Eurasia'},
  {code: 'tr', name: 'Turkish', nativeName: 'Türkçe', region: 'Eurasia'},
  {code: 'nl', name: 'Dutch', nativeName: 'Nederlands', region: 'Europe'},
  {code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', region: 'Southeast Asia'},
  {code: 'th', name: 'Thai', nativeName: 'ไทย', region: 'Southeast Asia'},
  {code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', region: 'Southeast Asia'},
  {code: 'pl', name: 'Polish', nativeName: 'Polski', region: 'Europe'},
  {code: 'sv', name: 'Swedish', nativeName: 'Svenska', region: 'Europe'},
  {code: 'bn', name: 'Bengali', nativeName: 'বাংলা', region: 'South Asia'},
  {code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', region: 'South Asia'},
  {code: 'te', name: 'Telugu', nativeName: 'తెలుగు', region: 'South Asia'},
  {code: 'mr', name: 'Marathi', nativeName: 'मराठी', region: 'South Asia'},
  {code: 'ur', name: 'Urdu', nativeName: 'اردو', region: 'South Asia', rtl: true},
  {code: 'el', name: 'Greek', nativeName: 'Ελληνικά', region: 'Europe'},
  {code: 'he', name: 'Hebrew', nativeName: 'עברית', region: 'Middle East', rtl: true},
  {code: 'uk', name: 'Ukrainian', nativeName: 'Українська', region: 'Europe'},
  {code: 'cs', name: 'Czech', nativeName: 'Čeština', region: 'Europe'},
  {code: 'ro', name: 'Romanian', nativeName: 'Română', region: 'Europe'},
  {code: 'fil', name: 'Filipino', nativeName: 'Filipino', region: 'Southeast Asia'},
  {code: 'sw', name: 'Swahili', nativeName: 'Kiswahili', region: 'East Africa'},
  {code: 'fa', name: 'Persian', nativeName: 'فارسی', region: 'Middle East', rtl: true},
];

export const FEATURED_LANGUAGE_CODES = [
  'es',
  'fr',
  'de',
  'hi',
  'ja',
  'zh',
  'ar',
  'pt',
  'ko',
  'it',
  'ru',
  'tr',
];

export interface SamplePhrase {
  label: string;
  text: string;
}

export const SAMPLE_PHRASES: SamplePhrase[] = [
  {
    label: 'Travel greeting',
    text: 'Excuse me, could you tell me the quickest way to the central train station from here?',
  },
  {
    label: 'Business update',
    text: 'Thank you for sending the revised proposal. Let us review the timeline together on Thursday morning.',
  },
  {
    label: 'Everyday check-in',
    text: 'It has been a busy week, so I am looking forward to grabbing coffee and catching up this weekend.',
  },
];

export const TTS_VOICES = [
  {id: 'Kore', label: 'Kore — Balanced'},
  {id: 'Zephyr', label: 'Zephyr — Warm'},
  {id: 'Puck', label: 'Puck — Crisp'},
  {id: 'Charon', label: 'Charon — Deep'},
  {id: 'Fenrir', label: 'Fenrir — Steady'},
] as const;

export type TtsVoiceId = (typeof TTS_VOICES)[number]['id'];
export type TranslationTone = 'natural' | 'formal' | 'casual';
export type InputMode = 'text' | 'record' | 'upload';
