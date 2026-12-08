import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Film,
  Heart,
  MessageCircle,
  Play,
  Search,
  UserCheck,
  UserPlus,
  Users,
  Video as VideoIcon,
  X,
} from 'lucide-react';
import { fetchPublicUsersForSearch, toggleFollowUser } from '../services/vibegranmService';
import {
  VIBE_FILTERS,
  type PostItem,
  type UserProfile,
  type VerifiedBadgeType,
} from '../types/vibegranm';
import { Avatar } from './Avatar';
import { MediaImage } from './MediaImage';
import { TikTokVideosFeed } from './TikTokVideosFeed';
import { VerifiedBadge } from './VerifiedBadge';

interface ExploreViewProps {
  posts: PostItem[];
  users: UserProfile[];
  currentUser: UserProfile;
  followingIds: Set<string>;
  likedPostIds: Set<string>;
  savedPostIds: Set<string>;
  badgeByUid?: Map<string, VerifiedBadgeType>;
  initialTag?: string;
  onClearInitialTag: () => void;
  onLocalLikeChange: (postId: string, liked: boolean) => void;
  onLocalSaveChange: (postId: string, saved: boolean) => void;
  onOpenPost: (post: PostItem) => void;
  onOpenProfile: (uid: string) => void;
  onOpenCreateVideo: () => void;
}

type SearchScope = 'all' | 'videos' | 'accounts' | 'posts';

