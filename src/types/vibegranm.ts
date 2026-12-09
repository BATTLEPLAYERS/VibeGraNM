import type { Timestamp } from 'firebase/firestore';

export type VibeFilterName =
  | 'Natural'
  | 'Jade Cine'
  | 'Ámbar Vivo'
  | 'Noir 35mm'
  | 'Brisa Teal'
  | 'Solsticio';

export type StoryVibeTheme = 'jade' | 'amber' | 'coral' | 'obsidian';

export const VIBE_FILTERS: { name: VibeFilterName; className: string; swatch: string }[] = [
  { name: 'Natural', className: 'vibe-filter-natural', swatch: 'bg-slate-400' },
  { name: 'Jade Cine', className: 'vibe-filter-jade', swatch: 'bg-teal-600' },
  { name: 'Ámbar Vivo', className: 'vibe-filter-amber', swatch: 'bg-amber-500' },
  { name: 'Noir 35mm', className: 'vibe-filter-noir', swatch: 'bg-zinc-800' },
  { name: 'Brisa Teal', className: 'vibe-filter-teal', swatch: 'bg-cyan-600' },
  { name: 'Solsticio', className: 'vibe-filter-solsticio', swatch: 'bg-rose-500' },
];

export const STORY_THEMES: { id: StoryVibeTheme; label: string; bgClass: string }[] = [
  { id: 'jade', label: 'Jade Profundo', bgClass: 'from-teal-900/80 via-emerald-950/60 to-black/80' },
  { id: 'amber', label: 'Ámbar Dorado', bgClass: 'from-amber-900/80 via-stone-950/60 to-black/80' },
  { id: 'coral', label: 'Coral Vivo', bgClass: 'from-rose-900/80 via-slate-950/60 to-black/80' },
  { id: 'obsidian', label: 'Obsidiana', bgClass: 'from-slate-900/85 via-zinc-950/70 to-black/90' },
];

export const MAX_LIMITS = {
  USERNAME_MIN: 2,
  USERNAME_MAX: 30,
  USERNAME_REGEX: /^[a-zA-Z0-9._]+$/,
  DISPLAY_NAME_MAX: 50,
  BIO_MAX: 160,
  URL_MAX: 500,
  CAPTION_MAX: 600,
  LOCATION_MAX: 80,
  TAGS_MAX: 8,
  TAG_LEN_MAX: 30,
  COMMENT_MAX: 300,
  STORY_CAPTION_MAX: 140,
  MESSAGE_MAX: 500,
  STICKER_LABEL_MAX: 40,
  MUSIC_TRACK_ID_MAX: 64,
  MUSIC_TITLE_MAX: 80,
  MUSIC_ARTIST_MAX: 60,
  LIVE_TITLE_MAX: 120,
} as const;

export const MIN_LIVE_FOLLOWERS = 10;

export interface VibeMusicTrack {
  id: string;
  title: string;
  artist: string;
  mood: string;
  bpm: number;
  notes: number[];
  waveform: 'sine' | 'triangle';
}

export const VIBE_MUSIC_TRACKS: VibeMusicTrack[] = [
  {
    id: 'jade-lofi',
    title: 'Brisa Jade',
    artist: 'VibeGraNM Studio',
    mood: 'Lo-Fi suave',
    bpm: 78,
    notes: [261.63, 329.63, 392.0, 493.88, 392.0, 329.63, 293.66, 349.23],
    waveform: 'sine',
  },
  {
    id: 'amber-sunset',
    title: 'Atardecer Ámbar',
    artist: 'Solaris Vibe',
    mood: 'Synth cálido',
    bpm: 92,
    notes: [220.0, 277.18, 329.63, 440.0, 392.0, 329.63, 293.66, 329.63],
    waveform: 'triangle',
  },
  {
    id: 'cafe-acustico',
    title: 'Café de Mañana',
    artist: 'Norte Acústico',
    mood: 'Acústico',
    bpm: 84,
    notes: [293.66, 369.99, 440.0, 587.33, 493.88, 440.0, 369.99, 329.63],
    waveform: 'sine',
  },
  {
    id: 'pulso-nocturno',
    title: 'Pulso Nocturno',
    artist: 'Neo Distrito',
    mood: 'Electrónica',
    bpm: 108,
    notes: [196.0, 246.94, 293.66, 392.0, 349.23, 293.66, 261.63, 246.94],
    waveform: 'triangle',
  },
  {
    id: 'eco-boreal',
    title: 'Eco Boreal',
    artist: 'Aura Polar',
    mood: 'Ambient',
    bpm: 70,
    notes: [246.94, 311.13, 369.99, 493.88, 440.0, 369.99, 311.13, 246.94],
    waveform: 'sine',
  },
  {
    id: 'solsticio-groove',
    title: 'Solsticio Groove',
    artist: 'Ritmo Coral',
    mood: 'Chill Pop',
    bpm: 100,
    notes: [261.63, 311.13, 392.0, 466.16, 392.0, 349.23, 311.13, 293.66],
    waveform: 'triangle',
  },
];

