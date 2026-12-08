import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  Eye,
  Lock,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  Send,
  Users,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  addLiveComment,
  endLiveStream,
  startLiveStream,
  updateLivePeerAsHost,
} from '../services/vibegranmService';
import {
  MAX_LIMITS,
  MIN_LIVE_FOLLOWERS,
  type LivePeerItem,
  type LiveStreamItem,
  type PostComment,
  type UserProfile,
  type VerifiedBadgeType,
} from '../types/vibegranm';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

interface LiveStudioModalProps {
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

export function LiveStudioModal({
  currentUser,
  badgeByUid,
  onClose,
}: LiveStudioModalProps) {
  const followersCount = currentUser.followersCount ?? 0;
  const canGoLive = followersCount >= MIN_LIVE_FOLLOWERS;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const peerConnsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const appliedAnswersRef = useRef<Set<string>>(new Set());
  const appliedCandidateCountRef = useRef<Map<string, number>>(new Map());
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const activeLiveIdRef = useRef<string | null>(null);

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [micMuted, setMicMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [mediaError, setMediaError] = useState('');
  const [startingMedia, setStartingMedia] = useState(true);

  const [title, setTitle] = useState('');
  const [startingLive, setStartingLive] = useState(false);
  const [liveId, setLiveId] = useState<string | null>(null);
  const [liveDoc, setLiveDoc] = useState<LiveStreamItem | null>(null);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  // Close all peers and end live safely
  function cleanupAllMediaAndPeers() {
    peerConnsRef.current.forEach((pc) => pc.close());
    peerConnsRef.current.clear();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }

  // Acquire camera + microphone when user meets the 10-follower requirement
  useEffect(() => {
    if (!canGoLive) return;
    let active = true;
    let audioCtx: AudioContext | null = null;
    let rafId = 0;

    async function initMedia() {
      setStartingMedia(true);
      setMediaError('');

      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaError('Tu navegador no admite cámara y micrófono en vivo.');
        setStartingMedia(false);
        return;
      }

      try {
        const nextStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode }, width: { ideal: 720 }, height: { ideal: 1280 } },
          audio: { echoCancellation: true, noiseSuppression: true },
        });

        if (!active) {
          nextStream.getTracks().forEach((t) => t.stop());
          return;
        }

        // Preserve mute state across camera flips
        nextStream.getAudioTracks().forEach((track) => {
          track.enabled = !micMuted;
        });

        // Replace tracks seamlessly if already live with connected peers
        if (streamRef.current) {
          const newVideoTrack = nextStream.getVideoTracks()[0];
          const newAudioTrack = nextStream.getAudioTracks()[0];
          peerConnsRef.current.forEach((pc) => {
            pc.getSenders().forEach((sender) => {
              if (sender.track?.kind === 'video' && newVideoTrack) {
                void sender.replaceTrack(newVideoTrack);
              }
              if (sender.track?.kind === 'audio' && newAudioTrack) {
                void sender.replaceTrack(newAudioTrack);
              }
            });
          });
          streamRef.current.getTracks().forEach((t) => t.stop());
        }

        streamRef.current = nextStream;
        if (videoRef.current) {
          videoRef.current.srcObject = nextStream;
          await videoRef.current.play().catch(() => undefined);
        }

        // Setup microphone volume meter
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx && nextStream.getAudioTracks().length > 0) {
          audioCtx = new AudioCtx();
          const source = audioCtx.createMediaStreamSource(nextStream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 128;
          source.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);

          const tick = () => {
            if (!active) return;
            analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i += 1) {
              sum += dataArray[i];
            }
            const avg = sum / dataArray.length;
            setMicLevel(Math.min(1, avg / 60));
            rafId = window.requestAnimationFrame(tick);
          };
          tick();
        }
      } catch {
        if (active) {
          setMediaError(
            'No pudimos acceder a tu cámara o micrófono. Concede ambos permisos para transmitir en vivo.'
          );
        }
      } finally {
        if (active) setStartingMedia(false);
      }
    }

    void initMedia();

    return () => {
      active = false;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (audioCtx) void audioCtx.close().catch(() => undefined);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canGoLive, facingMode]);

  // Cleanup everything on modal unmount
  useEffect(() => {
    return () => {
      if (activeLiveIdRef.current) {
        void endLiveStream(activeLiveIdRef.current);
      }
      cleanupAllMediaAndPeers();
    };
  }, []);

  // Listen to live doc, live chat comments, and WebRTC peers once broadcast starts
  useEffect(() => {
    if (!liveId) return;
    activeLiveIdRef.current = liveId;

    const unsubLive = onSnapshot(
      collection(db, 'lives'),
      (snap) => {
        const match = snap.docs.find((d) => d.id === liveId);
        if (match) {
          setLiveDoc({ id: match.id, ...(match.data() as Omit<LiveStreamItem, 'id'>) });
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

    const peersQuery = query(collection(db, 'lives', liveId, 'peers'), limit(25));
    const unsubPeers = onSnapshot(
      peersQuery,
      (snap) => {
        const activeIds = new Set<string>();
        snap.docs.forEach((docSnap) => {
          const peerData = docSnap.data() as LivePeerItem;
          const viewerId = docSnap.id;
          activeIds.add(viewerId);

          if (!peerConnsRef.current.has(viewerId) && peerData.state === 'joining') {
            void createPeerOffer(liveId, viewerId);
          } else {
            const pc = peerConnsRef.current.get(viewerId);
            if (pc && peerData.answerSdp && !appliedAnswersRef.current.has(viewerId)) {
              appliedAnswersRef.current.add(viewerId);
              void pc
                .setRemoteDescription(
                  new RTCSessionDescription({ type: 'answer', sdp: peerData.answerSdp })
                )
                .catch(() => undefined);
            }
            if (pc && Array.isArray(peerData.viewerCandidates)) {
              const prevCount = appliedCandidateCountRef.current.get(viewerId) || 0;
              const fresh = peerData.viewerCandidates.slice(prevCount);
              if (fresh.length > 0) {
                appliedCandidateCountRef.current.set(viewerId, peerData.viewerCandidates.length);
                fresh.forEach((raw) => {
                  try {
                    const parsed = JSON.parse(raw) as RTCIceCandidateInit;
                    void pc.addIceCandidate(new RTCIceCandidate(parsed)).catch(() => undefined);
                  } catch {
                    // ignore malformed candidate
                  }
                });
              }
            }
          }
        });

        // Clean up peers that left
        peerConnsRef.current.forEach((pc, viewerId) => {
          if (!activeIds.has(viewerId)) {
            pc.close();
            peerConnsRef.current.delete(viewerId);
            appliedAnswersRef.current.delete(viewerId);
            appliedCandidateCountRef.current.delete(viewerId);
          }
        });
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `lives/${liveId}/peers`)
    );

    return () => {
      unsubLive();
      unsubComments();
      unsubPeers();
    };
  }, [liveId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [comments.length]);

  async function createPeerOffer(currentLiveId: string, viewerId: string) {
    const stream = streamRef.current;
    if (!stream) return;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    peerConnsRef.current.set(viewerId, pc);

    stream.getTracks().forEach((track) => {
      pc.addTrack(track, stream);
    });

    const gatheredCandidates: string[] = [];
    let flushTimer: number | null = null;

    pc.onicecandidate = (event) => {
      if (event.candidate && gatheredCandidates.length < 25) {
        gatheredCandidates.push(JSON.stringify(event.candidate.toJSON()));
        if (flushTimer !== null) window.clearTimeout(flushTimer);
        flushTimer = window.setTimeout(() => {
          void updateLivePeerAsHost(currentLiveId, viewerId, {
            hostCandidates: [...gatheredCandidates],
          });
        }, 250);
      }
    };

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await updateLivePeerAsHost(currentLiveId, viewerId, {
        offerSdp: offer.sdp || '',
        hostCandidates: gatheredCandidates,
        state: 'offered',
      });
    } catch {
      pc.close();
      peerConnsRef.current.delete(viewerId);
    }
  }

  function handleToggleMic() {
    const nextMuted = !micMuted;
    setMicMuted(nextMuted);
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
    }
  }

  async function handleStartLive() {
    if (!canGoLive || startingLive || liveId || mediaError) return;
    setStartingLive(true);
    try {
      const id = await startLiveStream(currentUser, title);
      activeLiveIdRef.current = id;
      setLiveId(id);
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'No se pudo iniciar el Live.');
    } finally {
      setStartingLive(false);
    }
  }

  async function handleFinishAndClose() {
    const id = activeLiveIdRef.current;
    activeLiveIdRef.current = null;
    if (id) {
      await endLiveStream(id).catch(() => undefined);
    }
    cleanupAllMediaAndPeers();
    onClose();
  }

  async function handleSendChat(e: FormEvent) {
    e.preventDefault();
    if (!liveId || !chatDraft.trim() || sendingChat) return;
    setSendingChat(true);
    try {
      await addLiveComment(liveId, currentUser, chatDraft);
      setChatDraft('');
    } finally {
      setSendingChat(false);
    }
  }

  // Locked screen if the user has fewer than 10 followers
  if (!canGoLive) {
    const progressPct = Math.min(100, Math.round((followersCount / MIN_LIVE_FOLLOWERS) * 100));
    const remaining = Math.max(0, MIN_LIVE_FOLLOWERS - followersCount);
    return (
      <div
        className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Requisito para hacer Live"
      >
        <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#13191E] border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4 shadow-2xl">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <Lock className="h-7 w-7" />
          </div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            Desbloquea los Live con {MIN_LIVE_FOLLOWERS} seguidores
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Solo puedes transmitir en vivo cuando alcances {MIN_LIVE_FOLLOWERS} seguidores en VibeGraNM.
            Actualmente te faltan <strong className="text-slate-900 dark:text-slate-100">{remaining}</strong>.
          </p>

          <div className="space-y-2 text-left">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-teal-600" />
                Progreso de seguidores
              </span>
              <span>
                {followersCount} / {MIN_LIVE_FOLLOWERS}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-teal-600 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="Estudio de transmisión en vivo"
    >
      <div className="relative w-full h-dvh max-w-md bg-zinc-950 flex flex-col justify-between overflow-hidden">
        {/* Live Camera Feed */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-cover ${
            facingMode === 'user' ? '-scale-x-100' : ''
          }`}
        />

        {/* Top Bar with Contrast Scrim */}
        <header className="relative z-10 p-4 bg-gradient-to-b from-black/80 via-black/40 to-transparent flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar src={currentUser.avatarUrl} name={currentUser.displayName} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold text-white truncate">
                  {currentUser.username}
                </span>
                <VerifiedBadge badge={badgeByUid?.get(currentUser.uid)} size="xs" />
              </div>
              <div className="flex items-center gap-2 text-xs text-white/80 tabular-nums">
                {liveId ? (
                  <>
                    <span className="font-bold text-rose-400">EN VIVO</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-3.5 w-3.5" />
                      {liveDoc?.viewersCount ?? 0}
                    </span>
                  </>
                ) : (
                  <span>Vista previa</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleMic}
              aria-label={micMuted ? 'Activar micrófono' : 'Silenciar micrófono'}
              className={`min-h-[40px] px-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                micMuted ? 'bg-rose-600 text-white' : 'bg-black/55 text-white hover:bg-black/75'
              }`}
            >
              {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-emerald-400" />}
              {!micMuted && (
                <span className="flex items-end gap-0.5 h-3" aria-hidden="true">
                  {[0.2, 0.45, 0.75].map((threshold, idx) => (
                    <span
                      key={idx}
                      className={`w-0.5 rounded-full transition-all ${
                        micLevel >= threshold ? 'bg-emerald-400 h-3' : 'bg-white/35 h-1.5'
                      }`}
                    />
                  ))}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'))
              }
              aria-label="Voltear cámara"
              className="h-10 w-10 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleFinishAndClose}
              aria-label={liveId ? 'Finalizar Live' : 'Cerrar'}
              className="min-h-[40px] px-3 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="h-4 w-4" />
              <span>{liveId ? 'Finalizar' : 'Salir'}</span>
            </button>
          </div>
        </header>

        {/* Center Status / Error */}
        <div className="relative z-10 px-6 text-center pointer-events-none">
          {startingMedia && (
            <p className="text-sm font-medium text-white bg-black/60 rounded-xl px-4 py-2 inline-block">
              Activando cámara y micrófono...
            </p>
          )}
          {mediaError && (
            <p className="text-xs text-rose-200 bg-black/85 border border-rose-500/40 rounded-2xl p-4 leading-relaxed">
              {mediaError}
            </p>
          )}
        </div>

        {/* Bottom Controls + Live Incoming Chat Overlay */}
        <div className="relative z-10 p-4 pt-12 bg-gradient-to-t from-black/90 via-black/55 to-transparent space-y-3">
          {!liveId ? (
            <div className="space-y-3">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value.slice(0, MAX_LIMITS.LIVE_TITLE_MAX))}
                placeholder="Título de tu Live (opcional)..."
                className="w-full rounded-xl bg-black/60 border border-white/25 px-4 py-3 text-sm text-white placeholder:text-white/60 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
              <button
                type="button"
                onClick={handleStartLive}
                disabled={startingMedia || startingLive || Boolean(mediaError)}
                className="w-full min-h-[48px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-50"
              >
                <Radio className="h-4 w-4" />
                <span>{startingLive ? 'Iniciando Live...' : 'Transmitir en vivo ahora'}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Live scrolling chat messages visible to the host */}
              <div className="max-h-52 overflow-y-auto space-y-2 pr-1 no-scrollbar">
                {comments.length === 0 ? (
                  <p className="text-xs text-white/75">
                    Los comentarios del chat aparecerán aquí en vivo...
                  </p>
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

              <form onSubmit={handleSendChat} className="flex items-center gap-2">
                <input
                  type="text"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value.slice(0, MAX_LIMITS.COMMENT_MAX))}
                  placeholder="Responder en el chat en vivo..."
                  className="flex-1 rounded-xl bg-black/60 border border-white/25 px-3.5 py-2.5 text-sm text-white placeholder:text-white/60 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
                <button
                  type="submit"
                  disabled={!chatDraft.trim() || sendingChat}
                  aria-label="Enviar comentario"
                  className="h-11 w-11 rounded-xl bg-teal-600 hover:bg-teal-700 text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-45"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
