import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { Eye, Send, Volume2, VolumeX, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  addLiveComment,
  joinLiveAsViewer,
  leaveLiveAsViewer,
  updateLivePeerAsViewer,
} from '../services/vibegranmService';
import {
  MAX_LIMITS,
  type LivePeerItem,
  type LiveStreamItem,
  type PostComment,
  type UserProfile,
  type VerifiedBadgeType,
} from '../types/vibegranm';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

interface LiveViewerModalProps {
  liveId: string;
  currentUser: UserProfile;
  badgeByUid?: Map<string, VerifiedBadgeType>;
  onClose: () => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export function LiveViewerModal({
  liveId,
  currentUser,
  badgeByUid,
  onClose,
}: LiveViewerModalProps) {
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const appliedOfferRef = useRef(false);
  const appliedHostCandidatesRef = useRef(0);

  const [liveDoc, setLiveDoc] = useState<LiveStreamItem | null>(null);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [muted, setMuted] = useState(false);
  const [hasRemoteStream, setHasRemoteStream] = useState(false);
  const [chatText, setChatText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    const pc = new RTCPeerConnection(RTC_CONFIG);
    pcRef.current = pc;

    const viewerCandidates: string[] = [];
    let flushTimer: number | null = null;

    pc.ontrack = (event) => {
      const [remoteStream] = event.streams;
      if (remoteStream && remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
        remoteVideoRef.current.muted = false;
        void remoteVideoRef.current.play().catch(() => {
          if (remoteVideoRef.current) {
            remoteVideoRef.current.muted = true;
            setMuted(true);
            void remoteVideoRef.current.play().catch(() => undefined);
          }
        });
        setHasRemoteStream(true);
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && viewerCandidates.length < 25) {
        viewerCandidates.push(JSON.stringify(event.candidate.toJSON()));
        if (flushTimer !== null) window.clearTimeout(flushTimer);
        flushTimer = window.setTimeout(() => {
          void updateLivePeerAsViewer(liveId, currentUser.uid, {
            viewerCandidates: [...viewerCandidates],
          });
        }, 250);
      }
    };

    void joinLiveAsViewer(liveId, currentUser).catch(() => undefined);

    const unsubLive = onSnapshot(
      doc(db, 'lives', liveId),
      (snap) => {
        if (snap.exists()) {
          setLiveDoc({ id: snap.id, ...(snap.data() as Omit<LiveStreamItem, 'id'>) });
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, `lives/${liveId}`)
    );

    const unsubPeer = onSnapshot(
      doc(db, 'lives', liveId, 'peers', currentUser.uid),
      async (snap) => {
        if (!active || !snap.exists()) return;
        const peerData = snap.data() as LivePeerItem;

        if (peerData.offerSdp && !appliedOfferRef.current) {
          appliedOfferRef.current = true;
          try {
            await pc.setRemoteDescription(
              new RTCSessionDescription({ type: 'offer', sdp: peerData.offerSdp })
            );
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await updateLivePeerAsViewer(liveId, currentUser.uid, {
              answerSdp: answer.sdp || '',
              viewerCandidates,
              state: 'connected',
            });
          } catch {
            // Ignore negotiation race
          }
        }

        if (Array.isArray(peerData.hostCandidates)) {
          const prev = appliedHostCandidatesRef.current;
          const fresh = peerData.hostCandidates.slice(prev);
          if (fresh.length > 0) {
            appliedHostCandidatesRef.current = peerData.hostCandidates.length;
            fresh.forEach((raw) => {
              try {
                const parsed = JSON.parse(raw) as RTCIceCandidateInit;
                void pc.addIceCandidate(new RTCIceCandidate(parsed)).catch(() => undefined);
              } catch {
                // ignore invalid ICE
              }
            });
          }
        }
      },
      () => undefined
    );

    const commentsQuery = query(
      collection(db, 'lives', liveId, 'comments'),
      orderBy('createdAt', 'asc'),
      limit(80)
    );
    const unsubComments = onSnapshot(
      commentsQuery,
      (snap) => {
        setComments(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PostComment, 'id'>),
          }))
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `lives/${liveId}/comments`)
    );

