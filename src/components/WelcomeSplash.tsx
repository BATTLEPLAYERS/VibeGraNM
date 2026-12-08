import { useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { OFFICIAL_APP_ICON, WELCOME_VIDEO_SRC } from '../types/vibegranm';

interface WelcomeSplashProps {
  soundEnabled?: boolean;
  onFinish: () => void;
}

export function WelcomeSplash({ soundEnabled = true, onFinish }: WelcomeSplashProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const finishedRef = useRef(false);
  const safetyTimerRef = useRef<number | null>(null);
  const [fadingOut, setFadingOut] = useState(false);
  const [needsTapForAudio, setNeedsTapForAudio] = useState(false);

  function clearSafetyTimer() {
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }

  function triggerFinish() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearSafetyTimer();
    setFadingOut(true);
    window.setTimeout(() => {
      onFinish();
    }, 260);
  }

  function scheduleSafetyTimeout(ms = 12000) {
    clearSafetyTimer();
    safetyTimerRef.current = window.setTimeout(() => {
      triggerFinish();
    }, ms);
  }

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    let cancelled = false;

    async function tryPlayWithSound() {
      if (!videoEl || cancelled) return;
      try {
        videoEl.muted = !soundEnabled;
        videoEl.volume = soundEnabled ? 1 : 0;
        await videoEl.play();
        if (!cancelled) {
          setNeedsTapForAudio(false);
          scheduleSafetyTimeout(12000);
        }
      } catch {
        // Browser blocked unmuted autoplay without user gesture: invite one tap to play with sound
        if (!cancelled) {
          setNeedsTapForAudio(true);
        }
      }
    }

    void tryPlayWithSound();

    return () => {
      cancelled = true;
      clearSafetyTimer();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handlePlayWithSoundTap() {
    const videoEl = videoRef.current;
    if (!videoEl) {
      triggerFinish();
      return;
    }
    setNeedsTapForAudio(false);
    try {
      videoEl.muted = false;
      videoEl.volume = 1;
      videoEl.currentTime = 0;
      await videoEl.play();
      scheduleSafetyTimeout(12000);
    } catch {
      try {
        videoEl.muted = true;
        await videoEl.play();
        scheduleSafetyTimeout(8000);
      } catch {
        triggerFinish();
      }
    }
  }

  return (
    <div
      className={`fixed inset-0 z-50 h-dvh w-screen bg-white flex flex-col items-center justify-center overflow-hidden select-none transition-opacity duration-300 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      aria-label="Bienvenida a VibeGraNM"
    >
      <video
        ref={videoRef}
        src={WELCOME_VIDEO_SRC}
        poster={OFFICIAL_APP_ICON}
        playsInline
        preload="auto"
        onEnded={triggerFinish}
        onError={triggerFinish}
        className="w-full h-full max-w-md max-h-[78dvh] object-contain"
      />

      {needsTapForAudio && (
        <div className="absolute inset-0 bg-white/75 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center gap-4">
          <img
            src={OFFICIAL_APP_ICON}
            alt="VibeGraNM"
            className="h-28 w-28 rounded-3xl object-cover shadow-lg"
          />
          <button
            type="button"
            onClick={handlePlayWithSoundTap}
            className="min-h-[48px] px-6 py-3 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-2.5 shadow-md active:scale-[0.98] transition-transform cursor-pointer"
          >
            <Volume2 className="h-5 w-5" />
            <span>Reproducir bienvenida con sonido</span>
          </button>
          <button
            type="button"
            onClick={triggerFinish}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 py-2 px-3 cursor-pointer"
          >
            Entrar directo
          </button>
        </div>
      )}
    </div>
  );
}
