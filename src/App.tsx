import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Bell,
  Compass,
  Home,
  LogOut,
  MessageCircle,
  Moon,
  PlusSquare,
  RefreshCw,
  ShieldCheck,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType, signOutUser } from './firebase';
import {
  ensureUserProfile,
  fetchUserProfileById,
  isMasterAdminEmail,
  markActivityRead,
} from './services/vibegranmService';
import {
  ADMIN_DISPLAY_NAME,
  DEFAULT_APP_PREFERENCES,
  isUserCurrentlyBanned,
  OFFICIAL_APP_ICON,
  type ActivityItem,
  type AppPreferences,
  type ConversationItem,
  type LiveStreamItem,
  type PostItem,
  type StoryItem,
  type UserProfile,
  type VerifiedBadgeType,
} from './types/vibegranm';
import { ActivityView } from './components/ActivityView';
import { AdminPanelDrawer } from './components/AdminPanelDrawer';
import { AuthGateView } from './components/AuthGateView';
import { BannedAccountView } from './components/BannedAccountView';
import { CreatePostModal } from './components/CreatePostModal';
import { CreateStoryModal } from './components/CreateStoryModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExploreView } from './components/ExploreView';
import { FeedPostCard } from './components/FeedPostCard';
import { LiveStudioModal } from './components/LiveStudioModal';
import { LiveViewerModal } from './components/LiveViewerModal';
import { MessagesView } from './components/MessagesView';
import {
  NotificationToast,
  playNotificationChime,
  type IncomingMessageToast,
} from './components/NotificationToast';
import { PostDetailModal } from './components/PostDetailModal';
import { ProfileView } from './components/ProfileView';
import { StoriesBar } from './components/StoriesBar';
import { StoryViewerModal } from './components/StoryViewerModal';
import { VerifiedBadge } from './components/VerifiedBadge';
import { VibeLogo } from './components/VibeLogo';
import { WelcomeSplash } from './components/WelcomeSplash';

type NavTab = 'feed' | 'explore' | 'messages' | 'activity' | 'profile';

function VibeGraNMApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');

  const [preferences, setPreferences] = useState<AppPreferences>(() => {
    try {
      const raw = localStorage.getItem('vibegranm_prefs_v1');
      if (raw) {
        return { ...DEFAULT_APP_PREFERENCES, ...(JSON.parse(raw) as Partial<AppPreferences>) };
      }
      const legacyTheme = localStorage.getItem('vibegranm_theme') === 'dark';
      return { ...DEFAULT_APP_PREFERENCES, darkMode: legacyTheme };
    } catch {
      return DEFAULT_APP_PREFERENCES;
    }
  });

  const darkMode = preferences.darkMode;
  const updatePreferences = useCallback((patch: Partial<AppPreferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
  }, []);

  const [activeTab, setActiveTab] = useState<NavTab>('feed');
  const [viewedProfileUid, setViewedProfileUid] = useState<string | null>(null);
  const [fallbackViewedProfile, setFallbackViewedProfile] = useState<UserProfile | null>(null);
  const [exploreTag, setExploreTag] = useState('');
  const [messagePartnerUid, setMessagePartnerUid] = useState<string | null>(null);

  const [posts, setPosts] = useState<PostItem[]>([]);
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [liveStreams, setLiveStreams] = useState<LiveStreamItem[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [savedPostIds, setSavedPostIds] = useState<Set<string>>(new Set());
  const [likedPostIds, setLikedPostIds] = useState<Set<string>>(new Set());
  const [activityItems, setActivityItems] = useState<ActivityItem[]>([]);
  const [toastActivity, setToastActivity] = useState<ActivityItem | null>(null);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [seenConvTsMap, setSeenConvTsMap] = useState<Record<string, number>>({});
  const [messageToast, setMessageToast] = useState<IncomingMessageToast | null>(null);
  const [seenStoryIds, setSeenStoryIds] = useState<Set<string>>(new Set());

  const seenActivityToastIdsRef = useRef<Set<string>>(new Set());
  const activityHydratedRef = useRef(false);
  const seenConvVersionsRef = useRef<Map<string, number>>(new Map());
  const convHydratedRef = useRef(false);
  const usersListRef = useRef<UserProfile[]>([]);
  const activeTabRef = useRef<NavTab>(activeTab);
  const soundNotificationsRef = useRef(preferences.soundNotifications);
  const swipeStartRef = useRef<{ x: number; y: number; allowed: boolean } | null>(null);
  const [swipeHintPx, setSwipeHintPx] = useState(0);

  const [showWelcomeSplash, setShowWelcomeSplash] = useState(true);
  const [adminPanelOpen, setAdminPanelOpen] = useState(false);
  const [banCheckTick, setBanCheckTick] = useState(0);

  const [createPostOpen, setCreatePostOpen] = useState(false);
  const [createPostInitialMode, setCreatePostInitialMode] = useState<'image' | 'video'>('image');
  const [createStoryOpen, setCreateStoryOpen] = useState(false);
  const [liveStudioOpen, setLiveStudioOpen] = useState(false);
  const [activeLiveViewerId, setActiveLiveViewerId] = useState<string | null>(null);
  const [activeStory, setActiveStory] = useState<StoryItem | null>(null);
  const [detailPostId, setDetailPostId] = useState<string | null>(null);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    usersListRef.current = usersList;
  }, [usersList]);

  useEffect(() => {
    soundNotificationsRef.current = preferences.soundNotifications;
    document.documentElement.classList.toggle('dark', preferences.darkMode);
    document.documentElement.classList.toggle('text-scale-large', preferences.fontSize === 'large');
    document.documentElement.classList.toggle('reduce-motion', preferences.reducedMotion);
    try {
      localStorage.setItem('vibegranm_prefs_v1', JSON.stringify(preferences));
      localStorage.setItem('vibegranm_theme', preferences.darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [preferences]);

  useEffect(() => {
    const preventPinchZoom = (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    };
    const preventGesture = (e: Event) => {
      e.preventDefault();
    };
    document.addEventListener('touchmove', preventPinchZoom, { passive: false });
    document.addEventListener('gesturestart', preventGesture);
    document.addEventListener('gesturechange', preventGesture);
    return () => {
      document.removeEventListener('touchmove', preventPinchZoom);
      document.removeEventListener('gesturestart', preventGesture);
      document.removeEventListener('gesturechange', preventGesture);
    };
  }, []);

  const loadUserProfile = useCallback(async (user: User) => {
    setProfileLoading(true);
    setProfileError('');
    try {
      const profile = await ensureUserProfile(user);
      setCurrentUser(profile);
    } catch (err) {
      console.error('Error loading profile:', err);
      setProfileError('No pudimos preparar tu perfil en línea. Intenta de nuevo.');
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await loadUserProfile(user);
      } else {
        setCurrentUser(null);
        setProfileError('');
      }
      setAuthReady(true);
    });
    return unsub;
  }, [loadUserProfile]);

  useEffect(() => {
    if (!authReady || !firebaseUser || !currentUser) return;
    const uid = firebaseUser.uid;
    seenActivityToastIdsRef.current = new Set();
    activityHydratedRef.current = false;
    seenConvVersionsRef.current = new Map();
    convHydratedRef.current = false;

    try {
      const savedSeen = localStorage.getItem(`vibegranm_seen_convs_${uid}`);
      setSeenConvTsMap(savedSeen ? (JSON.parse(savedSeen) as Record<string, number>) : {});
    } catch {
      setSeenConvTsMap({});
    }

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setCurrentUser(snap.data() as UserProfile);
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, `users/${uid}`)
    );

    const postsQuery = query(
      collection(db, 'posts'),
      where('visibility', '==', 'public'),
      limit(50)
    );
    const unsubPosts = onSnapshot(
      postsQuery,
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PostItem, 'id'>),
        }));
        items.sort(
          (a, b) =>
            (b.createdAt?.toMillis() ?? Date.now()) -
            (a.createdAt?.toMillis() ?? Date.now())
        );
        setPosts(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'posts')
    );

    const storiesQuery = query(
      collection(db, 'stories'),
      where('visibility', '==', 'public'),
      limit(30)
    );
    const unsubStories = onSnapshot(
      storiesQuery,
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StoryItem, 'id'>),
        }));
        items.sort(
          (a, b) =>
            (b.createdAt?.toMillis() ?? Date.now()) -
            (a.createdAt?.toMillis() ?? Date.now())
        );
        setStories(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'stories')
    );

    const usersQuery = query(
      collection(db, 'users'),
      where('isPublicProfile', '==', true),
      limit(250)
    );
    const unsubUsers = onSnapshot(
      usersQuery,
      (snap) => {
        setUsersList(snap.docs.map((d) => d.data() as UserProfile));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'users')
    );

    const followsQuery = query(
      collection(db, 'follows'),
      where('followerId', '==', uid),
      limit(100)
    );
    const unsubFollows = onSnapshot(
      followsQuery,
      (snap) => {
        const next = new Set<string>();
        snap.docs.forEach((d) => {
          const data = d.data() as { targetUserId?: string };
          if (data.targetUserId) next.add(data.targetUserId);
        });
        setFollowingIds(next);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'follows')
    );

    const savedQuery = query(
      collection(db, 'users', uid, 'saved'),
      where('userId', '==', uid),
      limit(50)
    );
    const unsubSaved = onSnapshot(
      savedQuery,
      (snap) => {
        setSavedPostIds(new Set(snap.docs.map((d) => d.id)));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `users/${uid}/saved`)
    );

    const livesQuery = query(
      collection(db, 'lives'),
      where('status', '==', 'live'),
      limit(20)
    );
    const unsubLives = onSnapshot(
      livesQuery,
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LiveStreamItem, 'id'>),
        }));
        items.sort(
          (a, b) =>
            (b.createdAt?.toMillis() ?? Date.now()) -
            (a.createdAt?.toMillis() ?? Date.now())
        );
        setLiveStreams(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'lives')
    );

    const activityQuery = query(
      collection(db, 'users', uid, 'activity'),
      where('recipientId', '==', uid),
      limit(30)
    );
    const unsubActivity = onSnapshot(
      activityQuery,
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ActivityItem, 'id'>),
        }));
        items.sort(
          (a, b) =>
            (b.createdAt?.toMillis() ?? Date.now()) -
            (a.createdAt?.toMillis() ?? Date.now())
        );

        if (!activityHydratedRef.current) {
          items.forEach((item) => seenActivityToastIdsRef.current.add(item.id));
          activityHydratedRef.current = true;
        } else {
          const freshUnread = items.find(
            (item) => !item.read && !seenActivityToastIdsRef.current.has(item.id)
          );
          items.forEach((item) => seenActivityToastIdsRef.current.add(item.id));

          if (freshUnread) {
            setToastActivity(freshUnread);
            if (soundNotificationsRef.current) {
              playNotificationChime();
            }
            if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
              const bodyText =
                freshUnread.type === 'like'
                  ? `@${freshUnread.actorUsername} indicó que le gusta tu foto`
                  : freshUnread.type === 'comment'
                  ? `@${freshUnread.actorUsername} comentó: "${freshUnread.snippet}"`
                  : freshUnread.type === 'follow'
                  ? `@${freshUnread.actorUsername} comenzó a seguirte`
                  : freshUnread.type === 'bot_gift'
                  ? `@${freshUnread.actorUsername} te regaló ${freshUnread.snippet}`
                  : `@${freshUnread.actorUsername} está EN VIVO: "${freshUnread.snippet}"`;
              try {
                new Notification('VibeGraNM', {
                  body: bodyText,
                  icon: OFFICIAL_APP_ICON,
                });
              } catch {
                // Ignore browser Notification failures
              }
            }
          }
        }

        setActivityItems(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `users/${uid}/activity`)
    );

    const conversationsQuery = query(
      collection(db, 'conversations'),
      where('participants', 'array-contains', uid),
      limit(30)
    );
    const unsubConversations = onSnapshot(
      conversationsQuery,
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ConversationItem, 'id'>),
        }));
        items.sort(
          (a, b) =>
            (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0)
        );

        if (!convHydratedRef.current) {
          items.forEach((c) => {
            seenConvVersionsRef.current.set(c.id, c.updatedAt?.toMillis?.() ?? 0);
          });
          convHydratedRef.current = true;
        } else {
          for (const c of items) {
            const ts = c.updatedAt?.toMillis?.() ?? Date.now();
            const prevTs = seenConvVersionsRef.current.get(c.id) ?? 0;
            seenConvVersionsRef.current.set(c.id, ts);

            if (ts > prevTs && c.lastSenderId && c.lastSenderId !== uid) {
              if (soundNotificationsRef.current) {
                playNotificationChime();
              }
              const sender = usersListRef.current.find((u) => u.uid === c.lastSenderId);
              const senderUsername = sender?.username || 'usuario';
              const senderAvatar = sender?.avatarUrl || '';
              const previewText = c.lastMessage || 'Nuevo mensaje';

              if (activeTabRef.current !== 'messages') {
                setMessageToast({
                  convId: c.id,
                  senderUid: c.lastSenderId,
                  senderUsername,
                  senderAvatar,
                  text: previewText,
                  ts,
                });
              }

              if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                try {
                  new Notification(`@${senderUsername} en VibeGraNM`, {
                    body: previewText,
                    icon: OFFICIAL_APP_ICON,
                  });
                } catch {
                  // Ignore browser Notification failures
                }
              }
              break;
            }
          }
        }

        setConversations(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'conversations')
    );

    return () => {
      unsubProfile();
      unsubPosts();
      unsubStories();
      unsubUsers();
      unsubFollows();
      unsubSaved();
      unsubLives();
      unsubActivity();
      unsubConversations();
    };
  }, [authReady, firebaseUser, currentUser?.uid]);

  const postIdsKey = useMemo(() => posts.map((p) => p.id).join(','), [posts]);
  useEffect(() => {
    if (!firebaseUser || posts.length === 0) return;
    const uid = firebaseUser.uid;
    let cancelled = false;

    async function hydrateLikes() {
      const checks = await Promise.all(
        posts.slice(0, 20).map(async (p) => {
          try {
            const snap = await getDoc(doc(db, 'posts', p.id, 'likes', uid));
            return snap.exists() ? p.id : null;
          } catch {
            return null;
          }
        })
      );
      if (!cancelled) {
        setLikedPostIds(new Set(checks.filter((id): id is string => Boolean(id))));
      }
    }
    void hydrateLikes();

    return () => {
      cancelled = true;
    };
  }, [firebaseUser, postIdsKey, posts]);

  const isMasterAdmin = Boolean(
    firebaseUser?.emailVerified && isMasterAdminEmail(firebaseUser.email)
  );

  const badgeByUid = useMemo(() => {
    const map = new Map<string, VerifiedBadgeType>();
    for (const u of usersList) {
      if (u.role === 'admin' || u.verifiedBadge === 'yellow') {
        map.set(u.uid, 'yellow');
      } else if (u.verifiedBadge === 'blue') {
        map.set(u.uid, 'blue');
      } else {
        map.set(u.uid, 'none');
      }
    }
    if (currentUser) {
      if (isMasterAdmin || currentUser.role === 'admin' || currentUser.verifiedBadge === 'yellow') {
        map.set(currentUser.uid, 'yellow');
      } else if (currentUser.verifiedBadge === 'blue') {
        map.set(currentUser.uid, 'blue');
      }
    }
    return map;
  }, [usersList, currentUser, isMasterAdmin]);

  const unreadActivityCount = useMemo(
    () => activityItems.filter((a) => !a.read).length,
    [activityItems]
  );

  const unreadConvIds = useMemo(() => {
    const next = new Set<string>();
    if (!currentUser) return next;
    for (const c of conversations) {
      if (c.lastSenderId && c.lastSenderId !== currentUser.uid) {
        const updatedMs = c.updatedAt?.toMillis?.() ?? 0;
        const seenMs = seenConvTsMap[c.id] ?? 0;
        if (updatedMs > seenMs) {
          next.add(c.id);
        }
      }
    }
    return next;
  }, [conversations, currentUser, seenConvTsMap]);

  const unreadMessageCount = unreadConvIds.size;

  const markConversationSeen = useCallback(
    (convId: string) => {
      if (!currentUser) return;
      const conv = conversations.find((c) => c.id === convId);
      const nextTs = Math.max(Date.now(), conv?.updatedAt?.toMillis?.() ?? 0);
      setSeenConvTsMap((prev) => {
        if ((prev[convId] ?? 0) >= nextTs) return prev;
        const next = { ...prev, [convId]: nextTs };
        try {
          localStorage.setItem(`vibegranm_seen_convs_${currentUser.uid}`, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
        return next;
      });
    },
    [conversations, currentUser]
  );

  const detailPost = useMemo(
    () => posts.find((p) => p.id === detailPostId) || null,
    [posts, detailPostId]
  );

  const viewedProfile = useMemo(() => {
    if (!currentUser) return null;
    if (!viewedProfileUid || viewedProfileUid === currentUser.uid) return currentUser;
    const fromList = usersList.find((u) => u.uid === viewedProfileUid);
    if (fromList) return fromList;
    if (fallbackViewedProfile?.uid === viewedProfileUid) return fallbackViewedProfile;
    return currentUser;
  }, [currentUser, usersList, viewedProfileUid, fallbackViewedProfile]);

  function handleLocalLikeChange(postId: string, liked: boolean) {
    setLikedPostIds((prev) => {
      const next = new Set(prev);
      if (liked) next.add(postId);
      else next.delete(postId);
      return next;
    });
  }

  function handleLocalSaveChange(postId: string, saved: boolean) {
    setSavedPostIds((prev) => {
      const next = new Set(prev);
      if (saved) next.add(postId);
      else next.delete(postId);
      return next;
    });
  }

  function openProfile(uid: string) {
    setViewedProfileUid(uid);
    setActiveTab('profile');
    if (currentUser && uid !== currentUser.uid && !usersList.some((u) => u.uid === uid)) {
      void fetchUserProfileById(uid).then((profile) => {
        if (profile) setFallbackViewedProfile(profile);
      });
    }
  }

  function openStory(story: StoryItem) {
    setActiveStory(story);
    setSeenStoryIds((prev) => new Set(prev).add(story.id));
  }

  const handleDismissToast = useCallback(() => {
    setToastActivity(null);
  }, []);

  const handleOpenActivityNotification = useCallback(
    (item: ActivityItem) => {
      if (currentUser && !item.read) {
        void markActivityRead(currentUser.uid, item.id);
      }
      setToastActivity(null);
      if (item.type === 'live' && item.postId) {
        setActiveLiveViewerId(item.postId);
      } else if (item.postId) {
        setDetailPostId(item.postId);
      } else {
        openProfile(item.actorId);
      }
    },
    [currentUser]
  );

  if (!authReady || (firebaseUser && profileLoading && !currentUser)) {
    return (
      <>
        {showWelcomeSplash && (
          <WelcomeSplash
            soundEnabled={preferences.soundWelcome}
            onFinish={() => setShowWelcomeSplash(false)}
          />
        )}
        <div className="min-h-dvh w-full bg-[#F6F8F9] dark:bg-[#0B0F12] flex flex-col items-center justify-center gap-3">
          <VibeLogo size="lg" />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Entrando a VibeGraNM...
          </p>
        </div>
      </>
    );
  }

  if (!firebaseUser) {
    return (
      <>
        {showWelcomeSplash && (
          <WelcomeSplash
            soundEnabled={preferences.soundWelcome}
            onFinish={() => setShowWelcomeSplash(false)}
          />
        )}
        <AuthGateView />
      </>
    );
  }

  if (!currentUser) {
    return (
      <>
        {showWelcomeSplash && (
          <WelcomeSplash
            soundEnabled={preferences.soundWelcome}
            onFinish={() => setShowWelcomeSplash(false)}
          />
        )}
        <div className="min-h-dvh w-full bg-[#F6F8F9] dark:bg-[#0B0F12] flex items-center justify-center p-6">
          <div className="max-w-sm w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13191E] p-7 text-center space-y-4">
            <VibeLogo />
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {profileError || 'No se pudo cargar tu perfil.'}
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => loadUserProfile(firebaseUser)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white px-4 py-2.5 text-sm font-semibold cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Reintentar</span>
              </button>
              <button
                type="button"
                onClick={() => signOutUser()}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cerrar sesión
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (!isMasterAdmin && isUserCurrentlyBanned(currentUser, Date.now() + banCheckTick * 0)) {
    return (
      <>
        {showWelcomeSplash && (
          <WelcomeSplash
            soundEnabled={preferences.soundWelcome}
            onFinish={() => setShowWelcomeSplash(false)}
          />
        )}
        <BannedAccountView
          profile={currentUser}
          onSignOut={() => void signOutUser()}
          onBanExpired={() => setBanCheckTick((prev) => prev + 1)}
        />
      </>
    );
  }

  return (
    <div className="min-h-dvh w-full bg-[#F6F8F9] dark:bg-[#0B0F12] text-slate-900 dark:text-slate-100 flex flex-col">
      {showWelcomeSplash && (
        <WelcomeSplash
          soundEnabled={preferences.soundWelcome}
          onFinish={() => setShowWelcomeSplash(false)}
        />
      )}

      <NotificationToast
        item={toastActivity}
        badge={toastActivity ? badgeByUid.get(toastActivity.actorId) : 'none'}
        onSelect={handleOpenActivityNotification}
        onDismiss={handleDismissToast}
        messageToast={messageToast}
        messageBadge={messageToast ? badgeByUid.get(messageToast.senderUid) : 'none'}
        onSelectMessage={(toast) => {
          setMessageToast(null);
          setMessagePartnerUid(toast.senderUid);
          markConversationSeen(toast.convId);
          setActiveTab('messages');
        }}
        onDismissMessage={() => setMessageToast(null)}
      />

      {/* Vertical App Top Bar */}
      <header className="sticky top-0 z-30 h-[52px] border-b border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-[#13191E]/95 backdrop-blur-md">
        <div className="max-w-2xl mx-auto h-full px-3 sm:px-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('feed')}
            className="cursor-pointer shrink-0"
          >
            <VibeLogo size="sm" />
          </button>

          <div className="flex items-center gap-1">
            {isMasterAdmin && (
              <button
                type="button"
                onClick={() => setAdminPanelOpen((prev) => !prev)}
                aria-label="Abrir o cerrar panel de RHAAXGTA"
                className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  adminPanelOpen
                    ? 'border-yellow-400 bg-yellow-400/20 text-slate-900 dark:text-yellow-300'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5 text-yellow-500 shrink-0" />
                <span>{ADMIN_DISPLAY_NAME}</span>
                <VerifiedBadge badge="yellow" size="xs" />
              </button>
            )}
            <button
              type="button"
              onClick={() => updatePreferences({ darkMode: !darkMode })}
              aria-label="Cambiar tema claro u oscuro"
              className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {darkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('activity')}
              aria-label="Actividad"
              className={`relative min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
                activeTab === 'activity'
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-slate-700 dark:text-slate-200'
              }`}
            >
              <Bell className="h-5 w-5" />
              {unreadActivityCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadActivityCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setCreatePostInitialMode('image');
                setCreatePostOpen(true);
              }}
              aria-label="Crear publicación"
              className="min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <PlusSquare className="h-4 w-4" />
              <span className="hidden xs:inline sm:inline">Publicar</span>
            </button>
            <button
              type="button"
              onClick={() => signOutUser()}
              aria-label="Cerrar sesión"
              className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Full-Height Vertical App Stream with Right-Swipe to Return to Inicio */}
      <main
        className="relative flex-1 w-full max-w-2xl mx-auto px-3 sm:px-4 py-4 pb-20"
        onTouchStart={(e) => {
          if (!preferences.swipeGestures || activeTab === 'feed' || e.touches.length !== 1) {
            swipeStartRef.current = null;
            return;
          }
          const target = e.target as HTMLElement | null;
          const blocked = Boolean(
            target?.closest('[data-no-swipe="true"], input, textarea, select')
          );
          swipeStartRef.current = {
            x: e.touches[0].clientX,
            y: e.touches[0].clientY,
            allowed: !blocked,
          };
        }}
        onTouchMove={(e) => {
          const start = swipeStartRef.current;
          if (!start || !start.allowed || e.touches.length !== 1) return;
          const dx = e.touches[0].clientX - start.x;
          const dy = e.touches[0].clientY - start.y;
          if (dx > 16 && Math.abs(dx) > Math.abs(dy) * 1.25) {
            setSwipeHintPx(Math.min(72, Math.round(dx * 0.45)));
          } else if (dx <= 10 && swipeHintPx > 0) {
            setSwipeHintPx(0);
          }
        }}
        onTouchEnd={(e) => {
          const start = swipeStartRef.current;
          swipeStartRef.current = null;
          setSwipeHintPx(0);
          if (!start || !start.allowed || e.changedTouches.length === 0) return;
          const dx = e.changedTouches[0].clientX - start.x;
          const dy = e.changedTouches[0].clientY - start.y;
          if (dx > 72 && Math.abs(dx) > Math.abs(dy) * 1.35) {
            setActiveTab('feed');
            setViewedProfileUid(null);
          }
        }}
        onTouchCancel={() => {
          swipeStartRef.current = null;
          setSwipeHintPx(0);
        }}
      >
        {swipeHintPx > 0 && activeTab !== 'feed' && (
          <div
            aria-hidden="true"
            style={{ transform: `translateX(${swipeHintPx - 24}px)` }}
            className="fixed left-3 top-1/2 -translate-y-1/2 z-40 px-3 py-2 rounded-full bg-teal-700 text-white text-xs font-semibold shadow-lg inline-flex items-center gap-1.5 pointer-events-none"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Inicio</span>
          </div>
        )}
        {activeTab === 'feed' && (
          <div className="space-y-4">
            <StoriesBar
              stories={stories}
              liveStreams={liveStreams}
              currentUser={currentUser}
              badgeByUid={badgeByUid}
              seenStoryIds={seenStoryIds}
              onOpenStory={openStory}
              onCreateStory={() => setCreateStoryOpen(true)}
              onOpenLiveStudio={() => setLiveStudioOpen(true)}
              onOpenLiveViewer={(liveId) => setActiveLiveViewerId(liveId)}
            />

            {posts.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13191E] p-10 text-center space-y-4">
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                  Aún no hay publicaciones en el muro
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                  Sube tu primera foto para empezar a compartir en tiempo real en VibeGraNM.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCreatePostInitialMode('image');
                    setCreatePostOpen(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white px-5 py-2.5 text-sm font-semibold cursor-pointer"
                >
                  <PlusSquare className="h-4 w-4" />
                  <span>Subir primera foto</span>
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {posts.map((post) => (
                  <FeedPostCard
                    key={post.id}
                    post={post}
                    currentUser={currentUser}
                    badgeByUid={badgeByUid}
                    isLiked={likedPostIds.has(post.id)}
                    isSaved={savedPostIds.has(post.id)}
                    onLocalLikeChange={handleLocalLikeChange}
                    onLocalSaveChange={handleLocalSaveChange}
                    onOpenDetail={(p) => setDetailPostId(p.id)}
                    onOpenProfile={openProfile}
                    onSelectTag={(tag) => {
                      setExploreTag(tag);
                      setActiveTab('explore');
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'explore' && (
          <ExploreView
            posts={posts}
            users={usersList}
            currentUser={currentUser}
            followingIds={followingIds}
            likedPostIds={likedPostIds}
            savedPostIds={savedPostIds}
            badgeByUid={badgeByUid}
            initialTag={exploreTag}
            onClearInitialTag={() => setExploreTag('')}
            onLocalLikeChange={handleLocalLikeChange}
            onLocalSaveChange={handleLocalSaveChange}
            onOpenPost={(p) => setDetailPostId(p.id)}
            onOpenProfile={openProfile}
            onOpenCreateVideo={() => {
              setCreatePostInitialMode('video');
              setCreatePostOpen(true);
            }}
          />
        )}

        {activeTab === 'messages' && (
          <MessagesView
            currentUser={currentUser}
            allUsers={usersList}
            initialPartnerUid={messagePartnerUid}
            conversations={conversations}
            unreadConvIds={unreadConvIds}
            onMarkConversationSeen={markConversationSeen}
          />
        )}

        {activeTab === 'activity' && (
          <ActivityView
            items={activityItems}
            currentUid={currentUser.uid}
            badgeByUid={badgeByUid}
            onOpenProfile={openProfile}
            onOpenPostById={(id) => setDetailPostId(id)}
            onOpenLiveById={(id) => setActiveLiveViewerId(id)}
          />
        )}

        {activeTab === 'profile' && viewedProfile && (
          <ProfileView
            profile={viewedProfile}
            currentUser={currentUser}
            isCurrentUserAdmin={isMasterAdmin}
            posts={posts}
            savedPostIds={savedPostIds}
            isFollowing={followingIds.has(viewedProfile.uid)}
            preferences={preferences}
            onUpdatePreferences={updatePreferences}
            onReplayWelcome={() => setShowWelcomeSplash(true)}
            onBackHome={() => {
              setViewedProfileUid(null);
              setActiveTab('feed');
            }}
            onOpenPost={(p) => setDetailPostId(p.id)}
            onMessageUser={(uid) => {
              setMessagePartnerUid(uid);
              setActiveTab('messages');
            }}
          />
        )}
      </main>

      {/* Fixed Vertical App Bottom Navigation Bar */}
      <nav
        aria-label="Navegación principal"
        className="fixed bottom-0 left-0 right-0 z-30 h-14 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#13191E]/95 backdrop-blur-md"
      >
        <div className="max-w-2xl mx-auto h-full grid grid-cols-5 items-center">
          <button
            type="button"
            onClick={() => setActiveTab('feed')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              activeTab === 'feed'
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Home className="h-5 w-5" />
            <span className="text-[11px] font-medium">Inicio</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('explore')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              activeTab === 'explore'
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Compass className="h-5 w-5" />
            <span className="text-[11px] font-medium">Explorar</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCreatePostInitialMode('image');
              setCreatePostOpen(true);
            }}
            className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-teal-700 dark:text-teal-400 cursor-pointer"
          >
            <PlusSquare className="h-5 w-5" />
            <span className="text-[11px] font-medium">Crear</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('messages')}
            className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              activeTab === 'messages'
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <div className="relative">
              <MessageCircle className="h-5 w-5" />
              {unreadMessageCount > 0 && (
                <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-teal-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadMessageCount}
                </span>
              )}
            </div>
            <span className="text-[11px] font-medium">Mensajes</span>
          </button>
          <button
            type="button"
            onClick={() => openProfile(currentUser.uid)}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              activeTab === 'profile'
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <UserIcon className="h-5 w-5" />
            <span className="text-[11px] font-medium">Perfil</span>
          </button>
        </div>
      </nav>

      {/* Modals & Exclusive Admin Drawer */}
      {isMasterAdmin && (
        <AdminPanelDrawer
          open={adminPanelOpen}
          onClose={() => setAdminPanelOpen(false)}
          currentUser={currentUser}
          usersList={usersList}
          posts={posts}
          onOpenProfile={openProfile}
        />
      )}

      {createPostOpen && (
        <CreatePostModal
          currentUser={currentUser}
          initialMode={createPostInitialMode}
          onClose={() => setCreatePostOpen(false)}
          onPublished={(publishedMediaType) =>
            setActiveTab(publishedMediaType === 'video' ? 'explore' : 'feed')
          }
        />
      )}

      {createStoryOpen && (
        <CreateStoryModal
          currentUser={currentUser}
          onClose={() => setCreateStoryOpen(false)}
        />
      )}

      {activeStory && (
        <StoryViewerModal
          stories={stories}
          activeStory={activeStory}
          currentUid={currentUser.uid}
          badgeByUid={badgeByUid}
          onSelectStory={openStory}
          onClose={() => setActiveStory(null)}
        />
      )}

      {detailPost && (
        <PostDetailModal
          post={detailPost}
          currentUser={currentUser}
          badgeByUid={badgeByUid}
          isLiked={likedPostIds.has(detailPost.id)}
          isSaved={savedPostIds.has(detailPost.id)}
          onLocalLikeChange={handleLocalLikeChange}
          onLocalSaveChange={handleLocalSaveChange}
          onOpenProfile={openProfile}
          onClose={() => setDetailPostId(null)}
        />
      )}

      {liveStudioOpen && (
        <LiveStudioModal
          currentUser={currentUser}
          badgeByUid={badgeByUid}
          onClose={() => setLiveStudioOpen(false)}
        />
      )}

      {activeLiveViewerId && (
        <LiveViewerModal
          liveId={activeLiveViewerId}
          currentUser={currentUser}
          badgeByUid={badgeByUid}
          onClose={() => setActiveLiveViewerId(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <VibeGraNMApp />
    </ErrorBoundary>
  );
}
