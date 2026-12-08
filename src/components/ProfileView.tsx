import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Camera,
  Grid3X3,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Pencil,
  Play,
  Settings,
  Upload,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  toggleFollowUser,
  updateUserProfile,
  uploadImageFile,
} from '../services/vibegranmService';
import {
  ADMIN_DISPLAY_NAME,
  ADMIN_EMAIL,
  MAX_LIMITS,
  type AppPreferences,
  type PostItem,
  type UserProfile,
  type VerifiedBadgeType,
} from '../types/vibegranm';
import { Avatar } from './Avatar';
import { MediaImage } from './MediaImage';
import { ProfileSettingsModal } from './ProfileSettingsModal';
import { VerifiedBadge } from './VerifiedBadge';

interface ProfileViewProps {
  profile: UserProfile;
  currentUser: UserProfile;
  isCurrentUserAdmin?: boolean;
  posts: PostItem[];
  savedPostIds: Set<string>;
  isFollowing: boolean;
  preferences: AppPreferences;
  onUpdatePreferences: (patch: Partial<AppPreferences>) => void;
  onReplayWelcome: () => void;
  onBackHome: () => void;
  onOpenPost: (post: PostItem) => void;
  onMessageUser: (uid: string) => void;
}

const ACCENT_SWATCHES = ['#0D9488', '#E11D48', '#D97706', '#2563EB', '#4F46E5'];

