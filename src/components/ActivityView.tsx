import { useState } from 'react';
import { Bell, Gift, Heart, MessageCircle, Radio, UserPlus } from 'lucide-react';
import { markActivityRead } from '../services/vibegranmService';
import { formatRelativeTime, type ActivityItem, type VerifiedBadgeType } from '../types/vibegranm';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

interface ActivityViewProps {
  items: ActivityItem[];
  currentUid: string;
  badgeByUid?: Map<string, VerifiedBadgeType>;
  onOpenProfile: (uid: string) => void;
  onOpenPostById: (postId: string) => void;
  onOpenLiveById?: (liveId: string) => void;
}

export function ActivityView({
  items,
  currentUid,
  badgeByUid,
  onOpenProfile,
  onOpenPostById,
  onOpenLiveById,
}: ActivityViewProps) {
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  async function handleEnableBrowserNotifications() {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
    } catch {
      // Ignore permission rejection
    }
  }

  async function handleSelect(item: ActivityItem) {
    if (!item.read) {
      await markActivityRead(currentUid, item.id);
    }
    if (item.type === 'live' && item.postId && onOpenLiveById) {
      onOpenLiveById(item.postId);
    } else if (item.postId) {
      onOpenPostById(item.postId);
    } else {
      onOpenProfile(item.actorId);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#13191E] overflow-hidden">
      <header className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Actividad reciente
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Avisos en vivo de me gusta, comentarios, seguidores y Live
          </p>
        </div>

        {notifPermission === 'default' && (
          <button
            type="button"
            onClick={handleEnableBrowserNotifications}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Bell className="h-3.5 w-3.5" />
            <span>Activar alertas</span>
          </button>
        )}
      </header>

      {items.length === 0 ? (
        <div className="p-12 text-center">
          <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Sin actividad todavía
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Cuando alguien dé me gusta, comente, te siga o inicie un Live lo verás aquí.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => handleSelect(item)}
                className={`w-full px-5 py-3.5 flex items-center gap-3.5 text-left transition-colors cursor-pointer ${
                  item.read
                    ? 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    : 'bg-teal-50/50 dark:bg-teal-950/20 hover:bg-teal-50 dark:hover:bg-teal-950/30'
                }`}
              >
                <Avatar src={item.actorAvatar} name={item.actorUsername} size="sm" />
                <div className="flex-1 min-w-0 text-sm">
                  <p className="text-slate-800 dark:text-slate-200">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-slate-100 mr-1.5">
                      <span>@{item.actorUsername}</span>
                      <VerifiedBadge badge={badgeByUid?.get(item.actorId)} size="xs" />
                    </span>
                    {item.type === 'like' && 'indicó que le gusta tu foto'}
                    {item.type === 'comment' && `comentó: "${item.snippet}"`}
                    {item.type === 'follow' && 'comenzó a seguirte'}
                    {item.type === 'live' && `está transmitiendo EN VIVO: "${item.snippet}"`}
                    {item.type === 'bot_gift' && `te regaló ${item.snippet}`}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {formatRelativeTime(item.createdAt)}
                  </p>
                </div>

                <span className="shrink-0 text-slate-400">
                  {item.type === 'like' && <Heart className="h-4 w-4 text-rose-500 fill-rose-500" />}
                  {item.type === 'comment' && <MessageCircle className="h-4 w-4 text-teal-600" />}
                  {item.type === 'follow' && <UserPlus className="h-4 w-4 text-amber-500" />}
                  {item.type === 'live' && <Radio className="h-4 w-4 text-rose-500" />}
                  {item.type === 'bot_gift' && <Gift className="h-4 w-4 text-teal-600" />}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
