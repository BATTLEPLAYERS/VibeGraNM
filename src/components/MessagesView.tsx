import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { MessageSquare, Send } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { getConversationId, sendDirectMessage } from '../services/vibegranmService';
import {
  formatRelativeTime,
  MAX_LIMITS,
  type ConversationItem,
  type DirectMessageItem,
  type UserProfile,
  type VerifiedBadgeType,
} from '../types/vibegranm';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

interface MessagesViewProps {
  currentUser: UserProfile;
  allUsers: UserProfile[];
  initialPartnerUid?: string | null;
}

export function MessagesView({
  currentUser,
  allUsers,
  initialPartnerUid = null,
}: MessagesViewProps) {
  const otherUsers = useMemo(
    () => allUsers.filter((u) => u.uid !== currentUser.uid),
    [allUsers, currentUser.uid]
  );

  const [selectedUid, setSelectedUid] = useState<string | null>(
    initialPartnerUid || otherUsers[0]?.uid || null
  );
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [messages, setMessages] = useState<DirectMessageItem[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialPartnerUid) {
      setSelectedUid(initialPartnerUid);
    } else if (!selectedUid && otherUsers[0]?.uid) {
      setSelectedUid(otherUsers[0].uid);
    }
  }, [initialPartnerUid, otherUsers, selectedUid]);

  useEffect(() => {
    const q = query(
      collection(db, 'conversations'),
      where('participants', 'array-contains', currentUser.uid),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setConversations(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ConversationItem, 'id'>),
          }))
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'conversations');
      }
    );
    return unsub;
  }, [currentUser.uid]);

  const activeConvId = selectedUid ? getConversationId(currentUser.uid, selectedUid) : null;
  const activeConversation = conversations.find((c) => c.id === activeConvId);
  const activePartner = otherUsers.find((u) => u.uid === selectedUid) || null;

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    const path = `conversations/${activeConvId}/messages`;
    const q = query(
      collection(db, 'conversations', activeConvId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMessages(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<DirectMessageItem, 'id'>),
          }))
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [activeConvId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!selectedUid || !draft.trim() || sending) return;
    setSending(true);
    try {
      await sendDirectMessage(
        currentUser.uid,
        selectedUid,
        draft,
        Boolean(activeConversation)
      );
      setDraft('');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#13191E] overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[560px]">
      <aside className="md:col-span-4 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 flex flex-col">
        <div className="px-4 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Mensajes directos
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Conversa en vivo con creadores en línea
          </p>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
          {otherUsers.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
              Cuando otros usuarios inicien sesión en VibeGraNM aparecerán aquí para chatear.
            </div>
          ) : (
            otherUsers.map((person) => {
              const conv = conversations.find(
                (c) => c.id === getConversationId(currentUser.uid, person.uid)
              );
              const active = selectedUid === person.uid;
              return (
                <button
                  key={person.uid}
                  type="button"
                  onClick={() => setSelectedUid(person.uid)}
                  className={`w-full px-4 py-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-teal-50/80 dark:bg-teal-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <Avatar src={person.avatarUrl} name={person.displayName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {person.username}
                      </p>
                      <VerifiedBadge
                        badge={(person.role === 'admin' ? 'yellow' : person.verifiedBadge) as VerifiedBadgeType}
                        size="xs"
                      />
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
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
              Selecciona a un creador de la lista para enviarle un mensaje en tiempo real.
            </p>
          </div>
        ) : (
          <>
            <header className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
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
            </header>

            <div className="flex-1 overflow-y-auto p-5 space-y-3 max-h-[380px]">
              {messages.length === 0 ? (
                <p className="text-center text-sm text-slate-500 dark:text-slate-400 py-10">
                  Envía el primer mensaje a @{activePartner.username}.
                </p>
              ) : (
                messages.map((m) => {
                  const mine = m.senderId === currentUser.uid;
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                          mine
                            ? 'bg-teal-700 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {m.text}
                      </div>
                      <span className="mt-1 text-[11px] text-slate-400 px-1">
                        {formatRelativeTime(m.createdAt)}
                      </span>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            <form
              onSubmit={handleSend}
              className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2.5"
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value.slice(0, MAX_LIMITS.MESSAGE_MAX))}
                placeholder={`Escribe a @${activePartner.username}...`}
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <button
                type="submit"
                disabled={!draft.trim() || sending}
                className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">Enviar</span>
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
