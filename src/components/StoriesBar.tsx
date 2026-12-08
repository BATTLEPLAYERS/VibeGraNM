import { Lock, Plus, Radio } from 'lucide-react';
import {
  MIN_LIVE_FOLLOWERS,
  type LiveStreamItem,
  type StoryItem,
  type UserProfile,
  type VerifiedBadgeType,
} from '../types/vibegranm';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

interface StoriesBarProps {
  stories: StoryItem[];
  liveStreams: LiveStreamItem[];
  currentUser: UserProfile;
  badgeByUid?: Map<string, VerifiedBadgeType>;
  seenStoryIds: Set<string>;
  onOpenStory: (story: StoryItem) => void;
  onCreateStory: () => void;
  onOpenLiveStudio: () => void;
  onOpenLiveViewer: (liveId: string) => void;
}

export function StoriesBar({
  stories,
  liveStreams,
  currentUser,
  badgeByUid,
  seenStoryIds,
  onOpenStory,
  onCreateStory,
  onOpenLiveStudio,
  onOpenLiveViewer,
}: StoriesBarProps) {
  const canGoLive = (currentUser.followersCount ?? 0) >= MIN_LIVE_FOLLOWERS;

  return (
    <section
      aria-label="Historias y Live de VibeGraNM"
      className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#13191E] px-4 py-3.5"
    >
      <div
        data-no-swipe="true"
        className="flex items-center gap-4 overflow-x-auto no-scrollbar"
      >
        {/* Go Live Button (Locked below 10 followers, Unlocked at 10+) */}
        <button
          type="button"
          onClick={onOpenLiveStudio}
          className="flex flex-col items-center gap-1.5 shrink-0 min-w-[68px] group cursor-pointer"
        >
          <div
            className={`relative h-14 w-14 rounded-full flex items-center justify-center transition-transform duration-150 group-hover:scale-105 ${
              canGoLive
                ? 'bg-gradient-to-tr from-rose-600 via-rose-500 to-amber-500 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-dashed border-slate-300 dark:border-slate-600'
            }`}
          >
            <Radio className="h-6 w-6" />
            {!canGoLive && (
              <span className="absolute bottom-0 right-0 h-5 w-5 rounded-full bg-slate-800 text-white border-2 border-white dark:border-[#13191E] flex items-center justify-center">
                <Lock className="h-2.5 w-2.5" />
              </span>
            )}
          </div>
          <span className="text-xs text-slate-700 dark:text-slate-300 font-semibold truncate max-w-[74px]">
            Hacer Live
          </span>
        </button>

        {/* Active Live Broadcasts */}
        {liveStreams.map((live) => (
          <button
            key={live.id}
            type="button"
            onClick={() => onOpenLiveViewer(live.id)}
            className="flex flex-col items-center gap-1.5 shrink-0 min-w-[68px] group cursor-pointer"
          >
            <div className="relative p-[2.5px] rounded-full bg-gradient-to-tr from-rose-600 via-pink-500 to-amber-400 transition-transform duration-150 group-hover:scale-105">
              <div className="p-[2px] rounded-full bg-white dark:bg-[#13191E]">
                <Avatar src={live.hostAvatar} name={live.hostUsername} size="md" />
              </div>
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded-md bg-rose-600 text-white text-[9px] font-bold tracking-wide">
                LIVE
              </span>
            </div>
            <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-rose-600 dark:text-rose-400 max-w-[78px]">
              <span className="truncate">{live.hostUsername}</span>
              <VerifiedBadge badge={badgeByUid?.get(live.hostId)} size="xs" />
            </span>
          </button>
        ))}

        {/* Create Story Button */}
        <button
          type="button"
          onClick={onCreateStory}
          className="flex flex-col items-center gap-1.5 shrink-0 min-w-[68px] group cursor-pointer"
        >
          <div className="relative p-[2.5px] rounded-full border border-dashed border-teal-600/60 dark:border-teal-400/60 group-hover:border-teal-600 transition-colors">
            <div className="p-[2px] rounded-full bg-white dark:bg-[#13191E]">
              <Avatar src={currentUser.avatarUrl} name={currentUser.displayName} size="md" />
            </div>
            <span className="absolute bottom-0 right-0 h-5 w-5 rounded-full bg-teal-700 text-white border-2 border-white dark:border-[#13191E] flex items-center justify-center">
              <Plus className="h-3 w-3" />
            </span>
          </div>
          <span className="text-xs text-slate-700 dark:text-slate-300 font-medium truncate max-w-[72px]">
            Tu historia
          </span>
        </button>

        {/* Stories */}
        {stories.map((story) => {
          const isSeen = seenStoryIds.has(story.id);
          const badge = badgeByUid?.get(story.authorId) || 'none';
          return (
            <button
              key={story.id}
              type="button"
              onClick={() => onOpenStory(story)}
              className="flex flex-col items-center gap-1.5 shrink-0 min-w-[68px] group cursor-pointer"
            >
              <div className="transition-transform duration-150 group-hover:scale-105">
                <Avatar
                  src={story.authorAvatar}
                  name={story.authorUsername}
                  size="md"
                  hasStory
                  storySeen={isSeen}
                />
              </div>
              <span className="inline-flex items-center gap-0.5 text-xs text-slate-700 dark:text-slate-300 max-w-[78px]">
                <span className="truncate">{story.authorUsername}</span>
                <VerifiedBadge badge={badge} size="xs" />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
