import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Trash2, X } from 'lucide-react';
import { deleteStory } from '../services/vibegranmService';
import {
  formatRelativeTime,
  STORY_THEMES,
  type StoryItem,
  type VerifiedBadgeType,
} from '../types/vibegranm';
import { Avatar } from './Avatar';
import { MediaImage } from './MediaImage';
import { MusicBar } from './MusicBar';
import { VerifiedBadge } from './VerifiedBadge';
import { vibeMusicPlayer } from '../utils/musicPlayer';

interface StoryViewerModalProps {
  stories: StoryItem[];
  activeStory: StoryItem;
  currentUid: string;
  badgeByUid?: Map<string, VerifiedBadgeType>;
  onSelectStory: (story: StoryItem) => void;
  onClose: () => void;
}

export function StoryViewerModal({
  stories,
  activeStory,
  currentUid,
  badgeByUid,
  onSelectStory,
  onClose,
}: StoryViewerModalProps) {
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const currentIndex = stories.findIndex((s) => s.id === activeStory.id);
  const themeBg =
    STORY_THEMES.find((t) => t.id === activeStory.vibeTheme)?.bgClass ||
    STORY_THEMES[0].bgClass;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && currentIndex < stories.length - 1) {
        onSelectStory(stories[currentIndex + 1]);
      }
      if (e.key === 'ArrowLeft' && currentIndex > 0) {
        onSelectStory(stories[currentIndex - 1]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      vibeMusicPlayer.stop();
    };
  }, [currentIndex, stories, onSelectStory, onClose]);

  async function handleDelete() {
    await deleteStory(activeStory.id);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Historia de ${activeStory.authorUsername}`}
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

        if (dy > 85 && Math.abs(dy) > Math.abs(dx) * 1.35) {
          onClose();
        } else if (dx < -65 && Math.abs(dx) > Math.abs(dy) * 1.35 && currentIndex < stories.length - 1) {
          onSelectStory(stories[currentIndex + 1]);
        } else if (dx > 65 && Math.abs(dx) > Math.abs(dy) * 1.35) {
          if (currentIndex > 0) {
            onSelectStory(stories[currentIndex - 1]);
          } else {
            onClose();
          }
        }
      }}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar historia"
        className="absolute top-4 right-4 h-11 w-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer z-20"
      >
        <X className="h-5 w-5" />
      </button>

      {currentIndex > 0 && (
        <button
          type="button"
          onClick={() => onSelectStory(stories[currentIndex - 1])}
          aria-label="Historia anterior"
          className="hidden sm:flex absolute left-6 h-11 w-11 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center transition-colors cursor-pointer z-20"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
      )}

      <div className="relative w-full max-w-[420px] aspect-[9/16] max-h-[88vh] rounded-3xl overflow-hidden bg-zinc-950 border border-white/10 shadow-2xl">
        <MediaImage
          src={activeStory.imageUrl}
          alt={activeStory.caption || `Historia de ${activeStory.authorUsername}`}
          className="h-full w-full object-cover"
        />

        <div className={`absolute inset-0 bg-gradient-to-b ${themeBg} opacity-45 pointer-events-none`} />

        <div className="absolute top-0 inset-x-0 p-4 bg-gradient-to-b from-black/75 via-black/30 to-transparent">
          <div className="flex gap-1.5 mb-3">
            {stories.map((s, idx) => (
              <div
                key={s.id}
                className={`h-1 flex-1 rounded-full ${
                  idx <= currentIndex ? 'bg-teal-400' : 'bg-white/30'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar src={activeStory.authorAvatar} name={activeStory.authorUsername} size="sm" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-semibold text-white truncate">
                    {activeStory.authorUsername}
                  </p>
                  <VerifiedBadge badge={badgeByUid?.get(activeStory.authorId)} size="xs" />
                </div>
                <p className="text-xs text-white/75">
                  {formatRelativeTime(activeStory.createdAt)}
                </p>
              </div>
            </div>

            {activeStory.authorId === currentUid && (
              <button
                type="button"
                onClick={handleDelete}
                aria-label="Eliminar historia"
                className="h-10 w-10 rounded-full bg-black/40 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {(activeStory.caption || activeStory.musicTitle) && (
          <div className="absolute bottom-0 inset-x-0 p-5 bg-gradient-to-t from-black/85 via-black/45 to-transparent space-y-3">
            {activeStory.caption && (
              <p className="text-sm sm:text-base text-white font-medium leading-relaxed">
                {activeStory.caption}
              </p>
            )}
            {activeStory.musicTitle && (
              <MusicBar
                playKey={`story-${activeStory.id}`}
                musicTrackId={activeStory.musicTrackId}
                musicTitle={activeStory.musicTitle}
                musicArtist={activeStory.musicArtist}
                musicUrl={activeStory.musicUrl}
                overlay
              />
            )}
          </div>
        )}
      </div>

      {currentIndex < stories.length - 1 && (
        <button
          type="button"
          onClick={() => onSelectStory(stories[currentIndex + 1])}
          aria-label="Siguiente historia"
          className="hidden sm:flex absolute right-6 h-11 w-11 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center transition-colors cursor-pointer z-20"
        >
          <ChevronRight className="h-6 w-6" />
        </button>
      )}
    </div>
  );
}