    return () => {
      active = false;
      if (flushTimer !== null) window.clearTimeout(flushTimer);
      unsubLive();
      unsubPeer();
      unsubComments();
      pc.close();
      pcRef.current = null;
      void leaveLiveAsViewer(liveId, currentUser.uid);
    };
  }, [liveId, currentUser]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [comments.length]);

  function handleToggleSound() {
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (remoteVideoRef.current) {
      remoteVideoRef.current.muted = nextMuted;
      if (!nextMuted) {
        void remoteVideoRef.current.play().catch(() => undefined);
      }
    }
  }

  async function handleSendComment(e: FormEvent) {
    e.preventDefault();
    if (!chatText.trim() || sending || liveDoc?.status === 'ended') return;
    setSending(true);
    try {
      await addLiveComment(liveId, currentUser, chatText);
      setChatText('');
    } finally {
      setSending(false);
    }
  }

  const isEnded = liveDoc?.status === 'ended';

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Transmisión en vivo"
    >
      <div className="relative w-full h-dvh max-w-md bg-zinc-950 flex flex-col justify-between overflow-hidden">
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          muted={muted}
          className="absolute inset-0 w-full h-full object-cover"
        />

        {/* Top Bar */}
        <header className="relative z-10 p-4 bg-gradient-to-b from-black/80 via-black/40 to-transparent flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar
              src={liveDoc?.hostAvatar || ''}
              name={liveDoc?.hostDisplayName || 'Live'}
              size="sm"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold text-white truncate">
                  {liveDoc?.hostUsername || 'Conectando...'}
                </span>
                {liveDoc && (
                  <VerifiedBadge badge={badgeByUid?.get(liveDoc.hostId)} size="xs" />
                )}
              </div>
              <div className="flex items-center gap-2 text-xs text-white/80 tabular-nums">
                <span className={`font-bold ${isEnded ? 'text-slate-300' : 'text-rose-400'}`}>
                  {isEnded ? 'FINALIZADO' : 'EN VIVO'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Eye className="h-3.5 w-3.5" />
                  {liveDoc?.viewersCount ?? 0}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleSound}
              aria-label={muted ? 'Activar audio' : 'Silenciar audio'}
              className="h-10 w-10 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer"
            >
              {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Salir del Live"
              className="h-10 w-10 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Center Status */}
        <div className="relative z-10 px-6 text-center pointer-events-none">
          {isEnded ? (
            <div className="rounded-2xl bg-black/80 border border-white/15 p-5 text-white space-y-2 pointer-events-auto">
              <p className="font-display text-base font-bold">
                La transmisión en vivo ha finalizado
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 min-h-[40px] px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                Volver a VibeGraNM
              </button>
            </div>
          ) : !hasRemoteStream ? (
            <div className="inline-block rounded-2xl bg-black/65 px-4 py-3 text-xs text-white/90 space-y-1">
              <p className="font-semibold">{liveDoc?.title || 'Transmisión en vivo'}</p>
              <p className="text-white/70">Conectando señal de video y micrófono en vivo...</p>
            </div>
          ) : null}
        </div>

        {/* Live Chat Stream + Comment Input */}
        <div className="relative z-10 p-4 pt-12 bg-gradient-to-t from-black/90 via-black/55 to-transparent space-y-3">
          {liveDoc?.title && (
            <p className="text-xs font-medium text-white/85 truncate">{liveDoc.title}</p>
          )}

          <div className="max-h-52 overflow-y-auto space-y-2 pr-1 no-scrollbar">
            {comments.length === 0 ? (
              <p className="text-xs text-white/70">Sé el primero en comentar en este Live.</p>
            ) : (
              comments.map((c) => (
                <div
                  key={c.id}
                  className="flex items-start gap-2 rounded-xl bg-black/45 px-2.5 py-1.5 backdrop-blur-xs"
                >
                  <Avatar src={c.authorAvatar} name={c.authorUsername} size="xs" />
                  <div className="min-w-0 text-xs leading-relaxed text-white">
                    <span className="inline-flex items-center gap-1 font-semibold mr-1.5">
                      <span>@{c.authorUsername}</span>
                      <VerifiedBadge badge={badgeByUid?.get(c.authorId)} size="xs" />
                    </span>
                    <span className="text-white/95 break-words">{c.text}</span>
                  </div>
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>

          <form onSubmit={handleSendComment} className="flex items-center gap-2">
            <input
              type="text"
              value={chatText}
              disabled={isEnded}
              onChange={(e) => setChatText(e.target.value.slice(0, MAX_LIMITS.COMMENT_MAX))}
              placeholder={isEnded ? 'El Live ha terminado' : 'Comenta en el Live...'}
              className="flex-1 rounded-xl bg-black/60 border border-white/25 px-3.5 py-2.5 text-sm text-white placeholder:text-white/60 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!chatText.trim() || sending || isEnded}
              aria-label="Enviar comentario al Live"
              className="h-11 w-11 rounded-xl bg-teal-600 hover:bg-teal-700 text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