export function ProfileView({
  profile,
  currentUser,
  isCurrentUserAdmin = false,
  posts,
  savedPostIds,
  isFollowing,
  preferences,
  onUpdatePreferences,
  onReplayWelcome,
  onBackHome,
  onOpenPost,
  onMessageUser,
}: ProfileViewProps) {
  const isMe = profile.uid === currentUser.uid;
  const isProfileAdmin = profile.role === 'admin' || (isMe && isCurrentUserAdmin);
  const profileBadge: VerifiedBadgeType = isProfileAdmin
    ? 'yellow'
    : profile.verifiedBadge === 'blue'
    ? 'blue'
    : 'none';

  const [tab, setTab] = useState<'posts' | 'saved'>('posts');
  const [editOpen, setEditOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [username, setUsername] = useState(profile.username);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const [bannerUrl, setBannerUrl] = useState(profile.bannerUrl || '');
  const [accentColor, setAccentColor] = useState(profile.accentColor || '#0D9488');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [bannerLoadFailed, setBannerLoadFailed] = useState(false);

  const avatarFileRef = useRef<HTMLInputElement | null>(null);
  const bannerFileRef = useRef<HTMLInputElement | null>(null);
  const quickBannerFileRef = useRef<HTMLInputElement | null>(null);

  const userPosts = posts.filter((p) => p.authorId === profile.uid);
  const savedPosts = posts.filter((p) => savedPostIds.has(p.id));
  const visiblePosts = tab === 'saved' && isMe ? savedPosts : userPosts;

  async function handleFollowClick() {
    await toggleFollowUser(currentUser, profile, isFollowing);
  }

  async function handleAvatarUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const url = await uploadImageFile(file);
      setAvatarUrl(url);
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleModalBannerUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBanner(true);
    try {
      const url = await uploadImageFile(file);
      setBannerUrl(url);
      setBannerLoadFailed(false);
    } finally {
      setUploadingBanner(false);
    }
  }

  async function handleQuickBannerChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !isMe) return;
    setUploadingBanner(true);
    try {
      const url = await uploadImageFile(file);
      setBannerLoadFailed(false);
      await updateUserProfile(
        currentUser.uid,
        {
          username: currentUser.username,
          displayName: isProfileAdmin ? ADMIN_DISPLAY_NAME : currentUser.displayName,
          bio: currentUser.bio,
          avatarUrl: currentUser.avatarUrl,
          bannerUrl: url,
          accentColor: currentUser.accentColor || '#0D9488',
        },
        isProfileAdmin
      );
    } finally {
      setUploadingBanner(false);
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateUserProfile(
        currentUser.uid,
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
      setEditOpen(false);
    } finally {
      setSavingProfile(false);
    }
  }

  function openEditModal() {
    setUsername(profile.username);
    setDisplayName(profile.displayName);
    setBio(profile.bio);
    setAvatarUrl(profile.avatarUrl);
    setBannerUrl(profile.bannerUrl || '');
    setAccentColor(profile.accentColor || '#0D9488');
    setEditOpen(true);
  }

  const activeBanner = profile.bannerUrl || '';
  const fallbackAccent = profile.accentColor || '#0D9488';

  return (
    <div className="space-y-6">
      {/* TikTok-Style Profile Header Card with Full-Bleed Background Banner */}
      <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#13191E] overflow-hidden">
        <div
          className="relative h-36 sm:h-44 w-full overflow-hidden"
          style={{
            background: `linear-gradient(135deg, ${fallbackAccent} 0%, #0F172A 100%)`,
          }}
        >
          {activeBanner && !bannerLoadFailed && (
            <img
              src={activeBanner}
              alt={`Banner de ${profile.displayName}`}
              referrerPolicy="no-referrer"
              onError={() => setBannerLoadFailed(true)}
              className="w-full h-full object-cover"
            />
          )}

          {/* Top contrast scrim for navigation & settings gear */}
          <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/15 to-black/35 pointer-events-none" />

          <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onBackHome}
              aria-label="Volver a Inicio"
              className="min-h-[40px] px-3 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-xs text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Inicio</span>
            </button>

            {isMe && (
              <div className="flex items-center gap-2">
                <input
                  ref={quickBannerFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleQuickBannerChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => quickBannerFileRef.current?.click()}
                  disabled={uploadingBanner}
                  aria-label="Cambiar imagen de banner"
                  className="min-h-[40px] px-3 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-xs text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="h-4 w-4" />
                  <span className="hidden xs:inline sm:inline">
                    {uploadingBanner ? 'Subiendo...' : 'Banner'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="Configuración del perfil"
                  className="h-11 w-11 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-xs text-white flex items-center justify-center cursor-pointer"
                >
                  <Settings className="h-5 w-5" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="px-5 pb-6">
          <div className="flex items-end justify-between gap-3 -mt-11 sm:-mt-12 relative z-10">
            <div className="rounded-full ring-4 ring-white dark:ring-[#13191E] bg-white dark:bg-[#13191E]">
              <Avatar src={profile.avatarUrl} name={profile.displayName} size="xl" />
            </div>

            {isMe ? (
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={openEditModal}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13191E] px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Editar bio y perfil</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleFollowClick}
                  className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    isFollowing
                      ? 'border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      : 'bg-teal-700 hover:bg-teal-800 text-white'
                  }`}
                >
                  {isFollowing ? (
                    <>
                      <UserCheck className="h-4 w-4" />
                      <span>Siguiendo</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-4 w-4" />
                      <span>Seguir</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onMessageUser(profile.uid)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Mensaje</span>
                </button>
              </div>
            )}
          </div>

          <div className="mt-3.5">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 truncate">
                {isProfileAdmin ? ADMIN_DISPLAY_NAME : profile.displayName}
              </h1>
              <VerifiedBadge badge={profileBadge} size="md" />
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              @{profile.username}
              {isMe && isCurrentUserAdmin && ` · ${ADMIN_EMAIL}`}
            </p>

            {/* Bio / Description */}
            {profile.bio ? (
              <p className="mt-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-xl whitespace-pre-line">
                {profile.bio}
              </p>
            ) : isMe ? (
              <button
                type="button"
                onClick={openEditModal}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>+ Agregar bio en tu descripción</span>
              </button>
            ) : null}

            <div className="mt-4 flex items-center gap-6 text-sm tabular-nums">
              <span>
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  {userPosts.length}
                </strong>{' '}
                <span className="text-slate-500 dark:text-slate-400">publicaciones</span>
              </span>
              <span>
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  {profile.followersCount}
                </strong>{' '}
                <span className="text-slate-500 dark:text-slate-400">seguidores</span>
              </span>
              <span>
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  {profile.followingCount}
                </strong>{' '}
                <span className="text-slate-500 dark:text-slate-400">siguiendo</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-[#13191E] rounded-xl w-fit border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setTab('posts')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            tab === 'posts'
              ? 'bg-white dark:bg-[#1C252C] text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Grid3X3 className="h-4 w-4" />
          <span>Publicaciones</span>
        </button>

        {isMe && (
          <button
            type="button"
            onClick={() => setTab('saved')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'saved'
                ? 'bg-white dark:bg-[#1C252C] text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Bookmark className="h-4 w-4" />
            <span>Guardados</span>
          </button>
        )}
      </div>

      {visiblePosts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13191E] p-12 text-center">
          <p className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            {tab === 'saved' ? 'No tienes fotos guardadas aún' : 'Sin publicaciones todavía'}
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {tab === 'saved'
              ? 'Toca el ícono de marcador en cualquier foto para conservarla aquí.'
              : 'Cuando publiques fotografías aparecerán organizadas en esta cuadrícula.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
          {visiblePosts.map((post) => (
            <button
              key={post.id}
              type="button"
              onClick={() => onOpenPost(post)}
              className="group relative aspect-square rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-900 cursor-pointer"
            >
              <MediaImage
                src={post.imageUrl}
                alt={post.caption || `Publicación de ${post.authorUsername}`}
                filterName={post.filterName}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              {post.mediaType === 'video' && (
                <span
                  aria-label="Video en bucle"
                  className="absolute top-2 right-2 h-7 w-7 rounded-full bg-black/65 backdrop-blur-xs text-white flex items-center justify-center shadow"
                >
                  <Play className="h-3.5 w-3.5 fill-white ml-0.5" />
                </span>
              )}
              <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 text-white text-sm font-semibold tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <Heart className="h-5 w-5 fill-white" />
                  {post.likesCount}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MessageCircle className="h-5 w-5 fill-white" />
                  {post.commentsCount}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {editOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Editar perfil"
        >
          <div className="w-full max-w-md max-h-[90dvh] rounded-2xl bg-white dark:bg-[#13191E] border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden shadow-2xl">
            <header className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Editar perfil y banner
              </h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                aria-label="Cerrar"
                className="h-10 w-10 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <form onSubmit={handleSaveProfile} className="p-5 space-y-4 overflow-y-auto">
              <div>
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5 inline-flex items-center gap-1.5">
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>Banner de fondo</span>
                </p>
                <div
                  className="relative h-24 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700"
                  style={{ background: `linear-gradient(135deg, ${accentColor}, #0F172A)` }}
                >
                  {bannerUrl && (
                    <img
                      src={bannerUrl}
                      alt="Banner"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute inset-0 bg-black/35 flex items-center justify-center gap-2">
                    <input
                      ref={bannerFileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleModalBannerUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => bannerFileRef.current?.click()}
                      disabled={uploadingBanner}
                      className="px-3 py-1.5 rounded-lg bg-black/70 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>{uploadingBanner ? 'Subiendo...' : 'Cambiar banner'}</span>
                    </button>
                    {bannerUrl && (
                      <button
                        type="button"
                        onClick={() => setBannerUrl('')}
                        className="px-3 py-1.5 rounded-lg bg-rose-600/85 text-white text-xs font-semibold cursor-pointer"
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <Avatar src={avatarUrl} name={displayName} size="lg" />
                <div>
                  <input
                    ref={avatarFileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => avatarFileRef.current?.click()}
                    disabled={uploadingAvatar}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploadingAvatar ? 'Subiendo...' : 'Cambiar foto'}</span>
                  </button>
                </div>
              </div>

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
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Nombre de usuario
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value.slice(0, MAX_LIMITS.USERNAME_MAX))}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Biografía
                  </label>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {bio.length}/{MAX_LIMITS.BIO_MAX}
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value.slice(0, MAX_LIMITS.BIO_MAX))}
                  placeholder="Escribe algo sobre ti..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                  Color de perfil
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
                        accentColor === swatch ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110' : ''
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingProfile || uploadingAvatar || uploadingBanner}
                  className="px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingProfile ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isMe && settingsOpen && (
        <ProfileSettingsModal
          profile={profile}
          isProfileAdmin={isProfileAdmin}
          preferences={preferences}
          onUpdatePreferences={onUpdatePreferences}
          onOpenSavedTab={() => setTab('saved')}
          onReplayWelcome={onReplayWelcome}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
