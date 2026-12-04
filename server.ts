import 'dotenv/config';
import express, {type Request, type Response} from 'express';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI, ThinkingLevel, Type} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for Gemini 3.8 TTS speechMetadata / speechConfig
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const TRANSLATION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    translatedText: {
      type: Type.STRING,
      description: 'The accurate, fluent translation in the target language.',
    },
    transliteration: {
      type: Type.STRING,
      description:
        'Phonetic Latin-script pronunciation guide if the target language uses a non-Latin script (e.g., Japanese, Hindi, Arabic, Korean, Russian, Chinese, Thai); otherwise an empty string.',
    },
    nuanceNote: {
      type: Type.STRING,
      description:
        'A concise 1-sentence note on idiom, register, or cultural nuance when helpful; otherwise an empty string.',
    },
  },
  required: ['translatedText', 'transliteration', 'nuanceNote'],
};

type TranslationTone = 'natural' | 'formal' | 'casual';

interface TranslationResult {
  translatedText: string;
  transliteration: string;
  nuanceNote: string;
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status = (err as {status?: number})?.status;
      const isTransient = status === 429 || status === 503 || status === 500;
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

function getFriendlyApiError(err: unknown): {status: number; message: string} {
  const errObj = err as {status?: number; message?: string};
  const status = typeof errObj?.status === 'number' ? errObj.status : 500;
  const rawMessage = errObj?.message || 'An unexpected error occurred while processing your request.';

  if (status === 403 || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'API access could not be authorized. Please check your API key in Settings > Secrets.',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Rate limit reached. Please wait a few seconds and try again.',
    };
  }
  return {status, message: rawMessage};
}

async function translateEnglishText(
  englishText: string,
  targetLanguage: string,
  tone: TranslationTone = 'natural',
): Promise<TranslationResult> {
  const toneGuidance =
    tone === 'formal'
      ? 'Use polite, professional, formal register appropriate for business or official communication.'
      : tone === 'casual'
        ? 'Use relaxed, everyday conversational phrasing as spoken among friends.'
        : 'Use clear, natural, idiomatic phrasing suitable for general communication.';

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Translate the following English text into ${targetLanguage}:\n\n${englishText}`,
      config: {
        thinkingConfig: {thinkingLevel: ThinkingLevel.LOW},
        systemInstruction: [
          `You are an expert native translator converting English into ${targetLanguage}.`,
          toneGuidance,
          'Preserve the original meaning, formatting, and paragraph breaks.',
          'Provide a Romanized transliteration only when the target language uses a non-Latin script.',
          'Include a brief 1-sentence nuanceNote only if an idiom, politeness level, or cultural phrase benefits from explanation; otherwise return an empty string.',
        ].join(' '),
        responseMimeType: 'application/json',
        responseSchema: TRANSLATION_SCHEMA,
      },
    }),
  );

  const rawJson = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawJson) as Partial<TranslationResult>;
  return {
    translatedText: parsed.translatedText ?? '',
    transliteration: parsed.transliteration ?? '',
    nuanceNote: parsed.nuanceNote ?? '',
  };
}

function normalizeAudioMimeType(rawMimeType: string): string {
  const base = rawMimeType.split(';')[0].trim().toLowerCase();
  if (base === 'audio/x-wav' || base === 'audio/wave') return 'audio/wav';
  if (base === 'audio/x-m4a' || base === 'audio/m4a') return 'audio/mp4';
  if (base === 'audio/mpeg3' || base === 'audio/x-mpeg-3') return 'audio/mp3';
  if (base === 'audio/mpeg') return 'audio/mp3';
  return base || 'audio/webm';
}

async function startServer() {
  const app = express();
  app.use(express.json({limit: '25mb'}));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ok: true});
  });

  app.post('/api/translate/text', async (req: Request, res: Response) => {
    try {
      const {text, targetLanguage, tone} = req.body as {
        text?: string;
        targetLanguage?: string;
        tone?: TranslationTone;
      };

      if (!text || typeof text !== 'string' || !text.trim()) {
        res.status(400).json({error: 'Please enter some English text to translate.'});
        return;
      }
      if (text.length > 15000) {
        res.status(400).json({error: 'Input text must be 15,000 characters or fewer.'});
        return;
      }
      if (!targetLanguage || typeof targetLanguage !== 'string' || !targetLanguage.trim()) {
        res.status(400).json({error: 'Please select a target language.'});
        return;
      }

      const validTone: TranslationTone =
        tone === 'formal' || tone === 'casual' ? tone : 'natural';

      const result = await translateEnglishText(text.trim(), targetLanguage.trim(), validTone);
      res.json(result);
    } catch (err) {
      const friendly = getFriendlyApiError(err);
      res.status(friendly.status).json({error: friendly.message});
    }
  });

  app.post('/api/translate/audio', async (req: Request, res: Response) => {
    try {
      const {audioBase64, mimeType, targetLanguage, tone} = req.body as {
        audioBase64?: string;
        mimeType?: string;
        targetLanguage?: string;
        tone?: TranslationTone;
      };

      if (!audioBase64 || typeof audioBase64 !== 'string') {
        res.status(400).json({error: 'No audio data was received.'});
        return;
      }
      if (!targetLanguage || typeof targetLanguage !== 'string' || !targetLanguage.trim()) {
        res.status(400).json({error: 'Please select a target language.'});
        return;
      }

      const cleanMimeType = normalizeAudioMimeType(mimeType || 'audio/webm');
      const cleanBase64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;

      const transcribeResponse = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: cleanMimeType,
                  data: cleanBase64,
                },
              },
              {
                text: 'Transcribe the spoken English in this audio verbatim with accurate punctuation. Return only the English transcript text. If no intelligible speech is present, return NO_SPEECH.',
              },
            ],
          },
        }),
      );

      const transcript = (transcribeResponse.text ?? '').trim();
      if (!transcript || transcript === 'NO_SPEECH') {
        res.status(422).json({
          error:
            'No clear English speech was detected in the audio. Please try recording again or uploading a clearer audio clip.',
        });
        return;
      }

      const validTone: TranslationTone =
        tone === 'formal' || tone === 'casual' ? tone : 'natural';

      const translation = await translateEnglishText(
        transcript,
        targetLanguage.trim(),
        validTone,
      );

      res.json({
        transcript,
        ...translation,
      });
    } catch (err) {
      const friendly = getFriendlyApiError(err);
      res.status(friendly.status).json({error: friendly.message});
    }
  });

  app.post('/api/tts', async (req: Request, res: Response) => {
    try {
      const {text, targetLanguage, voiceName} = req.body as {
        text?: string;
        targetLanguage?: string;
        voiceName?: string;
      };

      if (!text || typeof text !== 'string' || !text.trim()) {
        res.status(400).json({error: 'No translated text available for speech playback.'});
        return;
      }

      const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
      const chosenVoice = voiceName && allowedVoices.includes(voiceName) ? voiceName : 'Kore';

      const ttsResponse = await withRetry(() =>
        ttsAi.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: text.trim().slice(0, 3000),
                  speechMetadata: {
                    style: `Clear, natural native ${targetLanguage || ''} pronunciation at a comfortable pace`,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {voiceName: chosenVoice},
              },
            },
          },
        }),
      );

      const audioBase64 =
        ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!audioBase64) {
        res.status(502).json({error: 'Speech audio could not be generated for this text.'});
        return;
      }

      res.json({
        audioBase64,
        mimeType: 'audio/wav',
      });
    } catch (err) {
      const friendly = getFriendlyApiError(err);
      res.status(friendly.status).json({error: friendly.message});
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
