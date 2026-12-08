import { useEffect, useState } from 'react';
import { Music, Pause, Play } from 'lucide-react';
import { vibeMusicPlayer } from '../utils/musicPlayer';

interface MusicBarProps {
  playKey: string;
  musicTrackId?: string;
  musicTitle?: string;
  musicArtist?: string;
  musicUrl?: string;
  overlay?: boolean;
}

export function MusicBar({
  playKey,
  musicTrackId,
  musicTitle,
  musicArtist,
  musicUrl,
  overlay = false,
}: MusicBarProps) {
  const [activeKey, setActiveKey] = useState<string | null>(() =>
    vibeMusicPlayer.getActiveKey()
  );

  useEffect(() => {
    return vibeMusicPlayer.subscribe(setActiveKey);
  }, []);

  if (!musicTitle) return null;

  const isPlaying = activeKey === playKey;

  return (
    <button
      type="button"
      onClick={() =>
        void vibeMusicPlayer.toggle(playKey, {
          trackId: musicTrackId,
          musicUrl,
        })
      }
      className={`w-full flex items-center justify-between gap-3 px-3.5 py-2 text-left transition-colors cursor-pointer ${
        overlay
          ? 'bg-black/55 hover:bg-black/70 text-white backdrop-blur-sm rounded-xl'
          : 'border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#0B0F12]/60 hover:bg-slate-100/80 dark:hover:bg-slate-800/40 text-slate-800 dark:text-slate-200'
      }`}
    >
      <span className="flex items-center gap-2 min-w-0">
        <Music
          className={`h-3.5 w-3.5 shrink-0 ${
            overlay ? 'text-teal-300' : 'text-teal-700 dark:text-teal-400'
          }`}
        />
        <span className="text-xs truncate">
          <strong className="font-semibold">{musicTitle}</strong>
          {musicArtist ? (
            <span className={overlay ? 'text-white/75' : 'text-slate-500 dark:text-slate-400'}>
              {' '}
              · {musicArtist}
            </span>
          ) : null}
        </span>
      </span>

      <span
        className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 ${
          isPlaying
            ? 'bg-teal-600 text-white'
            : overlay
            ? 'bg-white/20 text-white'
            : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
        }`}
      >
        {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
      </span>
    </button>
  );
}
