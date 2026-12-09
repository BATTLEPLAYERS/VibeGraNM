import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  MessageSquare,
  Plus,
  Send,
  Smile,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  deleteUserSticker,
  getConversationId,
  saveStickerToFavorites,
  sendDirectMessage,
  toggleStickerFavorite,
} from '../services/vibegranmService';
import {
  formatRelativeTime,
  MAX_LIMITS,
  type ConversationItem,
  type DirectMessageItem,
  type UserProfile,
  type UserStickerItem,
  type VerifiedBadgeType,
} from '../types/vibegranm';
import { Avatar } from './Avatar';
import { StickerCreatorModal } from './StickerCreatorModal';
import { VerifiedBadge } from './VerifiedBadge';

interface MessagesViewProps {
  currentUser: UserProfile;
  allUsers: UserProfile[];
  initialPartnerUid?: string | null;
  conversations: ConversationItem[];
  unreadConvIds?: Set<string>;
  onMarkConversationSeen?: (convId: string) => void;
}

interface OptimisticMessage extends DirectMessageItem {
  pendingId: string;
}

type StickerTrayTab = 'favorites' | 'mine';

export function MessagesView({
  currentUser,
  allUsers,
  initialPartnerUid = null,
  conversations,
  unreadConvIds,
  onMarkConversationSeen,
}: MessagesViewProps) {
  const convById = useMemo(() => {
    const map = new Map<string, ConversationItem>();
    for (const c of conversations) {
      map.set(c.id, c);
    }
    return map;
  }, [conversations]);

  const otherUsers = useMemo(() => {
    const list = allUsers.filter((u) => u.uid !== currentUser.uid);
    list.sort((a, b) => {
      const convA = convById.get(getConversationId(currentUser.uid, a.uid));
      const convB = convById.get(getConversationId(currentUser.uid, b.uid));
      const tsA = convA?.updatedAt?.toMillis?.() ?? 0;
      const tsB = convB?.updatedAt?.toMillis?.() ?? 0;
      if (tsA !== tsB) return tsB - tsA;
      return a.username.localeCompare(b.username);
    });
    return list;
  }, [allUsers, currentUser.uid, convById]);

  const [selectedUid, setSelectedUid] = useState<string | null>(
    initialPartnerUid || otherUsers[0]?.uid || null
  );
  const [messages, setMessages] = useState<DirectMessageItem[]>([]);
  const [optimisticMessages, setOptimisticMessages] = useState<OptimisticMessage[]>([]);
  const [draft, setDraft] = useState('');

  const [stickers, setStickers] = useState<UserStickerItem[]>([]);
  const [stickerTrayOpen, setStickerTrayOpen] = useState(false);
  const [stickerTab, setStickerTab] = useState<StickerTrayTab>('favorites');
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [savingFavoriteKey, setSavingFavoriteKey] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialPartnerUid) {
      setSelectedUid(initialPartnerUid);
    } else if (!selectedUid && otherUsers[0]?.uid) {
      setSelectedUid(otherUsers[0].uid);
    }
  }, [initialPartnerUid, otherUsers, selectedUid]);

  const activeConvId = selectedUid ? getConversationId(currentUser.uid, selectedUid) : null;
  const activeConversation = activeConvId ? convById.get(activeConvId) : undefined;
  const activePartner = otherUsers.find((u) => u.uid === selectedUid) || null;

  // Mark active conversation seen immediately whenever opened or updated
  useEffect(() => {
    if (!activeConvId || !onMarkConversationSeen) return;
    if (activeConversation && activeConversation.lastSenderId !== currentUser.uid) {
      onMarkConversationSeen(activeConvId);
    } else if (unreadConvIds?.has(activeConvId)) {
      onMarkConversationSeen(activeConvId);
    }
  }, [
    activeConvId,
    activeConversation?.updatedAt?.toMillis?.(),
    activeConversation?.lastSenderId,
    currentUser.uid,
    unreadConvIds,
    onMarkConversationSeen,
  ]);

  // Listen to the newest 80 messages in real time (desc + reverse fixes 60-oldest-message cap)
  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      setOptimisticMessages([]);
      return;
    }
    setOptimisticMessages([]);
    const path = `conversations/${activeConvId}/messages`;
    const q = query(
      collection(db, 'conversations', activeConvId, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(80)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<DirectMessageItem, 'id'>),
          }))
          .reverse();
        setMessages(docs);

        // Clear optimistic items once the server snapshot includes matching messages
        const recentOwn = docs.slice(-15).filter((m) => m.senderId === currentUser.uid);
        setOptimisticMessages((prev) =>
          prev.filter(
            (opt) =>
              !recentOwn.some(
                (real) =>
                  real.text === opt.text &&
                  (real.stickerUrl || '') === (opt.stickerUrl || '')
              )
          )
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [activeConvId, currentUser.uid]);

  // Listen to user's custom + favorite stickers in real time
  useEffect(() => {
    const stickersPath = `users/${currentUser.uid}/stickers`;
    const q = query(collection(db, 'users', currentUser.uid, 'stickers'), limit(80));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<UserStickerItem, 'id'>),
        }));
        items.sort(
          (a, b) =>
            (b.createdAt?.toMillis?.() ?? Date.now()) -
            (a.createdAt?.toMillis?.() ?? Date.now())
        );
        setStickers(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, stickersPath);
      }
    );
    return unsub;
  }, [currentUser.uid]);

  const renderedMessages = useMemo(
    () => [...messages, ...optimisticMessages],
    [messages, optimisticMessages]
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [renderedMessages.length, activeConvId]);

  const favoriteStickers = useMemo(
    () => stickers.filter((s) => s.isFavorite),
    [stickers]
  );

  const stickerByUrl = useMemo(() => {
    const map = new Map<string, UserStickerItem>();
    for (const s of stickers) {
      if (!map.has(s.imageUrl) || s.isFavorite) {
        map.set(s.imageUrl, s);
      }
    }
    return map;
  }, [stickers]);

  function handleSend(e: FormEvent) {
    e.preventDefault();
    const cleanText = draft.trim();
    if (!selectedUid || !cleanText) return;

    const tempId = `opt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setDraft('');
    setOptimisticMessages((prev) => [
      ...prev,
      {
        id: tempId,
        pendingId: tempId,
        senderId: currentUser.uid,
        text: cleanText,
      },
    ]);
    inputRef.current?.focus();

    void sendDirectMessage(
      currentUser.uid,
      selectedUid,
      cleanText,
      Boolean(activeConversation)
    ).catch((err) => {
      console.error('Error sending message:', err);
      setOptimisticMessages((prev) => prev.filter((item) => item.pendingId !== tempId));
    });
  }

  function handleSendSticker(sticker: UserStickerItem) {
    if (!selectedUid) return;
    const tempId = `opt_stk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setOptimisticMessages((prev) => [
      ...prev,
      {
        id: tempId,
        pendingId: tempId,
        senderId: currentUser.uid,
        text: sticker.label || 'Sticker',
        stickerUrl: sticker.imageUrl,
        stickerLabel: sticker.label,
      },
    ]);

    void sendDirectMessage(
      currentUser.uid,
      selectedUid,
      '',
      Boolean(activeConversation),
      {
        url: sticker.imageUrl,
        label: sticker.label,
      }
    ).catch((err) => {
      console.error('Error sending sticker:', err);
      setOptimisticMessages((prev) => prev.filter((item) => item.pendingId !== tempId));
    });
  }

  async function handleToggleFavoriteFromMessage(msg: DirectMessageItem) {
    if (!msg.stickerUrl || savingFavoriteKey === msg.id) return;
    setSavingFavoriteKey(msg.id);
    try {
      const existing = stickerByUrl.get(msg.stickerUrl);
      if (existing) {
        await toggleStickerFavorite(currentUser.uid, existing.id, !existing.isFavorite);
      } else {
        await saveStickerToFavorites(currentUser, {
          imageUrl: msg.stickerUrl,
          label: msg.stickerLabel || 'Sticker',
          creatorId: msg.senderId,
          creatorUsername:
            msg.senderId === currentUser.uid
              ? currentUser.username
              : activePartner?.username || currentUser.username,
        });
      }
    } finally {
      setSavingFavoriteKey(null);
    }
  }

  const displayedTrayStickers = stickerTab === 'favorites' ? favoriteStickers : stickers;

  return (
    <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#13191E] overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[560px]">
      <aside className="md:col-span-4 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 flex flex-col">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Mensajes directos
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Entrega instantánea y stickers personalizados
          </p>
        </div>

        <div className="max-h-[190px] md:max-h-[520px] flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
          {otherUsers.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
              Cuando otros usuarios inicien sesión en VibeGraNM aparecerán aquí para chatear.
            </div>
          ) : (
            otherUsers.map((person) => {
              const convId = getConversationId(currentUser.uid, person.uid);
              const conv = convById.get(convId);
              const active = selectedUid === person.uid;
              const isUnread = Boolean(unreadConvIds?.has(convId));
              return (
                <button
                  key={person.uid}
                  type="button"
                  onClick={() => {
                    setSelectedUid(person.uid);
                    onMarkConversationSeen?.(convId);
                  }}
                  className={`w-full min-h-[56px] px-4 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-teal-50/80 dark:bg-teal-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <Avatar src={person.avatarUrl} name={person.displayName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {person.username}
                        </p>
                        <VerifiedBadge
                          badge={(person.role === 'admin' ? 'yellow' : person.verifiedBadge) as VerifiedBadgeType}
                          size="xs"
                        />
                      </div>
                      {isUnread && (
                        <span
                          aria-label="Mensaje sin leer"
                          className="h-2.5 w-2.5 rounded-full bg-teal-600 shrink-0"
                        />
                      )}
                    </div>
                    <p
                      className={`text-xs truncate ${
                        isUnread
                          ? 'font-semibold text-slate-900 dark:text-slate-100'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {conv?.lastMessage || person.displayName}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      <section className="md:col-span-8 flex flex-col">
        {!activePartner ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="h-14 w-14 rounded-2xl bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400 flex items-center justify-center mb-3">
              <MessageSquare className="h-6 w-6" />
            </div>
            <p className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Tus conversaciones en VibeGraNM
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-xs">
              Selecciona a un creador de la lista para enviar mensajes y stickers en tiempo real.
            </p>
          </div>
        ) : (
          <>
            <header className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar src={activePartner.avatarUrl} name={activePartner.displayName} size="sm" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {activePartner.displayName}
                    </p>
                    <VerifiedBadge
                      badge={(activePartner.role === 'admin' ? 'yellow' : activePartner.verifiedBadge) as VerifiedBadgeType}
                      size="xs"
                    />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    @{activePartner.username}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreatorOpen(true)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Crear sticker</span>
              </button>
            </header>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 max-h-[360px]">
              {renderedMessages.length === 0 ? (
                <p className="text-center text-sm text-slate-500 dark:text-slate-400 py-10">
                  Envía el primer mensaje o sticker a @{activePartner.username}.
                </p>
              ) : (
                renderedMessages.map((m) => {
                  const mine = m.senderId === currentUser.uid;
                  const savedSticker = m.stickerUrl ? stickerByUrl.get(m.stickerUrl) : undefined;
                  const isFavSticker = Boolean(savedSticker?.isFavorite);
                  const isPending = 'pendingId' in m;

                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                    >
                      {m.stickerUrl ? (
                        <div
                          className={`flex items-end gap-1.5 ${
                            mine ? 'flex-row-reverse' : 'flex-row'
                          }`}
                        >
                          <img
                            src={m.stickerUrl}
                            alt={m.stickerLabel || 'Sticker'}
                            className="w-32 h-32 sm:w-36 sm:h-36 object-contain drop-shadow-sm select-none"
                          />
                          {!isPending && (
                            <button
                              type="button"
                              onClick={() => void handleToggleFavoriteFromMessage(m)}
                              disabled={savingFavoriteKey === m.id}
                              title={
                                isFavSticker
                                  ? 'Quitar sticker de favoritos'
                                  : 'Agregar sticker a favoritos'
                              }
                              aria-label={
                                isFavSticker
                                  ? 'Quitar sticker de favoritos'
                                  : 'Agregar sticker a favoritos'
                              }
                              className={`min-h-[38px] min-w-[38px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                                isFavSticker
                                  ? 'border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-500'
                                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F12] text-slate-400 hover:text-amber-500'
                              }`}
                            >
                              <Star
                                className={`h-4 w-4 ${isFavSticker ? 'fill-amber-500' : ''}`}
                              />
                            </button>
                          )}
                        </div>
                      ) : (
                        <div
                          className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                            mine
                              ? 'bg-teal-700 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {m.text}
                        </div>
                      )}
                      <span className="mt-1 text-[11px] text-slate-400 px-1">
                        {isPending ? 'Enviando...' : formatRelativeTime(m.createdAt)}
                      </span>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Sticker Picker Tray (Favoritos + Mis stickers + Crear) */}
            {stickerTrayOpen && (
              <div
                data-no-swipe="true"
                className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0B0F12] p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    <button
                      type="button"
                      onClick={() => setStickerTab('favorites')}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                        stickerTab === 'favorites'
                          ? 'bg-amber-500 text-white'
                          : 'bg-white dark:bg-[#13191E] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${
                          stickerTab === 'favorites' ? 'fill-white' : 'text-amber-500'
                        }`}
                      />
                      <span>Favoritos ({favoriteStickers.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStickerTab('mine')}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                        stickerTab === 'mine'
                          ? 'bg-teal-700 text-white'
                          : 'bg-white dark:bg-[#13191E] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Smile className="h-3.5 w-3.5" />
                      <span>Todos ({stickers.length})</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setCreatorOpen(true)}
                      className="min-h-[38px] px-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Nuevo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStickerTrayOpen(false)}
                      aria-label="Cerrar bandeja de stickers"
                      className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {displayedTrayStickers.length === 0 ? (
                  <div className="py-5 text-center space-y-2">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {stickerTab === 'favorites'
                        ? 'Aún no tienes stickers en Favoritos. Toca la estrella en cualquier sticker para guardarlo aquí.'
                        : 'Aún no has creado stickers personalizados.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setCreatorOpen(true)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Crear mi primer sticker</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 max-h-44 overflow-y-auto pr-1">
                    {displayedTrayStickers.map((stk) => (
                      <div
                        key={stk.id}
                        className="relative group rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13191E] p-1.5 flex items-center justify-center"
                      >
                        <button
                          type="button"
                          onClick={() => handleSendSticker(stk)}
                          title={`Enviar ${stk.label}`}
                          className="w-full aspect-square flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-transform active:scale-95 cursor-pointer p-1"
                        >
                          <img
                            src={stk.imageUrl}
                            alt={stk.label}
                            className="w-full h-full object-contain"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void toggleStickerFavorite(currentUser.uid, stk.id, !stk.isFavorite)
                          }
                          aria-label={
                            stk.isFavorite ? 'Quitar de favoritos' : 'Agregar a favoritos'
                          }
                          className="absolute top-1 right-1 h-6 w-6 rounded-lg bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer"
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${
                              stk.isFavorite ? 'text-amber-500 fill-amber-500' : 'text-slate-400'
                            }`}
                          />
                        </button>
                        {stickerTab === 'mine' && (
                          <button
                            type="button"
                            onClick={() => void deleteUserSticker(currentUser.uid, stk.id)}
                            aria-label="Eliminar sticker"
                            className="absolute top-1 left-1 h-6 w-6 rounded-lg bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <form
              onSubmit={handleSend}
              className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
            >
              <button
                type="button"
                onClick={() => setStickerTrayOpen((prev) => !prev)}
                aria-label="Abrir stickers y favoritos"
                className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  stickerTrayOpen
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Smile className="h-5 w-5" />
              </button>
              <input
                ref={inputRef}
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value.slice(0, MAX_LIMITS.MESSAGE_MAX))}
                placeholder={`Escribe a @${activePartner.username}...`}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] px-4 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                className="min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">Enviar</span>
              </button>
            </form>
          </>
        )}
      </section>

      {creatorOpen && (
        <StickerCreatorModal
          currentUser={currentUser}
          onClose={() => setCreatorOpen(false)}
          onCreated={(created) => {
            setStickerTrayOpen(true);
            setStickerTab(created.isFavorite ? 'favorites' : 'mine');
          }}
        />
      )}
    </div>
  );
}
