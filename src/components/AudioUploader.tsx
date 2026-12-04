import {useRef, useState, type ChangeEvent, type DragEvent} from 'react';
import {FileAudio, Upload, X} from 'lucide-react';
import type {CapturedAudio} from './AudioRecorder';

interface AudioUploaderProps {
  uploadedAudio: CapturedAudio | null;
  isBusy: boolean;
  onAudioSelected: (audio: CapturedAudio, autoTranslate: boolean) => void;
  onClearAudio: () => void;
}

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function inferMimeType(file: File): string {
  if (file.type && file.type.startsWith('audio/')) {
    return file.type;
  }
  const ext = file.name.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'mp3':
      return 'audio/mp3';
    case 'wav':
      return 'audio/wav';
    case 'm4a':
      return 'audio/mp4';
    case 'ogg':
      return 'audio/ogg';
    case 'flac':
      return 'audio/flac';
    case 'aac':
      return 'audio/aac';
    default:
      return 'audio/webm';
  }
}

export function AudioUploader({
  uploadedAudio,
  isBusy,
  onAudioSelected,
  onClearAudio,
}: AudioUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  function processFile(file: File) {
    setFileError(null);

    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const allowedExts = ['mp3', 'wav', 'webm', 'm4a', 'ogg', 'flac', 'aac', 'mp4'];
    if (!file.type.startsWith('audio/') && !allowedExts.includes(ext)) {
      setFileError('Please choose an audio file (MP3, WAV, M4A, WebM, OGG, or FLAC).');
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setFileError('Audio file must be 15 MB or smaller.');
      return;
    }

    const mimeType = inferMimeType(file);
    const objectUrl = URL.createObjectURL(file);
    const reader = new FileReader();

    reader.onloadend = () => {
      const resultStr = typeof reader.result === 'string' ? reader.result : '';
      const base64 = resultStr.includes(',') ? resultStr.split(',')[1] : resultStr;
      onAudioSelected(
        {
          base64,
          mimeType,
          objectUrl,
          durationSec: 0,
          label: file.name,
          sizeBytes: file.size,
        },
        true,
      );
    };

    reader.readAsDataURL(file);
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
    e.target.value = '';
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  }

  return (
    <div className="flex flex-col justify-between min-h-[240px]">
      <input
        ref={inputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.webm,.ogg,.flac,.aac"
        onChange={handleFileChange}
        className="hidden"
      />

      {!uploadedAudio ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`flex-1 flex flex-col items-center justify-center text-center py-6 px-5 border border-dashed rounded-lg transition-colors ${
            isDragging
              ? 'border-blue-600 bg-blue-50/60'
              : 'border-slate-300 bg-slate-50/50 hover:border-slate-400'
          }`}
        >
          <div className="w-11 h-11 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 mb-3">
            <Upload className="w-5 h-5" />
          </div>
          <p className="text-sm font-medium text-slate-900">
            Drop an English audio file here
          </p>
          <p className="mt-1 text-xs text-slate-500">
            MP3, WAV, M4A, WebM, OGG, or FLAC up to 15 MB
          </p>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => inputRef.current?.click()}
            className="mt-4 px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            Browse Audio File
          </button>
        </div>
      ) : (
        <div className="flex-1 flex flex-col justify-center py-4">
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-blue-700 shrink-0">
                  <FileAudio className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {uploadedAudio.label}
                  </p>
                  <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                    {formatFileSize(uploadedAudio.sizeBytes)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isBusy}
                onClick={onClearAudio}
                aria-label="Remove uploaded audio"
                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-md disabled:opacity-50 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <audio
              controls
              src={uploadedAudio.objectUrl}
              className="w-full h-10"
            />
          </div>
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => inputRef.current?.click()}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-4"
            >
              Choose a different file
            </button>
          </div>
        </div>
      )}

      {fileError && (
        <div
          role="alert"
          className="mt-3 px-3.5 py-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800"
        >
          {fileError}
        </div>
      )}
    </div>
  );
}
