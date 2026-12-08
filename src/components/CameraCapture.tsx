import { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, Square, Video, X } from 'lucide-react';
import {
  generateVideoPosterUrl,
  uploadImageFile,
  uploadVideoFile,
} from '../services/vibegranmService';
import { getFilterClass } from '../types/vibegranm';

interface CameraCaptureProps {
  mode?: 'photo' | 'video';
  filterName?: string;
  onCaptured: (uploadedUrl: string) => void;
  onVideoCaptured?: (videoUrl: string, posterUrl: string) => void;
  onCancel: () => void;
}

export function CameraCapture({
  mode = 'photo',
  filterName = 'Natural',
  onCaptured,
  onVideoCaptured,
  onCancel,
}: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [starting, setStarting] = useState(true);
  const [capturing, setCapturing] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;

    async function startCamera() {
      setStarting(true);
      setErrorMsg('');

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setErrorMsg('Tu navegador no admite acceso directo a la cámara.');
        setStarting(false);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video:
            mode === 'video'
              ? { facingMode: { ideal: facingMode }, width: { ideal: 720 }, height: { ideal: 1280 } }
              : { facingMode: { ideal: facingMode }, width: { ideal: 1080 }, height: { ideal: 1080 } },
          audio: mode === 'video',
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch {
        if (active) {
          setErrorMsg(
            mode === 'video'
              ? 'No pudimos abrir la cámara o el micrófono. Concede los permisos o sube un video.'
              : 'No pudimos abrir la cámara. Concede el permiso de cámara o sube una foto desde tu dispositivo.'
          );
        }
      } finally {
        if (active) setStarting(false);
      }
    }

    void startCamera();

    return () => {
      active = false;
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [facingMode, mode]);

  async function handleTakePhoto() {
    const video = videoRef.current;
    if (!video || capturing || video.videoWidth === 0) return;

    setCapturing(true);
    setErrorMsg('');
    try {
      const size = Math.min(video.videoWidth, video.videoHeight, 1080);
      const sx = (video.videoWidth - size) / 2;
      const sy = (video.videoHeight - size) / 2;

      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('No se pudo capturar la imagen.');

      if (facingMode === 'user') {
        ctx.translate(size, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, sx, sy, size, size, 0, 0, size, size);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.88)
      );
      if (!blob) throw new Error('No se pudo generar la fotografía.');

      const file = new File([blob], `vibegranm-${Date.now()}.jpg`, {
        type: 'image/jpeg',
      });
      const url = await uploadImageFile(file);

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      onCaptured(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al capturar la foto.');
    } finally {
      setCapturing(false);
    }
  }

  function handleToggleRecordVideo() {
    if (recording) {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      setRecording(false);
      return;
    }

    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === 'undefined') {
      setErrorMsg('Tu navegador no admite grabación directa de video.');
      return;
    }

    setErrorMsg('');
    chunksRef.current = [];
    const mimeCandidates = ['video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const supportedMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';

    const recorder = supportedMime
      ? new MediaRecorder(stream, { mimeType: supportedMime })
      : new MediaRecorder(stream);

    recorderRef.current = recorder;
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunksRef.current.push(ev.data);
      }
    };

    recorder.onstop = async () => {
      setCapturing(true);
      try {
        const rawMime = recorder.mimeType || 'video/webm';
        const baseMime = rawMime.split(';')[0] || 'video/webm';
        const uploadMime = baseMime === 'video/mp4' ? 'video/mp4' : 'video/webm';
        const ext = uploadMime === 'video/mp4' ? 'mp4' : 'webm';

        const blob = new Blob(chunksRef.current, { type: uploadMime });
        if (blob.size === 0) throw new Error('El video grabado está vacío.');

        const file = new File([blob], `vibegranm-video-${Date.now()}.${ext}`, {
          type: uploadMime,
        });
        const uploadedVideoUrl = await uploadVideoFile(file);
        const posterUrl = await generateVideoPosterUrl(uploadedVideoUrl);

        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
        onVideoCaptured?.(uploadedVideoUrl, posterUrl);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar el video.');
      } finally {
        setCapturing(false);
      }
    };

    recorder.start(250);
    setRecording(true);
    setRecordSeconds(0);
    timerRef.current = window.setInterval(() => {
      setRecordSeconds((prev) => {
        if (prev + 1 >= 60) {
          if (timerRef.current !== null) {
            window.clearInterval(timerRef.current);
            timerRef.current = null;
          }
          if (recorderRef.current && recorderRef.current.state !== 'inactive') {
            recorderRef.current.stop();
          }
          setRecording(false);
          return 60;
        }
        return prev + 1;
      });
    }, 1000);
  }

  return (
    <div
      className={`relative rounded-2xl overflow-hidden bg-black flex flex-col justify-between ${
        mode === 'video' ? 'aspect-[9/14] max-h-[420px] mx-auto' : 'aspect-square'
      }`}
    >
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 w-full h-full object-cover ${getFilterClass(filterName)} ${
          facingMode === 'user' ? '-scale-x-100' : ''
        }`}
      />

      <div className="relative z-10 p-3 flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cerrar cámara"
          className="h-10 w-10 rounded-full bg-black/50 hover:bg-black/70 text-white flex items-center justify-center cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        {recording && (
          <span className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-xs font-bold tabular-nums">
            REC 00:{String(recordSeconds).padStart(2, '0')}
          </span>
        )}

        <button
          type="button"
          disabled={recording}
          onClick={() =>
            setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
          }
          aria-label="Cambiar cámara frontal o trasera"
          className="h-10 px-3 rounded-full bg-black/50 hover:bg-black/70 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Voltear</span>
        </button>
      </div>

      {starting && (
        <div className="relative z-10 text-center text-white text-sm font-medium px-4">
          Activando cámara...
        </div>
      )}

      {capturing && (
        <div className="relative z-10 text-center text-white text-sm font-medium px-4 bg-black/60 py-2 mx-auto rounded-xl">
          {mode === 'video' ? 'Procesando video...' : 'Capturando foto...'}
        </div>
      )}

      {errorMsg && (
        <div className="relative z-10 mx-4 rounded-xl bg-black/80 border border-white/15 p-4 text-center text-xs text-rose-300 leading-relaxed">
          {errorMsg}
        </div>
      )}

      <div className="relative z-10 pb-5 pt-8 flex items-center justify-center bg-gradient-to-t from-black/75 to-transparent">
        {mode === 'video' ? (
          <button
            type="button"
            onClick={handleToggleRecordVideo}
            disabled={starting || capturing || Boolean(errorMsg)}
            aria-label={recording ? 'Detener grabación' : 'Grabar video'}
            className="h-16 w-16 rounded-full border-4 border-white bg-black/35 hover:bg-black/55 flex items-center justify-center transition-transform active:scale-90 cursor-pointer disabled:opacity-40"
          >
            {recording ? (
              <span className="h-7 w-7 rounded-md bg-rose-600 flex items-center justify-center text-white">
                <Square className="h-3.5 w-3.5 fill-white" />
              </span>
            ) : (
              <span className="h-12 w-12 rounded-full bg-rose-600 flex items-center justify-center text-white">
                <Video className="h-5 w-5" />
              </span>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleTakePhoto}
            disabled={starting || capturing || Boolean(errorMsg)}
            aria-label="Tomar foto"
            className="h-16 w-16 rounded-full border-4 border-white bg-white/25 hover:bg-white/40 flex items-center justify-center transition-transform active:scale-90 cursor-pointer disabled:opacity-40"
          >
            <span className="h-12 w-12 rounded-full bg-white flex items-center justify-center text-slate-900">
              <Camera className="h-5 w-5" />
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