export const OFFICIAL_APP_ICON = '/assets/aistudio/Gemini_Generated_Image_fnzpgdfnzpgdfnzp_d4674264.jpeg';
export const WELCOME_VIDEO_SRC = '/assets/aistudio/anima_mi_icono_para_mi_app_con_2K_0d8df959.mp4';

export const ADMIN_EMAIL = 'yorismarlene180@gmail.com';
export const ADMIN_DISPLAY_NAME = 'RHAAXGTA';
export const MAX_BOT_FOLLOWERS_GIFT = 10000;
export const TEMP_BAN_DAYS = 5;

export type UserRole = 'user' | 'admin';
export type VerifiedBadgeType = 'none' | 'blue' | 'yellow';
export type BanStatus = 'none' | 'temp_5d' | 'permanent';

export const GENERATED_GALLERY_ASSETS = {
  logo: OFFICIAL_APP_ICON,
  urbanAlley: '/src/assets/images/post_urban_alley_1796751058316.jpg',
  coffeeStudio: '/src/assets/images/post_coffee_studio_1796751058693.jpg',
  alpineDusk: '/src/assets/images/post_alpine_dusk_1796751061105.jpg',
  vinylLounge: '/src/assets/images/post_vinyl_lounge_1796751060481.jpg',
  creatorPortrait: '/src/assets/images/avatar_creator_portrait_1796751061204.jpg',
} as const;

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  bannerUrl?: string;
  accentColor: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  isPublicProfile: boolean;
  role?: UserRole;
  verifiedBadge?: VerifiedBadgeType;
  banStatus?: BanStatus;
  banExpiresAt?: Timestamp | null;
  bannedAt?: Timestamp | null;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AppPreferences {
  darkMode: boolean;
  fontSize: 'normal' | 'large';
  soundNotifications: boolean;
  soundWelcome: boolean;
  reducedMotion: boolean;
  swipeGestures: boolean;
}

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
  darkMode: false,
  fontSize: 'normal',
  soundNotifications: true,
  soundWelcome: true,
  reducedMotion: false,
  swipeGestures: true,
};

export interface PostItem {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatar: string;
  imageUrl: string;
  mediaType?: 'image' | 'video';
  videoUrl?: string;
  filterName: VibeFilterName;
  caption: string;
  location: string;
  tags: string[];
  visibility: 'public';
  likesCount: number;
  commentsCount: number;
  musicTrackId?: string;
  musicTitle?: string;
  musicArtist?: string;
  musicUrl?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PostComment {
  id: string;
  authorId: string;
  authorUsername: string;
  authorAvatar: string;
  text: string;
  createdAt?: Timestamp;
}

export interface StoryItem {
  id: string;
  authorId: string;
  authorUsername: string;
  authorAvatar: string;
  imageUrl: string;
  caption: string;
  vibeTheme: StoryVibeTheme;
  visibility: 'public';
  musicTrackId?: string;
  musicTitle?: string;
  musicArtist?: string;
  musicUrl?: string;
  createdAt?: Timestamp;
}

export interface ConversationItem {
  id: string;
  participants: string[];
  lastMessage: string;
  lastSenderId: string;
  updatedAt?: Timestamp;
}

export interface DirectMessageItem {
  id: string;
  senderId: string;
  text: string;
  stickerUrl?: string;
  stickerLabel?: string;
  createdAt?: Timestamp;
}

export interface UserStickerItem {
  id: string;
  ownerId: string;
  creatorId: string;
  creatorUsername: string;
  imageUrl: string;
  label: string;
  isFavorite: boolean;
  createdAt?: Timestamp;
}

export interface ActivityItem {
  id: string;
  recipientId: string;
  actorId: string;
  actorUsername: string;
  actorAvatar: string;
  type: 'like' | 'comment' | 'follow' | 'live' | 'bot_gift';
  postId: string;
  snippet: string;
  read: boolean;
  createdAt?: Timestamp;
}

export interface LiveStreamItem {
  id: string;
  hostId: string;
  hostUsername: string;
  hostDisplayName: string;
  hostAvatar: string;
  title: string;
  status: 'live' | 'ended';
  viewersCount: number;
  commentsCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface LivePeerItem {
  viewerId: string;
  viewerUsername: string;
  state: 'joining' | 'offered' | 'connected';
  offerSdp?: string;
  answerSdp?: string;
  hostCandidates?: string[];
  viewerCandidates?: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export function getFilterClass(filterName: string): string {
  return VIBE_FILTERS.find((f) => f.name === filterName)?.className || 'vibe-filter-natural';
}

export function formatRelativeTime(ts?: Timestamp | null): string {
  if (!ts) return 'Ahora';
  const ms = ts.toMillis();
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Ahora';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Hace ${diffHr} h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `Hace ${diffDay} d`;
  return new Date(ms).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

export function isUserCurrentlyBanned(profile?: UserProfile | null, nowMs = Date.now()): boolean {
  if (!profile) return false;
  if (profile.role === 'admin') return false;
  if (profile.banStatus === 'permanent') return true;
  if (profile.banStatus === 'temp_5d') {
    const expiresMs = profile.banExpiresAt?.toMillis?.() ?? 0;
    return expiresMs > nowMs;
  }
  return false;
}
