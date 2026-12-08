import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { Bookmark, Heart, MapPin, Send, Trash2, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  addPostComment,
  deletePostComment,
  toggleLikePost,
  toggleSavePost,
} from '../services/vibegranmService';
import {
  formatRelativeTime,
  MAX_LIMITS,
  type PostComment,
  type PostItem,
  type UserProfile,
  type VerifiedBadgeType,
} from '../types/vibegranm';
import { Avatar } from './Avatar';
import { MediaImage } from './MediaImage';
import { MusicBar } from './MusicBar';
import { VerifiedBadge } from './VerifiedBadge';

interface PostDetailModalProps {
  post: PostItem;
  currentUser: UserProfile;
  badgeByUid?: Map<string, VerifiedBadgeType>;
  isLiked: boolean;
  isSaved: boolean;
  onLocalLikeChange: (postId: string, liked: boolean) => void;
  onLocalSaveChange: (postId: string, saved: boolean) => void;
  onOpenProfile: (uid: string) => void;
  onClose: () => void;
}

export function PostDetailModal({
  post,
  currentUser,
  badgeByUid,
  isLiked,
  isSaved,
  onLocalLikeChange,
  onLocalSaveChange,
  onOpenProfile,
  onClose,
}: PostDetailModalProps) {
  const authorBadge: VerifiedBadgeType = badgeByUid?.get(post.authorId) || 'none';
  const [comments, setComments] = useState<PostComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(true);
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const path = `posts/${post.id}/comments`;
    const q = query(
      collection(db, 'posts', post.id, 'comments'),
      orderBy('createdAt', 'asc'),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setComments(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostComment, 'id'>) }))
        );
        setLoadingComments(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [post.id]);

  async function handleLike() {
    const next = !isLiked;
    onLocalLikeChange(post.id, next);
    try {
      await toggleLikePost(post, currentUser, isLiked);
    } catch {
      onLocalLikeChange(post.id, isLiked);
    }
  }

  async function handleSave() {
    const next = !isSaved;
    onLocalSaveChange(post.id, next);
    try {
      await toggleSavePost(currentUser.uid, post.id, isSaved);
    } catch {
      onLocalSaveChange(post.id, isSaved);
    }
  }

  async function handleCommentSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await addPostComment(post, currentUser, trimmed);
      setText('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Publicación de ${post.authorUsername}`}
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
      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar publicación"
        className="absolute top-4 right-4 h-11 w-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer z-20"
      >
        <X className="h-5 w-5" />
      </button>

      <div className="w-full max-w-5xl max-h-[90vh] rounded-2xl overflow-hidden bg-white dark:bg-[#13191E] border border-slate-200 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-12 shadow-2xl">
        <div className="lg:col-span-7 bg-zinc-950 flex items-center justify-center max-h-[45vh] lg:max-h-[90vh] overflow-hidden">
          {post.mediaType === 'video' && post.videoUrl ? (
            <video
              src={post.videoUrl}
              poster={post.imageUrl}
              loop
              playsInline
              autoPlay
              controls
              className="w-full h-full object-contain max-h-[45vh] lg:max-h-[88vh]"
            />
          ) : (
            <MediaImage
              src={post.imageUrl}
              alt={post.caption || `Foto de ${post.authorUsername}`}
              filterName={post.filterName}
              className="w-full h-full object-contain max-h-[45vh] lg:max-h-[88vh]"
            />
          )}
        </div>

        <div className="lg:col-span-5 flex flex-col max-h-[45vh] lg:max-h-[90vh]">
          <header className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProfile(post.authorId);
              }}
              className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
            >
              <Avatar src={post.authorAvatar} name={post.authorDisplayName} size="sm" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {post.authorUsername}
                  </p>
                  <VerifiedBadge badge={authorBadge} size="xs" />
                </div>
                {post.location && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 truncate">
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span>{post.location}</span>
                  </p>
                )}
              </div>
            </button>
            <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {post.filterName}
            </span>
          </header>

          {post.musicTitle && (
            <MusicBar
              playKey={`detail-${post.id}`}
              musicTrackId={post.musicTrackId}
              musicTitle={post.musicTitle}
              musicArtist={post.musicArtist}
              musicUrl={post.musicUrl}
            />
          )}

          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {post.caption && (
              <div className="flex items-start gap-3">
                <Avatar src={post.authorAvatar} name={post.authorDisplayName} size="xs" />
                <div className="min-w-0 text-sm">
                  <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-slate-100 mr-1.5">
                      <span>{post.authorUsername}</span>
                      <VerifiedBadge badge={authorBadge} size="xs" />
                    </span>
                    {post.caption}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {formatRelativeTime(post.createdAt)}
                  </p>
                </div>
              </div>
            )}

            {loadingComments ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                Cargando comentarios...
              </p>
            ) : comments.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                Aún no hay comentarios. Inicia la conversación.
              </p>
            ) : (
              <ul className="space-y-3.5">
                {comments.map((c) => {
                  const canDelete =
                    c.authorId === currentUser.uid || post.authorId === currentUser.uid;
                  const commentBadge: VerifiedBadgeType = badgeByUid?.get(c.authorId) || 'none';
                  return (
                    <li key={c.id} className="flex items-start justify-between gap-3 group">
                      <div className="flex items-start gap-3 min-w-0">
                        <Avatar src={c.authorAvatar} name={c.authorUsername} size="xs" />
                        <div className="min-w-0 text-sm">
                          <p className="text-slate-800 dark:text-slate-200 break-words">
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenProfile(c.authorId);
                              }}
                              className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-slate-100 mr-1.5 hover:underline cursor-pointer"
                            >
                              <span>{c.authorUsername}</span>
                              <VerifiedBadge badge={commentBadge} size="xs" />
                            </button>
                            {c.text}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {formatRelativeTime(c.createdAt)}
                          </p>
                        </div>
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => deletePostComment(post.id, c.id)}
                          aria-label="Eliminar comentario"
                          className="opacity-70 hover:opacity-100 text-slate-400 hover:text-rose-500 p-1.5 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="border-t border-slate-200 dark:border-slate-800 px-5 py-3 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleLike}
                  aria-label={isLiked ? 'Quitar me gusta' : 'Dar me gusta'}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Heart
                    className={`h-6 w-6 ${
                      isLiked
                        ? 'text-rose-500 fill-rose-500'
                        : 'text-slate-800 dark:text-slate-200'
                    }`}
                  />
                </button>
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {post.likesCount} Me gusta
                </span>
              </div>

              <button
                type="button"
                onClick={handleSave}
                aria-label={isSaved ? 'Quitar de guardados' : 'Guardar publicación'}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Bookmark
                  className={`h-6 w-6 ${
                    isSaved
                      ? 'text-teal-700 dark:text-teal-400 fill-teal-700 dark:fill-teal-400'
                      : 'text-slate-800 dark:text-slate-200'
                  }`}
                />
              </button>
            </div>

            <form onSubmit={handleCommentSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value.slice(0, MAX_LIMITS.COMMENT_MAX))}
                placeholder="Escribe un comentario..."
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <button
                type="submit"
                disabled={!text.trim() || submitting}
                className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span>Enviar</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
