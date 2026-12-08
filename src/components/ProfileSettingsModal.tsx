import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bell,
  Bookmark,
  Check,
  Image as ImageIcon,
  LogOut,
  Moon,
  Play,
  Radio,
  Sparkles,
  Sun,
  Trash2,
  Type,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { signOutUser } from '../firebase';
import { updateUserProfile, uploadImageFile } from '../services/vibegranmService';
import {
  ADMIN_DISPLAY_NAME,
  MAX_LIMITS,
  MIN_LIVE_FOLLOWERS,
  type AppPreferences,
  type UserProfile,
} from '../types/vibegranm';
import { Avatar } from './Avatar';

interface ProfileSettingsModalProps {
  profile: UserProfile;
  isProfileAdmin: boolean;
  preferences: AppPreferences;
  onUpdatePreferences: (patch: Partial<AppPreferences>) => void;
  onOpenSavedTab: () => void;
  onReplayWelcome: () => void;
  onClose: () => void;
}

const ACCENT_SWATCHES = ['#0D9488', '#E11D48', '#D97706', '#2563EB', '#4F46E5'];

export function ProfileSettingsModal({
  profile,
  isProfileAdmin,
  preferences,
  onUpdatePreferences,
  onOpenSavedTab,
  onReplayWelcome,
  onClose,
}: ProfileSettingsModalProps) {
  const [username, setUsername] = useState(profile.username);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const [bannerUrl, setBannerUrl] = useState(profile.bannerUrl || '');
  const [accentColor, setAccentColor] = useState(profile.accentColor || '#0D9488');

  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    () => {
      if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
      return Notification.permission;
    }
  );

  const bannerInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function handleBannerUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBanner(true);
    setErrorMsg('');
    try {
      const url = await uploadImageFile(file);
      setBannerUrl(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo subir el banner.');
    } finally {
      setUploadingBanner(false);
    }
  }

  async function handleAvatarUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setErrorMsg('');
    try {
      const url = await uploadImageFile(file);
      setAvatarUrl(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo subir la foto.');
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    setSavedNotice(false);
    try {
      await updateUserProfile(
        profile.uid,
        {
          username,
          displayName: isProfileAdmin ? ADMIN_DISPLAY_NAME : displayName,
          bio,
          avatarUrl,
          bannerUrl,
          accentColor,
        },
        isProfileAdmin
      );
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2600);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudieron guardar los cambios.');
    } finally {
      setSaving(false);
    }
  }

  async function handleEnableNotifications() {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
    } catch {
      // Ignore permission rejection
    }
  }

  const followersCount = profile.followersCount ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Configuración del perfil y la aplicación"
      onTouchStart={(e) => {
        if (e.touches.length === 1) {
          touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }
      }}
      onTouchEnd={(e) => {
        if (!preferences.swipeGestures || !touchStartRef.current || e.changedTouches.length === 0) {
          touchStartRef.current = null;
          return;
        }
        const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
        const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
        touchStartRef.current = null;
        if (dx > 75 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg max-h-[92dvh] rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#13191E] border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden shadow-2xl">
        <header className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              Configuración
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Personaliza tu banner, bio, apariencia y funciones de VibeGraNM
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar configuración"
            className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Section 1: Banner de Fondo + Bio + Perfil */}
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                  <ImageIcon className="h-3.5 w-3.5 text-teal-600" />
                  Banner de fondo estilo TikTok
                </span>
                {bannerUrl && (
                  <button
                    type="button"
                    onClick={() => setBannerUrl('')}
                    className="text-xs font-medium text-rose-600 hover:text-rose-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Quitar</span>
                  </button>
                )}
              </div>

              <div
                className="relative h-28 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700"
                style={{
                  background: `linear-gradient(135deg, ${accentColor}, #0F172A)`,
                }}
              >
                {bannerUrl && (
                  <img
                    src={bannerUrl}
                    alt="Vista previa del banner"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-black/35 flex items-center justify-center p-3">
                  <input
                    ref={bannerInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleBannerUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => bannerInputRef.current?.click()}
                    disabled={uploadingBanner}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-black/70 hover:bg-black/85 text-white text-xs font-semibold inline-flex items-center gap-2 border border-white/25 cursor-pointer"
                  >
                    <Upload className="h-4 w-4" />
                    <span>{uploadingBanner ? 'Subiendo banner...' : 'Cambiar imagen de banner'}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <Avatar src={avatarUrl} name={displayName} size="lg" />
              <div className="space-y-1">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={uploadingAvatar}
                  className="min-h-[38px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploadingAvatar ? 'Subiendo foto...' : 'Cambiar foto de perfil'}</span>
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Biografía en tu descripción
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {bio.length}/{MAX_LIMITS.BIO_MAX}
                </span>
              </div>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value.slice(0, MAX_LIMITS.BIO_MAX))}
                placeholder="Cuéntale a la comunidad quién eres, tus gustos o enlaces..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Nombre visible
                </label>
                <input
                  type="text"
                  required
                  disabled={isProfileAdmin}
                  value={isProfileAdmin ? ADMIN_DISPLAY_NAME : displayName}
                  onChange={(e) => setDisplayName(e.target.value.slice(0, MAX_LIMITS.DISPLAY_NAME_MAX))}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Usuario (@)
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value.slice(0, MAX_LIMITS.USERNAME_MAX))}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                Color de respaldo del banner
              </p>
              <div className="flex items-center gap-2.5">
                {ACCENT_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setAccentColor(swatch)}
                    aria-label={`Seleccionar color ${swatch}`}
                    style={{ backgroundColor: swatch }}
                    className={`h-8 w-8 rounded-full cursor-pointer transition-transform ${
                      accentColor === swatch
                        ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110'
                        : ''
                    }`}
                  />
                ))}
              </div>
            </div>

            {errorMsg && (
              <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{errorMsg}</p>
            )}

            <button
              type="submit"
              disabled={saving || uploadingBanner || uploadingAvatar}
              className="w-full min-h-[44px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {savedNotice ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Perfil y banner guardados</span>
                </>
              ) : (
                <span>{saving ? 'Guardando cambios...' : 'Guardar banner, bio y perfil'}</span>
              )}
            </button>
          </form>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* Section 2: Apariencia y Comodidad */}
          <section className="space-y-3" aria-label="Apariencia y lectura">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Apariencia y comodidad
            </h3>

            <button
              type="button"
              onClick={() => onUpdatePreferences({ darkMode: !preferences.darkMode })}
              className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                {preferences.darkMode ? <Moon className="h-4 w-4 text-teal-500" /> : <Sun className="h-4 w-4 text-amber-500" />}
                <span>Tema oscuro</span>
              </span>
              <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                {preferences.darkMode ? 'Activado' : 'Desactivado'}
              </span>
            </button>

            <div className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                <Type className="h-4 w-4 text-slate-500" />
                <span>Tamaño de texto</span>
              </span>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B0F12]">
                <button
                  type="button"
                  onClick={() => onUpdatePreferences({ fontSize: 'normal' })}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    preferences.fontSize === 'normal'
                      ? 'bg-white dark:bg-[#1C252C] text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  Normal
                </button>
                <button
                  type="button"
                  onClick={() => onUpdatePreferences({ fontSize: 'large' })}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    preferences.fontSize === 'large'
                      ? 'bg-white dark:bg-[#1C252C] text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  Grande
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onUpdatePreferences({ reducedMotion: !preferences.reducedMotion })}
              className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                <Sparkles className="h-4 w-4 text-slate-500" />
                <span>Reducir animaciones</span>
              </span>
              <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                {preferences.reducedMotion ? 'Activado' : 'Normal'}
              </span>
            </button>
          </section>

          {/* Section 3: Gestos, Sonido y Alertas */}
          <section className="space-y-3" aria-label="Gestos y notificaciones">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Gestos y notificaciones
            </h3>

            <button
              type="button"
              onClick={() => onUpdatePreferences({ swipeGestures: !preferences.swipeGestures })}
              className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
            >
              <span className="text-left">
                <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                  Gestos de deslizamiento
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  Desliza a la derecha para volver a Inicio o cerrar ventanas
                </span>
              </span>
              <span className="text-xs font-semibold text-teal-700 dark:text-teal-400 shrink-0">
                {preferences.swipeGestures ? 'Activo' : 'Apagado'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdatePreferences({ soundNotifications: !preferences.soundNotifications })
              }
              className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                <Volume2 className="h-4 w-4 text-teal-600" />
                <span>Sonido en notificaciones</span>
              </span>
              <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                {preferences.soundNotifications ? 'Activado' : 'Silenciado'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onUpdatePreferences({ soundWelcome: !preferences.soundWelcome })}
              className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                <Play className="h-4 w-4 text-slate-500" />
                <span>Audio en video de bienvenida</span>
              </span>
              <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                {preferences.soundWelcome ? 'Con sonido' : 'Silenciado'}
              </span>
            </button>

            {notifPermission !== 'unsupported' && (
              <div className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                  <Bell className="h-4 w-4 text-slate-500" />
                  <span>Alertas del navegador</span>
                </span>
                {notifPermission === 'granted' ? (
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    Permitidas
                  </span>
                ) : notifPermission === 'denied' ? (
                  <span className="text-xs text-slate-500">Bloqueadas en navegador</span>
                ) : (
                  <button
                    type="button"
                    onClick={handleEnableNotifications}
                    className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    Activar
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Section 4: Accesos de Cuenta */}
          <section className="space-y-2.5" aria-label="Accesos y cuenta">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Accesos de cuenta
            </h3>

            <div className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs">
              <span className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                <Radio className="h-4 w-4 text-rose-500" />
                <span>Requisito para transmitir en Live</span>
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {followersCount >= MIN_LIVE_FOLLOWERS
                  ? 'Desbloqueado'
                  : `${followersCount} / ${MIN_LIVE_FOLLOWERS} seguidores`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSavedTab();
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/40 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Bookmark className="h-4 w-4 text-teal-600" />
                <span>Ver fotos guardadas</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onReplayWelcome();
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/40 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="h-4 w-4 text-teal-600" />
                <span>Ver bienvenida</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => signOutUser()}
              className="w-full min-h-[44px] rounded-xl border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Cerrar sesión</span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
