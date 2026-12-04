**Application live at **https://transtool-tex6.onrender.com

# LinguaBridge

A clean, full-stack web application for converting **English text or audio** into **32+ languages** (plus any custom language), complete with verbatim English speech transcription, adjustable tone, pronunciation guides, and spoken audio playback.

---

## Features

- **Text Translation:** Type or paste English text (up to 15,000 characters) and translate it into Spanish, French, German, Hindi, Japanese, Mandarin Chinese, Arabic, Korean, Portuguese, and more.
- **Live Microphone Recording:** Record English speech directly in the browser with a real-time audio waveform visualizer, then transcribe and translate automatically.
- **Audio File Upload:** Drag and drop or browse English audio clips (`MP3`, `WAV`, `M4A`, `WebM`, `OGG`, `FLAC`, `AAC` up to 15 MB) for transcription and translation.
- **Tone Control:** Switch between `Natural`, `Formal`, and `Casual` registers.
- **Pronunciation & Nuance Notes:** Displays Romanized transliteration for non-Latin scripts alongside brief cultural or idiom notes when helpful.
- **Spoken Playback & WAV Download:** Listen to translated text using selectable voices (`Kore`, `Zephyr`, `Puck`, `Charon`, `Fenrir`) and download the generated `.wav` audio.
- **Recent History:** Saves your recent translations locally in `localStorage` so you can reopen or copy them anytime.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Backend:** Node.js (v22+), Express (`server.ts`)
- **AI Models (`@google/genai`):**
  - `gemini-4-hydrogen` — Text translation, transliteration, and nuance notes
  - `gemini-3.5-transcribe` — Verbatim English audio transcription
  - `gemini-3.8-flash-lite-tts` — Spoken translation audio generation (`audio/wav`)

---

## Project Structure

```text
├── server.ts                  # Express server, API routes, and Vite dev/prod serving
├── index.html                 # App entry HTML and typography imports
├── src/
│   ├── App.tsx                # Main dual-pane translator workspace and history
│   ├── index.css              # Tailwind CSS v4 theme configuration
│   ├── data/
│   │   └── languages.ts       # Supported languages, sample phrases, and TTS voices
│   └── components/
│       ├── AudioRecorder.tsx  # Live mic recording + canvas waveform
│       ├── AudioUploader.tsx  # Drag-and-drop audio file uploader
│       └── LanguageSelector.tsx # Searchable target language picker
├── package.json
└── .env.example
```

---

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health check (`{ ok: true }`) |
| `POST` | `/api/translate/text` | Translates English `text` into `targetLanguage` with optional `tone` |
| `POST` | `/api/translate/audio` | Transcribes base64 English audio and translates the transcript |
| `POST` | `/api/tts` | Generates `.wav` speech audio for translated text |

---

## Local Development

### Prerequisites

- **Node.js 22+** (recommended, as `npm start` runs `node server.ts` natively)
- A **Gemini API key** from [Google AI Studio](https://aistudio.google.com/apikey)

### Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a `.env` file in the project root:

   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   ```

3. Start the development server:

   ```bash
   npm run dev
   ```

4. Open `http://localhost:3000` in your browser.

### Scripts

- `npm run dev` — Starts the Express + Vite development server on port `3000`
- `npm run build` — Builds the frontend bundle into `dist/`
- `npm start` — Starts the production server (`node server.ts`)
- `npm run lint` — Runs TypeScript type-checking (`tsc --noEmit`)

---

## Deploying on Render

Deploy this project as a **Web Service** on [Render](https://dashboard.render.com/):

- **Runtime:** `Node`
- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start`
- **Health Check Path (optional):** `/api/health`

### Environment Variables

| Key | Value |
| --- | --- |
| `GEMINI_API_KEY` | Your Gemini API key from Google AI Studio |
| `NODE_ENV` | `production` |
| `NODE_VERSION` | `22` |
