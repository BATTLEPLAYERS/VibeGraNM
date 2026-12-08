import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  Film,
  Heart,
  MessageCircle,
  Music,
  Play,
  Plus,
  Share2,
  UserPlus,
  Video as VideoIcon,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  toggleFollowUser,
  toggleLikePost,
  toggleSavePost,
} from '../services/vibegranmService';
import {
  formatRelativeTime,
  getFilterClass,
  type PostItem,
  type UserProfile,
  type VerifiedBadgeType,
} from '../types/vibegranm';
import { vibeMusicPlayer } from '../utils/musicPlayer';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

interface TikTokVideosFeedProps {
  videos: PostItem[];
  initialVideoId?: string | null;
  currentUser: UserProfile;
  likedPostIds: Set<string>;
  savedPostIds: Set<string>;
  followingIds: Set<string>;
  usersByUid?: Map<string, UserProfile>;
  badgeByUid?: Map<string, VerifiedBadgeType>;
  onLocalLikeChange: (postId: string, liked: boolean) => void;
  onLocalSaveChange: (postId: string, saved: boolean) => void;
  onOpenDetail: (post: PostItem) => void;
  onOpenProfile: (uid: string) => void;
  onOpenCreateVideo: () => void;
  onClose: () => void;
}

export function TikTokVideosFeed({
  videos,
  initialVideoId = null,
  currentUser,
  likedPostIds,
  savedPostIds,
  followingIds,
  usersByUid,
  badgeByUid,
  onLocalLikeChange,
  onLocalSaveChange,
  onOpenDetail,
  onOpenProfile,
  onOpenCreateVideo,
  onClose,
}: TikTokVideosFeedProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const videoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());
  const lastTapRef = useRef<{ postId: string; time: number } | null>(null);
  const singleTapTimerRef = useRef<number | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const initialIndex = initialVideoId
    ? Math.max(0, videos.findIndex((v) => v.id === initialVideoId))
    : 0;

  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [globalMuted, setGlobalMuted] = useState(false);
  const [pausedByUser, setPausedByUser] = useState<Record<string, boolean>>({});
  const [heartBurstPostId, setHeartBurstPostId] = useState<string | null>(null);
  const [copiedPostId, setCopiedPostId] = useState<string | null>(null);
  const [activeMusicKey, setActiveMusicKey] = useState<string | null>(() =>
    vibeMusicPlayer.getActiveKey()
  );

  useEffect(() => {
    return vibeMusicPlayer.subscribe(setActiveMusicKey);
  }, []);

  useEffect(() => {
    return () => {
      vibeMusicPlayer.stop();
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
      }
    };
  }, []);

  // Keyboard navigation (Escape to close, Up/Down arrows to step 1x1)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown' && activeIndex < videos.length - 1) {
        const nextVideo = videos[activeIndex + 1];
        const el = nextVideo ? slideRefs.current.get(nextVideo.id) : null;
        el?.scrollIntoView({ behavior: 'smooth' });
      } else if (e.key === 'ArrowUp' && activeIndex > 0) {
        const prevVideo = videos[activeIndex - 1];
        const el = prevVideo ? slideRefs.current.get(prevVideo.id) : null;
        el?.scrollIntoView({ behavior: 'smooth' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, videos, onClose]);

  // Jump immediately to requested initialVideoId on mount
  useEffect(() => {
    if (!initialVideoId) return;
    const el = slideRefs.current.get(initialVideoId);
    if (el) {
      el.scrollIntoView({ behavior: 'auto' });
    }
  }, [initialVideoId]);

  // IntersectionObserver ensures 1x1 playback: only the visible video plays
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || videos.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.65) {
            const idxAttr = entry.target.getAttribute('data-video-index');
            if (idxAttr !== null) {
              const parsed = Number(idxAttr);
              if (!Number.isNaN(parsed)) {
                setActiveIndex(parsed);
              }
            }
          }
        }
      },
      {
        root: container,
        threshold: [0.65],
      }
    );

    videos.forEach((v) => {
      const slide = slideRefs.current.get(v.id);
      if (slide) observer.observe(slide);
    });

    return () => observer.disconnect();
  }, [videos]);

  // Enforce strict 1x1 playback whenever activeIndex, globalMuted, or pausedByUser changes
  useEffect(() => {
    const activePost = videos[activeIndex];

    videos.forEach((post) => {
      const videoEl = videoRefs.current.get(post.id);
      if (!videoEl) return;

      if (activePost && post.id === activePost.id) {
        videoEl.muted = globalMuted;
        if (pausedByUser[post.id]) {
          videoEl.pause();
        } else {
          const playPromise = videoEl.play();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {
              // Browser blocked unmuted autoplay: fall back to muted loop so video always plays
              videoEl.muted = true;
              setGlobalMuted(true);
              void videoEl.play().catch(() => {});
            });
          }
        }
      } else {
        videoEl.pause();
        videoEl.currentTime = 0;
      }
    });

    if (activePost?.musicTitle && !pausedByUser[activePost.id] && !globalMuted) {
      const key = `tiktok-${activePost.id}`;
      if (vibeMusicPlayer.getActiveKey() !== key) {
        void vibeMusicPlayer.toggle(key, {
          trackId: activePost.musicTrackId,
          musicUrl: activePost.musicUrl,
        });
      }
    } else {
      vibeMusicPlayer.stop();
    }
  }, [activeIndex, videos, globalMuted, pausedByUser]);

  const handleToggleLike = useCallback(
    async (post: PostItem) => {
      const currentlyLiked = likedPostIds.has(post.id);
      onLocalLikeChange(post.id, !currentlyLiked);
      try {
        await toggleLikePost(post, currentUser, currentlyLiked);
      } catch {
        onLocalLikeChange(post.id, currentlyLiked);
      }
    },
    [likedPostIds, currentUser, onLocalLikeChange]
  );

  const handleToggleSave = useCallback(
    async (post: PostItem) => {
      const currentlySaved = savedPostIds.has(post.id);
      onLocalSaveChange(post.id, !currentlySaved);
      try {
        await toggleSavePost(currentUser.uid, post.id, currentlySaved);
      } catch {
        onLocalSaveChange(post.id, currentlySaved);
      }
    },
    [savedPostIds, currentUser.uid, onLocalSaveChange]
  );

  function handleVideoTap(post: PostItem) {
    const now = Date.now();
    const lastTap = lastTapRef.current;

    if (lastTap && lastTap.postId === post.id && now - lastTap.time < 280) {
      // Double tap -> heart burst + like
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = null;
      setHeartBurstPostId(post.id);
      window.setTimeout(() => setHeartBurstPostId(null), 650);
      if (!likedPostIds.has(post.id)) {
        void handleToggleLike(post);
      }
      return;
    }

    lastTapRef.current = { postId: post.id, time: now };
    if (singleTapTimerRef.current) {
      window.clearTimeout(singleTapTimerRef.current);
    }
    singleTapTimerRef.current = window.setTimeout(() => {
      setPausedByUser((prev) => ({
        ...prev,
        [post.id]: !prev[post.id],
      }));
      singleTapTimerRef.current = null;
    }, 240);
  }

  async function handleShare(post: PostItem) {
    const shareUrl = `${window.location.origin}/?post=${post.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // ignore clipboard errors
    }
    setCopiedPostId(post.id);
    window.setTimeout(() => setCopiedPostId(null), 1800);
  }

  async function handleFollowAuthor(post: PostItem) {
    const authorUser = usersByUid?.get(post.authorId) ?? {
      uid: post.authorId,
      username: post.authorUsername,
      displayName: post.authorDisplayName,
      bio: '',
      avatarUrl: post.authorAvatar,
      accentColor: '#0D9488',
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
      isPublicProfile: true,
    };
    await toggleFollowUser(currentUser, authorUser, followingIds.has(post.authorId));
  }

  return (
    <div
      data-no-swipe="true"
      className="fixed inset-0 z-40 bg-black text-white flex flex-col select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Videos en bucle estilo TikTok"
      onTouchStart={(e) => {
        if (e.touches.length === 1) {
          swipeStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }
      }}
      onTouchEnd={(e) => {
        if (!swipeStartRef.current || e.changedTouches.length === 0) {
          swipeStartRef.current = null;
          return;
        }
        const dx = e.changedTouches[0].clientX - swipeStartRef.current.x;
        const dy = e.changedTouches[0].clientY - swipeStartRef.current.y;
        swipeStartRef.current = null;
        if (dx > 85 && Math.abs(dx) > Math.abs(dy) * 1.35) {
          onClose();
        }
      }}
    >
      {/* Top Overlay Header */}
      <header className="absolute top-0 left-0 right-0 z-30 px-3 sm:px-5 pt-3 pb-6 bg-gradient-to-b from-black/80 via-black/40 to-transparent pointer-events-none">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={onClose}
            aria-label="Volver a Explorar"
            className="min-h-[44px] px-3.5 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-sm text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Explorar</span>
          </button>

          <div className="flex items-center gap-2">
            {videos.length > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-black/50 backdrop-blur-sm text-[11px] font-semibold text-white/90 tabular-nums">
                {Math.min(activeIndex + 1, videos.length)} / {videos.length}
              </span>
            )}
            <button
              type="button"
              onClick={() => setGlobalMuted((prev) => !prev)}
              aria-label={globalMuted ? 'Activar sonido' : 'Silenciar videos'}
              className="min-h-[44px] min-w-[44px] rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-sm text-white flex items-center justify-center cursor-pointer"
            >
              {globalMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={onOpenCreateVideo}
              className="min-h-[44px] px-3.5 rounded-full bg-teal-600 hover:bg-teal-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shadow-lg cursor-pointer"
            >
              <VideoIcon className="h-4 w-4" />
              <span>Publicar video</span>
            </button>
          </div>
        </div>
      </header>

      {/* Empty State */}
      {videos.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
          <div className="h-20 w-20 rounded-2xl bg-white/10 flex items-center justify-center text-teal-400">
            <Film className="h-10 w-10" />
          </div>
          <div className="space-y-1.5 max-w-xs">
            <h2 className="font-display text-xl font-bold text-white">
              Aún no hay videos en bucle
            </h2>
            <p className="text-sm text-white/70 leading-relaxed">
              Graba con tu cámara o sube un video para verlo en pantalla completa uno por uno aquí en Explorar.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={onOpenCreateVideo}
              className="min-h-[44px] px-5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <VideoIcon className="h-4 w-4" />
              <span>Publicar primer video</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 rounded-xl border border-white/25 hover:bg-white/10 text-white text-sm font-medium cursor-pointer"
            >
              Volver a Explorar
            </button>
          </div>
        </div>
      ) : (
        /* Full-Screen Vertical Snap-Scroll 1x1 Loop Feed */
        <div
          ref={scrollContainerRef}
          className="h-dvh w-full overflow-y-scroll snap-y snap-mandatory no-scrollbar overscroll-contain"
        >
          {videos.map((post, idx) => {
            const isLiked = likedPostIds.has(post.id);
            const isSaved = savedPostIds.has(post.id);
            const isPaused = Boolean(pausedByUser[post.id]);
            const isSelf = post.authorId === currentUser.uid;
            const isFollowingAuthor = followingIds.has(post.authorId);
            const authorBadge: VerifiedBadgeType = badgeByUid?.get(post.authorId) || 'none';
            const musicKey = `tiktok-${post.id}`;
            const musicPlaying = activeMusicKey === musicKey;

            return (
              <section
                key={post.id}
                ref={(el) => {
                  if (el) slideRefs.current.set(post.id, el as HTMLDivElement);
                  else slideRefs.current.delete(post.id);
                }}
                data-video-index={idx}
                className="relative h-dvh w-full snap-start snap-always flex items-center justify-center bg-black overflow-hidden"
              >
                <div className="relative w-full h-full max-w-md mx-auto flex items-center justify-center bg-black">
                  <video
                    ref={(el) => {
                      if (el) videoRefs.current.set(post.id, el);
                      else videoRefs.current.delete(post.id);
                    }}
                    src={post.videoUrl}
                    poster={post.imageUrl}
                    loop
                    playsInline
                    preload="metadata"
                    muted={globalMuted}
                    onClick={() => handleVideoTap(post)}
                    className={`h-full w-full object-cover cursor-pointer ${getFilterClass(
                      post.filterName
                    )}`}
                  />

                  {/* Pause Indicator */}
                  {isPaused && (
                    <button
                      type="button"
                      onClick={() => handleVideoTap(post)}
                      aria-label="Reanudar video"
                      className="absolute inset-0 flex items-center justify-center bg-black/20 cursor-pointer"
                    >
                      <span className="h-16 w-16 rounded-full bg-black/60 backdrop-blur-sm text-white flex items-center justify-center shadow-2xl">
                        <Play className="h-8 w-8 fill-white ml-0.5" />
                      </span>
                    </button>
                  )}

                  {/* Double-tap Heart Burst */}
                  <AnimatePresence>
                    {heartBurstPostId === post.id && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.5 }}
                        animate={{ opacity: 1, scale: 1.2 }}
                        exit={{ opacity: 0, scale: 1.4 }}
                        transition={{ duration: 0.28 }}
                        className="pointer-events-none absolute inset-0 flex items-center justify-center"
                      >
                        <Heart className="h-24 w-24 text-rose-500 fill-rose-500 drop-shadow-2xl" />
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Bottom Contrast Scrim + Author / Caption / Music */}
                  <div className="absolute bottom-0 left-0 right-0 z-20 pt-20 pb-6 pl-4 pr-20 bg-gradient-to-t from-black/90 via-black/45 to-transparent pointer-events-none">
                    <div className="space-y-2 pointer-events-auto">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenProfile(post.authorId);
                          }}
                          className="inline-flex items-center gap-1.5 text-sm font-bold text-white hover:underline cursor-pointer"
                        >
                          <span>@{post.authorUsername}</span>
                          <VerifiedBadge badge={authorBadge} size="xs" />
                        </button>
                        <span className="text-xs text-white/70">
                          · {formatRelativeTime(post.createdAt)}
                        </span>
                      </div>

                      {post.caption && (
                        <p className="text-sm text-white/95 leading-snug line-clamp-3">
                          {post.caption}
                        </p>
                      )}

                      {post.tags.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-teal-300">
                          {post.tags.slice(0, 4).map((tag) => (
                            <span key={tag}>#{tag}</span>
                          ))}
                        </div>
                      )}

                      {post.musicTitle && (
                        <button
                          type="button"
                          onClick={() =>
                            void vibeMusicPlayer.toggle(musicKey, {
                              trackId: post.musicTrackId,
                              musicUrl: post.musicUrl,
                            })
                          }
                          className="inline-flex items-center gap-2 max-w-full px-3 py-1.5 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-sm text-xs text-white cursor-pointer"
                        >
                          <Music
                            className={`h-3.5 w-3.5 shrink-0 ${
                              musicPlaying ? 'text-teal-300 animate-pulse' : 'text-white/80'
                            }`}
                          />
                          <span className="truncate font-medium">
                            {post.musicTitle}
                            {post.musicArtist ? ` · ${post.musicArtist}` : ''}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Right Vertical TikTok Action Rail */}
                  <div className="absolute right-3 bottom-7 z-20 flex flex-col items-center gap-4">
                    <div className="relative mb-1">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenProfile(post.authorId);
                        }}
                        aria-label={`Ver perfil de @${post.authorUsername}`}
                        className="rounded-full ring-2 ring-white overflow-hidden cursor-pointer block"
                      >
                        <Avatar
                          src={post.authorAvatar}
                          name={post.authorDisplayName}
                          size="md"
                        />
                      </button>
                      {!isSelf && !isFollowingAuthor && (
                        <button
                          type="button"
                          onClick={() => void handleFollowAuthor(post)}
                          aria-label={`Seguir a @${post.authorUsername}`}
                          className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-5 w-5 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-md cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {!isSelf && isFollowingAuthor && (
                        <span
                          aria-hidden="true"
                          className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-5 w-5 rounded-full bg-teal-600 text-white flex items-center justify-center shadow-md"
                        >
                          <UserPlus className="h-3 w-3" />
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleToggleLike(post)}
                      aria-label={isLiked ? 'Quitar me gusta' : 'Dar me gusta'}
                      className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-1 cursor-pointer"
                    >
                      <span className="h-11 w-11 rounded-full bg-black/45 backdrop-blur-sm flex items-center justify-center">
                        <Heart
                          className={`h-6 w-6 transition-transform active:scale-90 ${
                            isLiked ? 'text-rose-500 fill-rose-500' : 'text-white'
                          }`}
                        />
                      </span>
                      <span className="text-xs font-semibold tabular-nums drop-shadow">
                        {post.likesCount}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenDetail(post)}
                      aria-label="Abrir comentarios"
                      className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-1 cursor-pointer"
                    >
                      <span className="h-11 w-11 rounded-full bg-black/45 backdrop-blur-sm flex items-center justify-center">
                        <MessageCircle className="h-6 w-6 text-white" />
                      </span>
                      <span className="text-xs font-semibold tabular-nums drop-shadow">
                        {post.commentsCount}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleToggleSave(post)}
                      aria-label={isSaved ? 'Quitar de guardados' : 'Guardar video'}
                      className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-1 cursor-pointer"
                    >
                      <span className="h-11 w-11 rounded-full bg-black/45 backdrop-blur-sm flex items-center justify-center">
                        <Bookmark
                          className={`h-6 w-6 ${
                            isSaved ? 'text-teal-400 fill-teal-400' : 'text-white'
                          }`}
                        />
                      </span>
                      <span className="text-[11px] font-medium drop-shadow">
                        {isSaved ? 'Guardado' : 'Guardar'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleShare(post)}
                      aria-label="Compartir video"
                      className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-1 cursor-pointer"
                    >
                      <span className="h-11 w-11 rounded-full bg-black/45 backdrop-blur-sm flex items-center justify-center">
                        {copiedPostId === post.id ? (
                          <Check className="h-5 w-5 text-teal-400" />
                        ) : (
                          <Share2 className="h-5 w-5 text-white" />
                        )}
                      </span>
                      <span className="text-[11px] font-medium drop-shadow">
                        {copiedPostId === post.id ? 'Copiado' : 'Compartir'}
                      </span>
                    </button>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
