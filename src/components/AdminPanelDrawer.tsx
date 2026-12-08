import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  adminDeletePost,
  setUserVerifiedBadge,
} from '../services/vibegranmService';
import {
  ADMIN_DISPLAY_NAME,
  ADMIN_EMAIL,
  formatRelativeTime,
  type PostItem,
  type UserProfile,
  type VerifiedBadgeType,
} from '../types/vibegranm';
import { Avatar } from './Avatar';
import { MediaImage } from './MediaImage';
import { VerifiedBadge } from './VerifiedBadge';

interface AdminPanelDrawerProps {
  open: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  usersList: UserProfile[];
  posts: PostItem[];
  onOpenProfile: (uid: string) => void;
}

type AdminTab = 'verify' | 'moderate';

export function AdminPanelDrawer({
  open,
  onClose,
  currentUser,
  usersList,
  posts,
  onOpenProfile,
}: AdminPanelDrawerProps) {
  const [tab, setTab] = useState<AdminTab>('verify');
  const [userSearch, setUserSearch] = useState('');
  const [postSearch, setPostSearch] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [confirmPostId, setConfirmPostId] = useState<string | null>(null);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState('');

  const sortedUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    const list = [...usersList].sort((a, b) => {
      if (a.uid === currentUser.uid) return -1;
      if (b.uid === currentUser.uid) return 1;
      const aBadge = a.verifiedBadge === 'blue' ? 1 : 0;
      const bBadge = b.verifiedBadge === 'blue' ? 1 : 0;
      if (bBadge !== aBadge) return bBadge - aBadge;
      return a.displayName.localeCompare(b.displayName);
    });
    if (!q) return list;
    return list.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q)
    );
  }, [usersList, userSearch, currentUser.uid]);

  const filteredPosts = useMemo(() => {
    const q = postSearch.trim().toLowerCase();
    if (!q) return posts;
    return posts.filter(
      (p) =>
        p.authorUsername.toLowerCase().includes(q) ||
        p.authorDisplayName.toLowerCase().includes(q) ||
        p.caption.toLowerCase().includes(q)
    );
  }, [posts, postSearch]);

  async function handleToggleVerify(target: UserProfile) {
    if (target.uid === currentUser.uid || busyUid) return;
    const nextBadge: 'none' | 'blue' =
      target.verifiedBadge === 'blue' ? 'none' : 'blue';
    setBusyUid(target.uid);
    setActionFeedback('');
    try {
      await setUserVerifiedBadge(target.uid, nextBadge);
      setActionFeedback(
        nextBadge === 'blue'
          ? `@${target.username} ahora tiene verificado azul.`
          : `Se retiró el verificado de @${target.username}.`
      );
    } catch {
      setActionFeedback('No se pudo actualizar la verificación.');
    } finally {
      setBusyUid(null);
    }
  }

  async function handleConfirmDeletePost(post: PostItem) {
    if (deletingPostId) return;
    setDeletingPostId(post.id);
    setActionFeedback('');
    try {
      await adminDeletePost(post);
      setConfirmPostId(null);
      setActionFeedback(`Publicación de @${post.authorUsername} eliminada.`);
    } catch {
      setActionFeedback('No se pudo eliminar la publicación.');
    } finally {
      setDeletingPostId(null);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Panel exclusivo RHAAXGTA"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md h-dvh bg-white dark:bg-[#13191E] border-l border-slate-200 dark:border-slate-800 flex flex-col shadow-2xl"
          >
            {/* Header with exclusive RHAAXGTA + yellow verified badge + email */}
            <header className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-xl bg-yellow-400/15 border border-yellow-400/40 text-yellow-500 flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                      {ADMIN_DISPLAY_NAME}
                    </h2>
                    <VerifiedBadge badge="yellow" size="sm" />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {ADMIN_EMAIL}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar panel"
                className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            {/* Menu Tabs */}
            <div className="px-5 pt-3 pb-2 border-b border-slate-200 dark:border-slate-800">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F12]">
                <button
                  type="button"
                  onClick={() => setTab('verify')}
                  className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    tab === 'verify'
                      ? 'bg-white dark:bg-[#182026] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Users className="h-3.5 w-3.5 shrink-0" />
                  <span>Verificar cuentas ({usersList.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('moderate')}
                  className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    tab === 'moderate'
                      ? 'bg-white dark:bg-[#182026] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Moderar ({posts.length})</span>
                </button>
              </div>

              {actionFeedback && (
                <p className="mt-2 text-xs font-medium text-teal-700 dark:text-teal-400">
                  {actionFeedback}
                </p>
              )}
            </div>

            {/* Body */}
            {tab === 'verify' ? (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="p-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="relative">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Buscar cuentas registradas..."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] pl-9 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                  {sortedUsers.length === 0 ? (
                    <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                      No se encontraron cuentas con ese criterio.
                    </p>
                  ) : (
                    sortedUsers.map((person) => {
                      const isMaster = person.uid === currentUser.uid;
                      const effectiveBadge: VerifiedBadgeType = isMaster
                        ? 'yellow'
                        : person.verifiedBadge === 'blue'
                        ? 'blue'
                        : 'none';
                      const isBlueVerified = effectiveBadge === 'blue';
                      const isBusy = busyUid === person.uid;

                      return (
                        <div
                          key={person.uid}
                          className="px-4 py-3.5 flex items-center justify-between gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onOpenProfile(person.uid);
                              onClose();
                            }}
                            className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                          >
                            <Avatar
                              src={person.avatarUrl}
                              name={isMaster ? ADMIN_DISPLAY_NAME : person.displayName}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                  {isMaster ? ADMIN_DISPLAY_NAME : person.displayName}
                                </span>
                                <VerifiedBadge badge={effectiveBadge} size="sm" />
                              </div>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                @{person.username}
                                {isMaster && ` · ${ADMIN_EMAIL}`}
                              </p>
                            </div>
                          </button>

                          {isMaster ? (
                            <span className="text-xs font-semibold text-yellow-600 dark:text-yellow-400 whitespace-nowrap shrink-0">
                              Amarillo fijo
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleVerify(person)}
                              disabled={isBusy}
                              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
                                isBlueVerified
                                  ? 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                  : 'bg-sky-600 hover:bg-sky-700 text-white'
                              }`}
                            >
                              {isBlueVerified ? (
                                <>
                                  <XCircle className="h-3.5 w-3.5" />
                                  <span>{isBusy ? 'Guardando...' : 'Quitar'}</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>{isBusy ? 'Guardando...' : 'Verificar'}</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="p-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="relative">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={postSearch}
                      onChange={(e) => setPostSearch(e.target.value)}
                      placeholder="Buscar publicaciones por autor o texto..."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] pl-9 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredPosts.length === 0 ? (
                    <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                      No hay publicaciones para moderar.
                    </p>
                  ) : (
                    filteredPosts.map((post) => {
                      const confirming = confirmPostId === post.id;
                      const isDeleting = deletingPostId === post.id;
                      const authorBadge: VerifiedBadgeType =
                        post.authorId === currentUser.uid
                          ? 'yellow'
                          : usersList.find((u) => u.uid === post.authorId)?.verifiedBadge || 'none';

                      return (
                        <div key={post.id} className="p-4 space-y-2.5">
                          <div className="flex items-start gap-3">
                            <div className="h-14 w-14 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-900 shrink-0">
                              <MediaImage
                                src={post.imageUrl}
                                alt={post.caption || post.authorUsername}
                                filterName={post.filterName}
                                className="h-full w-full object-cover"
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 text-sm">
                                <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                  @{post.authorUsername}
                                </span>
                                <VerifiedBadge badge={authorBadge} size="xs" />
                                <span className="text-slate-400" aria-hidden="true">·</span>
                                <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                  {formatRelativeTime(post.createdAt)}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                                {post.caption || 'Sin descripción'}
                              </p>
                              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                {post.likesCount} me gusta · {post.commentsCount} comentarios
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-2">
                            {confirming ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setConfirmPostId(null)}
                                  disabled={isDeleting}
                                  className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleConfirmDeletePost(post)}
                                  disabled={isDeleting}
                                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  {isDeleting ? 'Eliminando...' : 'Confirmar borrado'}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmPostId(post.id)}
                                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Eliminar publicación</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