export function ExploreView({
  posts,
  users,
  currentUser,
  followingIds,
  likedPostIds,
  savedPostIds,
  badgeByUid,
  initialTag = '',
  onClearInitialTag,
  onLocalLikeChange,
  onLocalSaveChange,
  onOpenPost,
  onOpenProfile,
  onOpenCreateVideo,
}: ExploreViewProps) {
  const [queryText, setQueryText] = useState(initialTag);
  const [scope, setScope] = useState<SearchScope>('all');
  const [selectedFilter, setSelectedFilter] = useState<string>('Todo');
  const [remoteUsers, setRemoteUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [videosFeedOpen, setVideosFeedOpen] = useState(false);
  const [initialVideoId, setInitialVideoId] = useState<string | null>(null);
  const fetchedRemoteRef = useRef(false);

  useEffect(() => {
    if (initialTag) {
      setQueryText(initialTag);
    }
  }, [initialTag]);

  // Load full public users list on first search or when switching to Cuentas tab
  useEffect(() => {
    const hasSearch = queryText.trim().length > 0;
    if ((!hasSearch && scope !== 'accounts') || fetchedRemoteRef.current) return;

    let cancelled = false;
    fetchedRemoteRef.current = true;
    setLoadingUsers(true);

    fetchPublicUsersForSearch()
      .then((list) => {
        if (!cancelled) {
          setRemoteUsers(list);
        }
      })
      .catch(() => {
        fetchedRemoteRef.current = false;
      })
      .finally(() => {
        if (!cancelled) setLoadingUsers(false);
      });

    return () => {
      cancelled = true;
    };
  }, [queryText, scope]);

  const normalizedQuery = queryText.trim().toLowerCase().replace(/^[@#]+/, '');

  const allKnownUsers = useMemo(() => {
    const map = new Map<string, UserProfile>();
    users.forEach((u) => map.set(u.uid, u));
    remoteUsers.forEach((u) => map.set(u.uid, u));
    map.set(currentUser.uid, currentUser);
    return Array.from(map.values());
  }, [users, remoteUsers, currentUser]);

  const usersByUid = useMemo(() => {
    const map = new Map<string, UserProfile>();
    allKnownUsers.forEach((u) => map.set(u.uid, u));
    return map;
  }, [allKnownUsers]);

  const matchedUsers = useMemo(() => {
    if (!normalizedQuery) {
      return [...allKnownUsers]
        .sort((a, b) => (b.followersCount ?? 0) - (a.followersCount ?? 0))
        .slice(0, 30);
    }

    const scored = allKnownUsers
      .map((u) => {
        const uname = (u.username || '').toLowerCase();
        const dname = (u.displayName || '').toLowerCase();
        const bio = (u.bio || '').toLowerCase();

        let score = 0;
        if (uname === normalizedQuery) score = 100;
        else if (uname.startsWith(normalizedQuery)) score = 80;
        else if (dname.startsWith(normalizedQuery)) score = 70;
        else if (uname.includes(normalizedQuery)) score = 60;
        else if (dname.includes(normalizedQuery)) score = 50;
        else if (bio.includes(normalizedQuery)) score = 20;

        return { user: u, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || (b.user.followersCount ?? 0) - (a.user.followersCount ?? 0));

    return scored.map((entry) => entry.user);
  }, [allKnownUsers, normalizedQuery]);

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      if (scope === 'posts' && p.mediaType === 'video') return false;
      const matchesFilter = selectedFilter === 'Todo' || p.filterName === selectedFilter;
      if (!matchesFilter) return false;
      if (!normalizedQuery) return true;
      return (
        p.caption.toLowerCase().includes(normalizedQuery) ||
        p.authorUsername.toLowerCase().includes(normalizedQuery) ||
        p.authorDisplayName.toLowerCase().includes(normalizedQuery) ||
        p.location.toLowerCase().includes(normalizedQuery) ||
        p.tags.some((t) => t.toLowerCase().includes(normalizedQuery))
      );
    });
  }, [posts, scope, normalizedQuery, selectedFilter]);

  const videoPosts = useMemo(
    () =>
      posts.filter((p) => {
        if (p.mediaType !== 'video' || !p.videoUrl) return false;
        if (!normalizedQuery) return true;
        return (
          p.caption.toLowerCase().includes(normalizedQuery) ||
          p.authorUsername.toLowerCase().includes(normalizedQuery) ||
          p.authorDisplayName.toLowerCase().includes(normalizedQuery) ||
          p.tags.some((t) => t.toLowerCase().includes(normalizedQuery))
        );
      }),
    [posts, normalizedQuery]
  );

  function getBadgeForUser(u: UserProfile): VerifiedBadgeType {
    if (u.role === 'admin' || u.verifiedBadge === 'yellow') return 'yellow';
    if (u.verifiedBadge === 'blue') return 'blue';
    return badgeByUid?.get(u.uid) || 'none';
  }

  function openTikTokPlayer(videoId: string | null = null) {
    setInitialVideoId(videoId);
    setVideosFeedOpen(true);
  }

  const showAccountsSection = scope === 'accounts' || (scope === 'all' && normalizedQuery.length > 0);
  const showVideosStrip = scope === 'all' || scope === 'videos';
  const showPostsSection = scope !== 'accounts';

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#13191E] p-4 space-y-3.5">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => {
              setQueryText(e.target.value);
              if (!e.target.value) onClearInitialTag();
            }}
            placeholder="Buscar @usuario, nombre, lugar o etiqueta..."
            aria-label="Buscar cuentas, videos o publicaciones"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F12] pl-10 pr-10 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
          {queryText && (
            <button
              type="button"
              onClick={() => {
                setQueryText('');
                onClearInitialTag();
              }}
              aria-label="Limpiar búsqueda"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Scope Selector: Todo / Videos / Cuentas / Fotos */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F12]">
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              scope === 'all'
                ? 'bg-white dark:bg-[#182026] text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Todo
          </button>
          <button
            type="button"
            onClick={() => {
              setScope('videos');
              openTikTokPlayer(videoPosts[0]?.id ?? null);
            }}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1 ${
              scope === 'videos'
                ? 'bg-white dark:bg-[#182026] text-teal-700 dark:text-teal-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Film className="h-3.5 w-3.5" />
            <span>Videos</span>
          </button>
          <button
            type="button"
            onClick={() => setScope('accounts')}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1 ${
              scope === 'accounts'
                ? 'bg-white dark:bg-[#182026] text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Cuentas</span>
          </button>
          <button
            type="button"
            onClick={() => setScope('posts')}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              scope === 'posts'
                ? 'bg-white dark:bg-[#182026] text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Fotos
          </button>
        </div>

        {showPostsSection && (
          <div
            data-no-swipe="true"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 bg-slate-100 dark:bg-[#0B0F12] rounded-xl"
          >
            <button
              type="button"
              onClick={() => setSelectedFilter('Todo')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedFilter === 'Todo'
                  ? 'bg-white dark:bg-[#182026] text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Todo
            </button>
            {VIBE_FILTERS.map((f) => (
              <button
                key={f.name}
                type="button"
                onClick={() => setSelectedFilter(f.name)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedFilter === f.name
                    ? 'bg-white dark:bg-[#182026] text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {f.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* People / Account Search Results */}
      {showAccountsSection && (
        <section
          aria-label="Cuentas encontradas"
          className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#13191E] overflow-hidden"
        >
          <header className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {normalizedQuery ? 'Cuentas que coinciden' : 'Cuentas sugeridas en VibeGraNM'}
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {loadingUsers ? 'Buscando...' : `${matchedUsers.length}`}
            </span>
          </header>

          {matchedUsers.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
              {loadingUsers
                ? 'Buscando cuentas registradas...'
                : `No encontramos ninguna cuenta con "${queryText.trim()}".`}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {matchedUsers.map((person) => {
                const isSelf = person.uid === currentUser.uid;
                const isFollowing = followingIds.has(person.uid);
                const badge = getBadgeForUser(person);

                return (
                  <li
                    key={person.uid}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProfile(person.uid)}
                      className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                    >
                      <Avatar src={person.avatarUrl} name={person.displayName} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {person.displayName}
                          </span>
                          <VerifiedBadge badge={badge} size="xs" />
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          @{person.username} · {person.followersCount ?? 0} seguidores
                        </p>
                        {person.bio && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 truncate mt-0.5">
                            {person.bio}
                          </p>
                        )}
                      </div>
                    </button>

                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() => void toggleFollowUser(currentUser, person, isFollowing)}
                        className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                          isFollowing
                            ? 'border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                            : 'bg-teal-700 hover:bg-teal-800 text-white'
                        }`}
                      >
                        {isFollowing ? (
                          <>
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>Siguiendo</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-3.5 w-3.5" />
                            <span>Seguir</span>
                          </>
                        )}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* TikTok-Style Looping Videos Section */}
      {showVideosStrip && (
        <section
          aria-label="Videos en bucle estilo TikTok"
          className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#13191E] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="h-8 w-8 rounded-xl bg-teal-600/15 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                <Film className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  Videos en bucle
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Pantalla completa 1 × 1 estilo TikTok
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onOpenCreateVideo}
                className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <VideoIcon className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                <span>Publicar</span>
              </button>
              {videoPosts.length > 0 && (
                <button
                  type="button"
                  onClick={() => openTikTokPlayer(videoPosts[0].id)}
                  className="min-h-[36px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-white" />
                  <span>Ver 1×1</span>
                </button>
              )}
            </div>
          </div>

          {videoPosts.length === 0 ? (
            <div className="rounded-xl bg-slate-50 dark:bg-[#0B0F12] border border-dashed border-slate-200 dark:border-slate-800 p-5 text-center space-y-2.5">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Todavía no hay videos publicados. Sube o graba uno para verlo en bucle pantalla completa.
              </p>
              <button
                type="button"
                onClick={onOpenCreateVideo}
                className="min-h-[38px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <VideoIcon className="h-3.5 w-3.5" />
                <span>Subir primer video</span>
              </button>
            </div>
          ) : (
            <div
              data-no-swipe="true"
              className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1"
            >
              {videoPosts.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => openTikTokPlayer(v.id)}
                  className="group relative w-28 sm:w-32 aspect-[9/16] shrink-0 rounded-xl overflow-hidden bg-black cursor-pointer"
                >
                  <MediaImage
                    src={v.imageUrl}
                    alt={v.caption || `Video de ${v.authorUsername}`}
                    filterName={v.filterName}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/30" />
                  <span className="absolute top-2 right-2 h-7 w-7 rounded-full bg-black/55 backdrop-blur-xs text-white flex items-center justify-center">
                    <Play className="h-3.5 w-3.5 fill-white ml-0.5" />
                  </span>
                  <div className="absolute bottom-2 left-2 right-2 text-left">
                    <p className="text-[11px] font-bold text-white truncate">
                      @{v.authorUsername}
                    </p>
                    <p className="text-[10px] text-white/80 tabular-nums">
                      {v.likesCount} me gusta
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Photo & Video Explore Grid */}
      {showPostsSection &&
        ((scope === 'videos' ? videoPosts : filteredPosts).length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13191E] p-10 text-center">
            <p className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {scope === 'videos'
                ? 'Sin videos para mostrar'
                : normalizedQuery
                ? 'Sin fotos con esa búsqueda'
                : 'Sin resultados para mostrar'}
            </p>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
              {scope === 'videos'
                ? 'Publica un video nuevo para reproducirlo en pantalla completa 1 × 1.'
                : normalizedQuery
                ? 'Si buscabas una persona, toca su cuenta arriba para abrir su perfil.'
                : 'Prueba otro filtro o publica una nueva fotografía con esa etiqueta.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
            {(scope === 'videos' ? videoPosts : filteredPosts).map((post, idx) => {
              const isVideo = post.mediaType === 'video' && Boolean(post.videoUrl);
              return (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => (isVideo ? openTikTokPlayer(post.id) : onOpenPost(post))}
                  className={`group relative overflow-hidden rounded-xl bg-slate-200 dark:bg-slate-900 cursor-pointer ${
                    idx % 7 === 0 ? 'sm:col-span-2 sm:row-span-2 aspect-square' : 'aspect-square'
                  }`}
                >
                  <MediaImage
                    src={post.imageUrl}
                    alt={post.caption || `Publicación de ${post.authorUsername}`}
                    filterName={post.filterName}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  {isVideo && (
                    <span
                      aria-label="Video en bucle"
                      className="absolute top-2.5 right-2.5 h-8 w-8 rounded-full bg-black/65 backdrop-blur-xs text-white flex items-center justify-center shadow"
                    >
                      <Play className="h-4 w-4 fill-white ml-0.5" />
                    </span>
                  )}
                  <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-5 text-white text-sm font-semibold tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <Heart className="h-5 w-5 fill-white" />
                      {post.likesCount}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MessageCircle className="h-5 w-5 fill-white" />
                      {post.commentsCount}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ))}

      {videosFeedOpen && (
        <TikTokVideosFeed
          videos={videoPosts}
          initialVideoId={initialVideoId}
          currentUser={currentUser}
          likedPostIds={likedPostIds}
          savedPostIds={savedPostIds}
          followingIds={followingIds}
          usersByUid={usersByUid}
          badgeByUid={badgeByUid}
          onLocalLikeChange={onLocalLikeChange}
          onLocalSaveChange={onLocalSaveChange}
          onOpenDetail={(post) => onOpenPost(post)}
          onOpenProfile={onOpenProfile}
          onOpenCreateVideo={() => {
            setVideosFeedOpen(false);
            onOpenCreateVideo();
          }}
          onClose={() => setVideosFeedOpen(false)}
        />
      )}
    </div>
  );
}
