import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Music, Pause, Play, Trash2, Upload } from 'lucide-react';
import { uploadAudioFile } from '../services/vibegranmService';
import { MAX_LIMITS, VIBE_MUSIC_TRACKS } from '../types/vibegranm';
import { vibeMusicPlayer } from '../utils/musicPlayer';

export interface SelectedMusic {
  musicTrackId: string;
  musicTitle: string;
  musicArtist: string;
  musicUrl: string;
}

interface MusicPickerProps {
  value: SelectedMusic;
  onChange: (next: SelectedMusic) => void;
}

export function MusicPicker({ value, onChange }: MusicPickerProps) {
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(() =>
    vibeMusicPlayer.getActiveKey()
  );
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    return vibeMusicPlayer.subscribe(setActiveKey);
  }, []);

  function selectPreset(track: (typeof VIBE_MUSIC_TRACKS)[number]) {
    onChange({
      musicTrackId: track.id,
      musicTitle: track.title,
      musicArtist: track.artist,
      musicUrl: '',
    });
  }

  async function handleAudioUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setUploading(true);
    try {
      const url = await uploadAudioFile(file);
      const baseName = file.name.replace(/\.[^.]+$/, '').slice(0, MAX_LIMITS.MUSIC_TITLE_MAX);
      onChange({
        musicTrackId: 'custom',
        musicTitle: baseName || 'Audio personalizado',
        musicArtist: 'Tu archivo',
        musicUrl: url,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo subir el audio.');
    } finally {
      setUploading(false);
    }
  }

  function clearMusic() {
    vibeMusicPlayer.stop();
    onChange({
      musicTrackId: '',
      musicTitle: '',
      musicArtist: '',
      musicUrl: '',
    });
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
          <Music className="h-4 w-4 text-teal-700 dark:text-teal-400" />
          <span>Música (opcional)</span>
        </p>

        <div className="flex items-center gap-2">
          <input
            ref={audioInputRef}
            type="file"
            accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,audio/x-m4a,audio/webm"
            onChange={handleAudioUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => audioInputRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{uploading ? 'Subiendo...' : 'Subir audio'}</span>
          </button>

          {value.musicTitle && (
            <button
              type="button"
              onClick={clearMusic}
              aria-label="Quitar música"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Quitar</span>
            </button>
          )}
        </div>
      </div>

      {value.musicUrl && value.musicTrackId === 'custom' && (
        <div className="rounded-xl border border-teal-600/50 bg-teal-50/70 dark:bg-teal-950/30 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-teal-800 dark:text-teal-300">
              Audio subido
            </span>
            <button
              type="button"
              onClick={() =>
                vibeMusicPlayer.toggle('picker-custom', { musicUrl: value.musicUrl })
              }
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-300 cursor-pointer"
            >
              {activeKey === 'picker-custom' ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pausar</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span>Escuchar</span>
                </>
              )}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={value.musicTitle}
              onChange={(e) =>
                onChange({
                  ...value,
                  musicTitle: e.target.value.slice(0, MAX_LIMITS.MUSIC_TITLE_MAX),
                })
              }
              placeholder="Título de canción"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F12] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
            />
            <input
              type="text"
              value={value.musicArtist}
              onChange={(e) =>
                onChange({
                  ...value,
                  musicArtist: e.target.value.slice(0, MAX_LIMITS.MUSIC_ARTIST_MAX),
                })
              }
              placeholder="Artista"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F12] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {VIBE_MUSIC_TRACKS.map((track) => {
          const selected = value.musicTrackId === track.id;
          const previewKey = `picker-${track.id}`;
          const playing = activeKey === previewKey;
          return (
            <div
              key={track.id}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                selected
                  ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/40'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F12]'
              }`}
            >
              <button
                type="button"
                onClick={() => selectPreset(track)}
                className="flex-1 min-w-0 text-left cursor-pointer"
              >
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {track.title}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {track.artist} · {track.mood}
                </p>
              </button>
              <button
                type="button"
                onClick={() =>
                  vibeMusicPlayer.toggle(previewKey, { trackId: track.id })
                }
                aria-label={playing ? `Pausar ${track.title}` : `Escuchar ${track.title}`}
                className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                  playing
                    ? 'bg-teal-700 text-white'
                    : 'bg-white dark:bg-[#13191E] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
            </div>
          );
        })}
      </div>

      {errorMsg && (
        <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
