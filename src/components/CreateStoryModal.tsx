import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, Upload, X } from 'lucide-react';
import { createStory, uploadImageFile } from '../services/vibegranmService';
import {
  MAX_LIMITS,
  STORY_THEMES,
  type StoryVibeTheme,
  type UserProfile,
} from '../types/vibegranm';
import { vibeMusicPlayer } from '../utils/musicPlayer';
import { CameraCapture } from './CameraCapture';
import { MediaImage } from './MediaImage';
import { MusicPicker, type SelectedMusic } from './MusicPicker';

interface CreateStoryModalProps {
  currentUser: UserProfile;
  onClose: () => void;
}

export function CreateStoryModal({ currentUser, onClose }: CreateStoryModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [imageUrl, setImageUrl] = useState<string>('');
  const [caption, setCaption] = useState('');
  const [vibeTheme, setVibeTheme] = useState<StoryVibeTheme>('jade');
  const [music, setMusic] = useState<SelectedMusic>({
    musicTrackId: '',
    musicTitle: '',
    musicArtist: '',
    musicUrl: '',
  });
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    return () => {
      vibeMusicPlayer.stop();
    };
  }, []);

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setUploading(true);
    try {
      const url = await uploadImageFile(file);
      setImageUrl(url);
      setCameraActive(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo subir la imagen.');
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!imageUrl) {
      setErrorMsg('Toma una foto con la cámara o sube una imagen para tu historia.');
      return;
    }
    if (submitting || uploading) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      await createStory(currentUser, {
        imageUrl,
        caption,
        vibeTheme,
        musicTrackId: music.musicTrackId,
        musicTitle: music.musicTitle,
        musicArtist: music.musicArtist,
        musicUrl: music.musicUrl,
      });
      vibeMusicPlayer.stop();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo publicar la historia.');
    } finally {
      setSubmitting(false);
    }
  }

  const activeThemeBg =
    STORY_THEMES.find((t) => t.id === vibeTheme)?.bgClass || STORY_THEMES[0].bgClass;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Nueva historia"
    >
      <div className="w-full max-w-md max-h-[92vh] rounded-2xl overflow-hidden bg-white dark:bg-[#13191E] border border-slate-200 dark:border-slate-800 flex flex-col shadow-2xl">
        <header className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Publicar historia
          </h2>
          <button
            type="button"
            onClick={() => {
              vibeMusicPlayer.stop();
              onClose();
            }}
            aria-label="Cerrar"
            className="h-10 w-10 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFile}
            className="hidden"
          />

          {cameraActive ? (
            <CameraCapture
              onCaptured={(url) => {
                setImageUrl(url);
                setCameraActive(false);
              }}
              onCancel={() => setCameraActive(false)}
            />
          ) : imageUrl ? (
            <div className="relative h-64 rounded-2xl overflow-hidden bg-zinc-950">
              <MediaImage
                src={imageUrl}
                alt="Vista previa de historia"
                className="h-full w-full object-cover"
              />
              <div className={`absolute inset-0 bg-gradient-to-b ${activeThemeBg} opacity-45`} />
              {caption && (
                <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/80 to-transparent">
                  <p className="text-sm text-white font-medium">{caption}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="h-52 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] flex flex-wrap items-center justify-center gap-3 p-6 text-center">
              <button
                type="button"
                onClick={() => setCameraActive(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white px-4 py-2.5 text-sm font-semibold cursor-pointer"
              >
                <Camera className="h-4 w-4" />
                <span>Cámara</span>
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13191E] px-4 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                <Upload className="h-4 w-4" />
                <span>{uploading ? 'Subiendo...' : 'Subir foto'}</span>
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            {imageUrl && !cameraActive && (
              <>
                <button
                  type="button"
                  onClick={() => setCameraActive(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 text-white px-3 py-2 text-xs font-medium cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Cámara</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Cambiar</span>
                </button>
              </>
            )}

            <div className="flex-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {STORY_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setVibeTheme(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    vibeTheme === t.id
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value.slice(0, MAX_LIMITS.STORY_CAPTION_MAX))}
            placeholder="Añade un texto breve a tu historia..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />

          <MusicPicker value={music} onChange={setMusic} />

          {errorMsg && (
            <p className="text-sm text-rose-600 dark:text-rose-400" role="alert">
              {errorMsg}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                vibeMusicPlayer.stop();
                onClose();
              }}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!imageUrl || submitting || uploading}
              className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Subiendo...' : 'Compartir historia'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
