import { useState, type FormEvent } from 'react';
import {
  Bookmark,
  Check,
  Heart,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Send,
  Share2,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  addPostComment,
  deletePost,
  toggleLikePost,
  toggleSavePost,
  updatePostDetails,
} from '../services/vibegranmService';
import {
  formatRelativeTime,
  MAX_LIMITS,
  VIBE_FILTERS,
  type PostItem,
  type UserProfile,
  type VerifiedBadgeType,
  type VibeFilterName,
} from '../types/vibegranm';
import { Avatar } from './Avatar';
import { MediaImage } from './MediaImage';
import { MusicBar } from './MusicBar';
import { VerifiedBadge } from './VerifiedBadge';

interface FeedPostCardProps {
  post: PostItem;
  currentUser: UserProfile;
  badgeByUid?: Map<string, VerifiedBadgeType>;
  isLiked: boolean;
  isSaved: boolean;
  onLocalLikeChange: (postId: string, liked: boolean) => void;
  onLocalSaveChange: (postId: string, saved: boolean) => void;
  onOpenDetail: (post: PostItem) => void;
  onOpenProfile: (uid: string) => void;
  onSelectTag: (tag: string) => void;
}

export function FeedPostCard({
  post,
  currentUser,
  badgeByUid,
  isLiked,
  isSaved,
  onLocalLikeChange,
  onLocalSaveChange,
  onOpenDetail,
  onOpenProfile,
  onSelectTag,
}: FeedPostCardProps) {
  const [showHeartBurst, setShowHeartBurst] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editCaption, setEditCaption] = useState(post.caption);
  const [editLocation, setEditLocation] = useState(post.location);
  const [editFilter, setEditFilter] = useState<VibeFilterName>(post.filterName);
  const [copiedLink, setCopiedLink] = useState(false);

  const isOwner = post.authorId === currentUser.uid;
  const authorBadge: VerifiedBadgeType = badgeByUid?.get(post.authorId) || 'none';

  async function handleToggleLike() {
    const nextLiked = !isLiked;
    onLocalLikeChange(post.id, nextLiked);
    try {
      await toggleLikePost(post, currentUser, isLiked);
    } catch {
      onLocalLikeChange(post.id, isLiked);
    }
  }

  async function handleDoubleTap() {
    setShowHeartBurst(true);
    setTimeout(() => setShowHeartBurst(false), 650);
    if (!isLiked) {
      await handleToggleLike();
    }
  }

  async function handleToggleSave() {
    const nextSaved = !isSaved;
    onLocalSaveChange(post.id, nextSaved);
    try {
      await toggleSavePost(currentUser.uid, post.id, isSaved);
    } catch {
      onLocalSaveChange(post.id, isSaved);
    }
  }

  async function handleQuickComment(e: FormEvent) {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed || submittingComment) return;
    setSubmittingComment(true);
    try {
      await addPostComment(post, currentUser, trimmed);
      setCommentText('');
      onOpenDetail(post);
    } finally {
      setSubmittingComment(false);
    }
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    await updatePostDetails(post.id, {
      caption: editCaption,
      location: editLocation,
      tags: post.tags,
      filterName: editFilter,
    });
    setEditing(false);
    setMenuOpen(false);
  }

  async function handleDelete() {
    setMenuOpen(false);
    await deletePost(post.id, currentUser.uid);
  }

  async function handleShare() {
    const shareUrl = `${window.location.origin}/?post=${post.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    }
  }

  return (
    <article className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#13191E] overflow-hidden">
      <header className="flex items-center justify-between gap-3 px-4 py-3.5">
        <button
          type="button"
          onClick={() => onOpenProfile(post.authorId)}
          className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
        >
          <Avatar src={post.authorAvatar} name={post.authorDisplayName} size="sm" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-sm">
              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors">
                {post.authorUsername}
              </span>
              <VerifiedBadge badge={authorBadge} size="xs" />
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {formatRelativeTime(post.createdAt)}
              </span>
            </div>
            {(post.location || post.filterName !== 'Natural') && (
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                {post.location && (
                  <span className="inline-flex items-center gap-1 truncate">
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span className="truncate">{post.location}</span>
                  </span>
                )}
                {post.location && post.filterName !== 'Natural' && (
                  <span aria-hidden="true">·</span>
                )}
                {post.filterName !== 'Natural' && <span>{post.filterName}</span>}
              </div>
            )}
          </div>
        </button>

        {isOwner && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Opciones de publicación"
              className="h-10 w-10 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 flex items-center justify-center transition-colors cursor-pointer"
            >
              <MoreHorizontal className="h-5 w-5" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 mt-1 w-44 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#182026] shadow-lg py-1 z-20">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(true);
                    setMenuOpen(false);
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                >
                  <Pencil className="h-4 w-4" />
                  Editar detalles
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="w-full px-3.5 py-2.5 text-left text-sm text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2.5 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                  {post.mediaType === 'video' ? 'Eliminar video' : 'Eliminar foto'}
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      <div className="relative bg-slate-100 dark:bg-slate-900 aspect-square overflow-hidden select-none">
        {post.mediaType === 'video' && post.videoUrl ? (
          <video
            src={post.videoUrl}
            poster={post.imageUrl}
            loop
            playsInline
            muted
            controls
            onDoubleClick={handleDoubleTap}
            className="h-full w-full object-cover bg-black"
          />
        ) : (
          <MediaImage
            src={post.imageUrl}
            alt={post.caption || `Foto de ${post.authorUsername}`}
            filterName={editing ? editFilter : post.filterName}
            onDoubleClick={handleDoubleTap}
            className="h-full w-full object-cover cursor-pointer"
          />
        )}

        <AnimatePresence>
          {showHeartBurst && (
            <motion.div
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1.15 }}
              exit={{ opacity: 0, scale: 1.35 }}
              transition={{ duration: 0.28 }}
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
            >
              <Heart className="h-24 w-24 text-rose-500 fill-rose-500 drop-shadow-xl" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {post.musicTitle && (
        <MusicBar
          playKey={`post-${post.id}`}
          musicTrackId={post.musicTrackId}
          musicTitle={post.musicTitle}
          musicArtist={post.musicArtist}
          musicUrl={post.musicUrl}
        />
      )}

      {editing ? (
        <form onSubmit={handleSaveEdit} className="p-4 space-y-3 border-t border-slate-100 dark:border-slate-800">
          <textarea
            value={editCaption}
            onChange={(e) => setEditCaption(e.target.value.slice(0, MAX_LIMITS.CAPTION_MAX))}
            rows={2}
            placeholder="Escribe una descripción..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={editLocation}
              onChange={(e) => setEditLocation(e.target.value.slice(0, MAX_LIMITS.LOCATION_MAX))}
              placeholder="Ubicación"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <select
              value={editFilter}
              onChange={(e) => setEditFilter(e.target.value as VibeFilterName)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              {VIBE_FILTERS.map((f) => (
                <option key={f.name} value={f.name}>
                  Filtro: {f.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-sm font-medium bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
            >
              Guardar cambios
            </button>
          </div>
        </form>
      ) : (
        <div className="px-4 pt-3 pb-4">
          <div className="flex items-center justify-between -mx-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleToggleLike}
                aria-label={isLiked ? 'Quitar me gusta' : 'Dar me gusta'}
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
              >
                <Heart
                  className={`h-6 w-6 transition-transform duration-150 active:scale-90 ${
                    isLiked
                      ? 'text-rose-500 fill-rose-500'
                      : 'text-slate-800 dark:text-slate-200'
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => onOpenDetail(post)}
                aria-label="Abrir comentarios"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
              >
                <MessageCircle className="h-6 w-6" />
              </button>
              <button
                type="button"
                onClick={handleShare}
                aria-label="Copiar enlace de publicación"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
              >
                {copiedLink ? (
                  <Check className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                ) : (
                  <Share2 className="h-5 w-5" />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={handleToggleSave}
              aria-label={isSaved ? 'Quitar de guardados' : 'Guardar publicación'}
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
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

          <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            <span>{post.likesCount} Me gusta</span>
            {copiedLink && (
              <>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
                  Enlace copiado
                </span>
              </>
            )}
          </div>

          {post.caption && (
            <p className="mt-1.5 text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
              <button
                type="button"
                onClick={() => onOpenProfile(post.authorId)}
                className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-slate-100 mr-1.5 hover:underline cursor-pointer"
              >
                <span>{post.authorUsername}</span>
                <VerifiedBadge badge={authorBadge} size="xs" />
              </button>
              {post.caption}
            </p>
          )}

          {post.tags.length > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-teal-700 dark:text-teal-400 font-medium">
              {post.tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onSelectTag(tag)}
                  className="hover:underline cursor-pointer"
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => onOpenDetail(post)}
            className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer tabular-nums"
          >
            {post.commentsCount > 0
              ? `Ver los ${post.commentsCount} comentarios`
              : 'Sé el primero en comentar'}
          </button>

          <form
            onSubmit={handleQuickComment}
            className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-2"
          >
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value.slice(0, MAX_LIMITS.COMMENT_MAX))}
              placeholder="Añade un comentario..."
              className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
            {commentText.trim().length > 0 && (
              <button
                type="submit"
                disabled={submittingComment}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 px-2 py-1 cursor-pointer disabled:opacity-50"
              >
                <span>Publicar</span>
                <Send className="h-3.5 w-3.5" />
              </button>
            )}
          </form>
        </div>
      )}
    </article>
  );
}
