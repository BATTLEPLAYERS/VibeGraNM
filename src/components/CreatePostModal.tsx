import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  Film,
  ImagePlus,
  Link as LinkIcon,
  MapPin,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  createPost,
  generateVideoPosterUrl,
  uploadImageFile,
  uploadVideoFile,
} from '../services/vibegranmService';
import {
  MAX_LIMITS,
  VIBE_FILTERS,
  type UserProfile,
  type VibeFilterName,
} from '../types/vibegranm';
import { vibeMusicPlayer } from '../utils/musicPlayer';
import { CameraCapture } from './CameraCapture';
import { MediaImage } from './MediaImage';
import { MusicPicker, type SelectedMusic } from './MusicPicker';

interface CreatePostModalProps {
  currentUser: UserProfile;
  initialMode?: 'image' | 'video';
  onClose: () => void;
  onPublished: (mediaType: 'image' | 'video') => void;
}

export function CreatePostModal({
  currentUser,
  initialMode = 'image',
  onClose,
  onPublished,
}: CreatePostModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const [mediaType, setMediaType] = useState<'image' | 'video'>(initialMode);
  const [cameraActive, setCameraActive] = useState(false);
  const [imageUrl, setImageUrl] = useState<string>('');
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [urlDraft, setUrlDraft] = useState('');
  const [filterName, setFilterName] = useState<VibeFilterName>('Natural');
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [music, setMusic] = useState<SelectedMusic>({
    musicTrackId: '',
    musicTitle: '',
    musicArtist: '',
    musicUrl: '',
  });
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    return () => {
      vibeMusicPlayer.stop();
    };
  }, []);

  function handleSwitchMode(nextMode: 'image' | 'video') {
    if (nextMode === mediaType) return;
    setMediaType(nextMode);
    setCameraActive(false);
    setImageUrl('');
    setVideoUrl('');
    setUrlDraft('');
    setErrorMsg('');
  }

  async function handleImageFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setUploading(true);
    try {
      const uploadedUrl = await uploadImageFile(file);
      setImageUrl(uploadedUrl);
      setVideoUrl('');
      setCameraActive(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al subir la imagen.');
    } finally {
      setUploading(false);
    }
  }

  async function handleVideoFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setUploading(true);
    try {
      const uploadedVideoUrl = await uploadVideoFile(file);
      const posterUrl = await generateVideoPosterUrl(uploadedVideoUrl);
      setVideoUrl(uploadedVideoUrl);
      setImageUrl(posterUrl);
      setCameraActive(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al subir el video.');
    } finally {
      setUploading(false);
    }
  }

  async function handleApplyUrl() {
    const trimmed = urlDraft.trim();
    if (!trimmed) return;
    if (!/^https?:\/\/.+|^\/.+/.test(trimmed)) {
      setErrorMsg('Ingresa una URL válida que empiece con https://');
      return;
    }
    setErrorMsg('');
    if (mediaType === 'video') {
      const cleanUrl = trimmed.slice(0, MAX_LIMITS.URL_MAX);
      setVideoUrl(cleanUrl);
      setUploading(true);
      const poster = await generateVideoPosterUrl(cleanUrl);
      setImageUrl(poster);
      setUploading(false);
    } else {
      setImageUrl(trimmed.slice(0, MAX_LIMITS.URL_MAX));
    }
    setCameraActive(false);
    setUrlDraft('');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (mediaType === 'image' && !imageUrl) {
      setErrorMsg('Toma una foto con la cámara o sube una imagen antes de publicar.');
      return;
    }
    if (mediaType === 'video' && !videoUrl) {
      setErrorMsg('Graba o sube un video antes de publicar.');
      return;
    }
    if (publishing || uploading) return;
    setErrorMsg('');
    setPublishing(true);

    const parsedTags = tagsRaw
      .split(/[\s,]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    try {
      await createPost(currentUser, {
        imageUrl,
        mediaType,
        videoUrl: mediaType === 'video' ? videoUrl : '',
        filterName,
        caption,
        location,
        tags: parsedTags,
        musicTrackId: music.musicTrackId,
        musicTitle: music.musicTitle,
        musicArtist: music.musicArtist,
        musicUrl: music.musicUrl,
      });
      vibeMusicPlayer.stop();
      onPublished(mediaType);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : mediaType === 'video'
          ? 'No se pudo publicar el video.'
          : 'No se pudo publicar la foto.'
      );
    } finally {
      setPublishing(false);
    }
  }

  const hasMedia = mediaType === 'video' ? Boolean(videoUrl) : Boolean(imageUrl);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Crear publicación en VibeGraNM"
    >
      <div className="w-full max-w-xl max-h-[92vh] rounded-2xl overflow-hidden bg-white dark:bg-[#13191E] border border-slate-200 dark:border-slate-800 flex flex-col shadow-2xl">
        <header className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Nueva publicación
          </h2>
          <button
            type="button"
            onClick={() => {
              vibeMusicPlayer.stop();
              onClose();
            }}
            aria-label="Cerrar creador"
            className="h-10 w-10 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 flex items-center justify-center cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Photo vs Video Mode Selector */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F12]">
            <button
              type="button"
              onClick={() => handleSwitchMode('image')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                mediaType === 'image'
                  ? 'bg-white dark:bg-[#182026] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <ImagePlus className="h-4 w-4" />
              <span>Foto</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('video')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                mediaType === 'video'
                  ? 'bg-white dark:bg-[#182026] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Film className="h-4 w-4" />
              <span>Video en bucle</span>
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleImageFileChange}
            className="hidden"
          />
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/x-m4v"
            onChange={handleVideoFileChange}
            className="hidden"
          />

          {cameraActive ? (
            <CameraCapture
              mode={mediaType === 'video' ? 'video' : 'photo'}
              filterName={filterName}
              onCaptured={(url) => {
                setImageUrl(url);
                setCameraActive(false);
              }}
              onVideoCaptured={(vUrl, posterUrl) => {
                setVideoUrl(vUrl);
                setImageUrl(posterUrl);
                setCameraActive(false);
              }}
              onCancel={() => setCameraActive(false)}
            />
          ) : hasMedia ? (
            <div className="space-y-3">
              <div
                className={`relative mx-auto rounded-2xl overflow-hidden bg-black border border-slate-200 dark:border-slate-800 ${
                  mediaType === 'video' ? 'aspect-[9/14] max-h-80' : 'aspect-square max-h-80'
                }`}
              >
                {mediaType === 'video' ? (
                  <video
                    src={videoUrl}
                    poster={imageUrl}
                    autoPlay
                    loop
                    playsInline
                    muted
                    controls
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <MediaImage
                    src={imageUrl}
                    alt="Vista previa de publicación"
                    filterName={filterName}
                    className="w-full h-full object-cover"
                  />
                )}
                {uploading && (
                  <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white text-sm font-medium">
                    {mediaType === 'video' ? 'Procesando video...' : 'Procesando imagen...'}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setCameraActive(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
                >
                  {mediaType === 'video' ? (
                    <Video className="h-3.5 w-3.5" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                  <span>{mediaType === 'video' ? 'Grabar otro' : 'Abrir cámara'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    mediaType === 'video'
                      ? videoInputRef.current?.click()
                      : fileInputRef.current?.click()
                  }
                  disabled={uploading}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Cambiar archivo</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] p-7 text-center space-y-4">
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setCameraActive(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white px-5 py-3 text-sm font-semibold transition-colors cursor-pointer"
                >
                  {mediaType === 'video' ? (
                    <Video className="h-4 w-4" />
                  ) : (
                    <Camera className="h-4 w-4" />
                  )}
                  <span>{mediaType === 'video' ? 'Grabar video' : 'Usar cámara'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    mediaType === 'video'
                      ? videoInputRef.current?.click()
                      : fileInputRef.current?.click()
                  }
                  disabled={uploading}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13191E] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 px-5 py-3 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Upload className="h-4 w-4" />
                  <span>
                    {uploading
                      ? 'Subiendo...'
                      : mediaType === 'video'
                      ? 'Subir video (MP4/WebM)'
                      : 'Subir foto'}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-2 max-w-sm mx-auto">
                <div className="relative flex-1">
                  <LinkIcon className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    value={urlDraft}
                    onChange={(e) => setUrlDraft(e.target.value)}
                    placeholder={
                      mediaType === 'video'
                        ? 'O pega URL de video https://...'
                        : 'O pega URL https://...'
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13191E] pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleApplyUrl()}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Usar
                </button>
              </div>
            </div>
          )}

          {mediaType === 'image' && (
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
                Filtro de color VibeGraNM
              </p>
              <div className="grid grid-cols-3 gap-2">
                {VIBE_FILTERS.map((f) => {
                  const active = filterName === f.name;
                  return (
                    <button
                      key={f.name}
                      type="button"
                      onClick={() => setFilterName(f.name)}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300'
                          : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <span className={`h-3 w-3 rounded-full shrink-0 ${f.swatch}`} />
                      <span className="truncate">{f.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <MusicPicker value={music} onChange={setMusic} />

          <div>
            <label className="block text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
              Descripción
            </label>
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value.slice(0, MAX_LIMITS.CAPTION_MAX))}
              rows={3}
              placeholder={
                mediaType === 'video'
                  ? 'Describe tu video en bucle...'
                  : 'Escribe algo sobre esta foto...'
              }
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Ubicación
              </label>
              <div className="relative">
                <MapPin className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value.slice(0, MAX_LIMITS.LOCATION_MAX))}
                  placeholder="Ciudad o lugar"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Etiquetas
              </label>
              <input
                type="text"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="viral, musica, vlog"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          {errorMsg && (
            <p className="text-sm text-rose-600 dark:text-rose-400" role="alert">
              {errorMsg}
            </p>
          )}

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                vibeMusicPlayer.stop();
                onClose();
              }}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!hasMedia || publishing || uploading}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {mediaType === 'video' ? (
                <Film className="h-4 w-4" />
              ) : (
                <ImagePlus className="h-4 w-4" />
              )}
              <span>
                {publishing
                  ? 'Publicando...'
                  : mediaType === 'video'
                  ? 'Publicar video'
                  : 'Publicar ahora'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
