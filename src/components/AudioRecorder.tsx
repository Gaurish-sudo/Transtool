import {useEffect, useRef, useState} from 'react';
import {Mic, RotateCcw, Square} from 'lucide-react';

export interface CapturedAudio {
  base64: string;
  mimeType: string;
  objectUrl: string;
  durationSec: number;
  label: string;
  sizeBytes: number;
}

interface AudioRecorderProps {
  capturedAudio: CapturedAudio | null;
  isBusy: boolean;
  onAudioCaptured: (audio: CapturedAudio, autoTranslate: boolean) => void;
  onClearAudio: () => void;
}

const MAX_RECORDING_SECONDS = 120;

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function AudioRecorder({
  capturedAudio,
  isBusy,
  onAudioCaptured,
  onClearAudio,
}: AudioRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    return () => {
      stopAllTracks();
    };
  }, []);

  function stopAllTracks() {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
  }

  function drawWaveform() {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const renderFrame = () => {
      analyser.getByteFrequencyData(dataArray);
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const barCount = 36;
      const gap = 4;
      const barWidth = (width - gap * (barCount - 1)) / barCount;
      const step = Math.max(1, Math.floor(bufferLength / barCount));

      for (let i = 0; i < barCount; i++) {
        const value = dataArray[i * step] ?? 0;
        const normalized = value / 255;
        const barHeight = Math.max(4, normalized * (height - 8));
        const x = i * (barWidth + gap);
        const y = (height - barHeight) / 2;

        ctx.fillStyle = normalized > 0.25 ? '#1D4ED8' : '#94A3B8';
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 2);
        ctx.fill();
      }

      rafRef.current = requestAnimationFrame(renderFrame);
    };

    renderFrame();
  }

  async function startRecording() {
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      streamRef.current = stream;

      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);

      audioCtxRef.current = audioCtx;
      analyserRef.current = analyser;

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
      ];
      const supportedMime =
        preferredTypes.find((type) => MediaRecorder.isTypeSupported(type)) || '';

      const recorder = supportedMime
        ? new MediaRecorder(stream, {mimeType: supportedMime})
        : new MediaRecorder(stream);

      chunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const durationSec = Math.max(
          1,
          Math.round((Date.now() - startTimeRef.current) / 1000),
        );
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, {type: mimeType});
        const objectUrl = URL.createObjectURL(blob);

        const reader = new FileReader();
        reader.onloadend = () => {
          const resultStr = typeof reader.result === 'string' ? reader.result : '';
          const base64 = resultStr.includes(',') ? resultStr.split(',')[1] : resultStr;
          onAudioCaptured(
            {
              base64,
              mimeType,
              objectUrl,
              durationSec,
              label: `Microphone recording (${formatTimer(durationSec)})`,
              sizeBytes: blob.size,
            },
            true,
          );
        };
        reader.readAsDataURL(blob);
        stopAllTracks();
      };

      startTimeRef.current = Date.now();
      setElapsedSec(0);
      setIsRecording(true);
      recorder.start(250);

      requestAnimationFrame(() => drawWaveform());

      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startTimeRef.current) / 1000);
        setElapsedSec(secs);
        if (secs >= MAX_RECORDING_SECONDS) {
          stopRecording();
        }
      }, 250);
    } catch (err) {
      stopAllTracks();
      setIsRecording(false);
      const errName = (err as {name?: string})?.name;
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setMicError(
          'Microphone permission was denied. Allow microphone access in your browser settings to record English speech.',
        );
      } else {
        setMicError('Could not access your microphone. Check that a microphone is connected.');
      }
    }
  }

  function stopRecording() {
    setIsRecording(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }

  return (
    <div className="flex flex-col justify-between min-h-[240px]">
      {!isRecording && !capturedAudio && (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-4">
          <button
            type="button"
            disabled={isBusy}
            onClick={startRecording}
            className="w-16 h-16 rounded-full bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white flex items-center justify-center shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            aria-label="Start recording English audio"
          >
            <Mic className="w-6 h-6" />
          </button>
          <p className="mt-4 text-sm font-medium text-slate-900">
            Click to record English speech
          </p>
          <p className="mt-1 text-xs text-slate-500 max-w-xs">
            Speak naturally into your microphone. Up to 2 minutes per recording.
          </p>
        </div>
      )}

      {isRecording && (
        <div className="flex-1 flex flex-col items-center justify-center py-6 px-4">
          <div className="flex items-center gap-2 text-xs font-medium text-red-700 mb-3">
            <span className="inline-block w-2 h-2 rounded-full bg-red-600 animate-pulse" />
            <span>Recording</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-700">
              {formatTimer(elapsedSec)} / {formatTimer(MAX_RECORDING_SECONDS)}
            </span>
          </div>

          <canvas
            ref={canvasRef}
            width={340}
            height={64}
            className="w-full max-w-[340px] h-16 mb-5"
            aria-label="Live microphone waveform"
          />

          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Stop &amp; Translate</span>
          </button>
        </div>
      )}

      {!isRecording && capturedAudio && (
        <div className="flex-1 flex flex-col justify-center py-4">
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 truncate">
                  {capturedAudio.label}
                </p>
                <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                  {(capturedAudio.sizeBytes / 1024).toFixed(1)} KB
                </p>
              </div>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  onClearAudio();
                  void startRecording();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Re-record</span>
              </button>
            </div>
            <audio
              controls
              src={capturedAudio.objectUrl}
              className="w-full h-10"
            />
          </div>
        </div>
      )}

      {micError && (
        <div
          role="alert"
          className="mt-3 px-3.5 py-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800"
        >
          {micError}
        </div>
      )}
    </div>
  );
}
