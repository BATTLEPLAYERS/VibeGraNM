import { useEffect, useState } from 'react';
import { Bell, Gift, Heart, MessageCircle, Radio, UserPlus, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { ActivityItem, VerifiedBadgeType } from '../types/vibegranm';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

export interface IncomingMessageToast {
  convId: string;
  senderUid: string;
  senderUsername: string;
  senderAvatar: string;
  text: string;
  ts: number;
}

interface NotificationToastProps {
  item: ActivityItem | null;
  badge?: VerifiedBadgeType;
  onSelect: (item: ActivityItem) => void;
  onDismiss: () => void;
  messageToast?: IncomingMessageToast | null;
  messageBadge?: VerifiedBadgeType;
  onSelectMessage?: (toast: IncomingMessageToast) => void;
  onDismissMessage?: () => void;
}

export function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [587.33, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.2);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 500);
  } catch {
    // Ignore autoplay audio restrictions
  }
}

export function NotificationToast({
  item,
  badge = 'none',
  onSelect,
  onDismiss,
  messageToast = null,
  messageBadge = 'none',
  onSelectMessage,
  onDismissMessage,
}: NotificationToastProps) {
  const [visibleId, setVisibleId] = useState<string | null>(null);
  const [visibleMsgKey, setVisibleMsgKey] = useState<string | null>(null);

  useEffect(() => {
    if (!item) {
      setVisibleId(null);
      return;
    }
    setVisibleId(item.id);
    const timer = window.setTimeout(() => {
      onDismiss();
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [item, onDismiss]);

  useEffect(() => {
    if (!messageToast) {
      setVisibleMsgKey(null);
      return;
    }
    const key = `${messageToast.convId}_${messageToast.ts}`;
    setVisibleMsgKey(key);
    const timer = window.setTimeout(() => {
      onDismissMessage?.();
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [messageToast, onDismissMessage]);

  const description = item
    ? item.type === 'like'
      ? 'le gustó tu foto'
      : item.type === 'comment'
      ? `comentó: "${item.snippet}"`
      : item.type === 'follow'
      ? 'comenzó a seguirte'
      : item.type === 'bot_gift'
      ? `te regaló ${item.snippet}`
      : `inició un Live: "${item.snippet}"`
    : '';

  const showActivity = Boolean(item && visibleId === item.id);
  const currentMsgKey = messageToast ? `${messageToast.convId}_${messageToast.ts}` : null;
  const showMessage = Boolean(!showActivity && messageToast && visibleMsgKey === currentMsgKey);

  return (
    <AnimatePresence>
      {showActivity && item && (
        <motion.div
          key={`act_${item.id}`}
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          transition={{ duration: 0.2 }}
          className="fixed top-14 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md pointer-events-auto"
          role="status"
          aria-live="polite"
        >
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#182026]/95 backdrop-blur-md shadow-xl p-3 flex items-center gap-3">
            <button
              type="button"
              onClick={() => onSelect(item)}
              className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
            >
              <Avatar src={item.actorAvatar} name={item.actorUsername} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <span className="truncate">@{item.actorUsername}</span>
                  <VerifiedBadge badge={badge} size="xs" />
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  {description}
                </p>
              </div>
              <span className="shrink-0">
                {item.type === 'like' && <Heart className="h-4 w-4 text-rose-500 fill-rose-500" />}
                {item.type === 'comment' && <MessageCircle className="h-4 w-4 text-teal-600" />}
                {item.type === 'follow' && <UserPlus className="h-4 w-4 text-amber-500" />}
                {item.type === 'live' && <Radio className="h-4 w-4 text-rose-500" />}
                {item.type === 'bot_gift' && <Gift className="h-4 w-4 text-teal-600" />}
                {!item.type && <Bell className="h-4 w-4 text-teal-600" />}
              </span>
            </button>

            <button
              type="button"
              onClick={onDismiss}
              aria-label="Cerrar notificación"
              className="h-8 w-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </motion.div>
      )}

      {showMessage && messageToast && (
        <motion.div
          key={`msg_${currentMsgKey}`}
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          transition={{ duration: 0.2 }}
          className="fixed top-14 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md pointer-events-auto"
          role="status"
          aria-live="polite"
        >
          <div className="rounded-2xl border border-teal-200 dark:border-teal-800 bg-white/95 dark:bg-[#182026]/95 backdrop-blur-md shadow-xl p-3 flex items-center gap-3">
            <button
              type="button"
              onClick={() => onSelectMessage?.(messageToast)}
              className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
            >
              <Avatar
                src={messageToast.senderAvatar}
                name={messageToast.senderUsername}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <span className="truncate">@{messageToast.senderUsername}</span>
                  <VerifiedBadge badge={messageBadge} size="xs" />
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  {messageToast.text}
                </p>
              </div>
              <span className="shrink-0">
                <MessageCircle className="h-4 w-4 text-teal-600" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onDismissMessage?.()}
              aria-label="Cerrar notificación de mensaje"
              className="h-8 w-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
