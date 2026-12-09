import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ADMIN_DISPLAY_NAME,
  ADMIN_EMAIL,
  GENERATED_GALLERY_ASSETS,
  MAX_BOT_FOLLOWERS_GIFT,
  MAX_LIMITS,
  MIN_LIVE_FOLLOWERS,
  OFFICIAL_APP_ICON,
  TEMP_BAN_DAYS,
  type BanStatus,
  type PostItem,
  type StoryVibeTheme,
  type UserProfile,
  type UserStickerItem,
  type VibeFilterName,
} from '../types/vibegranm';

export function isMasterAdminEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === ADMIN_EMAIL;
}

function sanitizeUsername(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '')
    .slice(0, MAX_LIMITS.USERNAME_MAX);
  if (cleaned.length >= MAX_LIMITS.USERNAME_MIN) return cleaned;
  return `vibe_${Math.random().toString(36).slice(2, 7)}`;
}

function clampString(val: string, max: number): string {
  return val.trim().slice(0, max);
}

function sanitizeTags(tags: string[]): string[] {
  return tags
    .map((t) => t.replace(/^#/, '').trim().toLowerCase().slice(0, MAX_LIMITS.TAG_LEN_MAX))
    .filter((t) => t.length > 0)
    .slice(0, MAX_LIMITS.TAGS_MAX);
}

export async function uploadPngDataUrl(dataUrl: string): Promise<string> {
  const res = await fetch('/api/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dataUrl }),
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Error al subir el sticker.');
  }
  const payload = (await res.json()) as { url: string };
  return payload.url;
}

export async function uploadImageFile(file: File): Promise<string> {
  const dataUrl = await compressImageToDataUrl(file, 1080, 0.84);
  const res = await fetch('/api/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dataUrl }),
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Error al subir la imagen.');
  }
  const payload = (await res.json()) as { url: string };
  return payload.url;
}

function compressImageToDataUrl(file: File, maxDim: number, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Archivo de imagen inválido.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadAudioFile(file: File): Promise<string> {
  if (file.size > 3.5 * 1024 * 1024) {
    throw new Error('El audio debe pesar menos de 3.5 MB.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de audio.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });

  const res = await fetch('/api/upload-audio', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dataUrl }),
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Error al subir el audio.');
  }
  const payload = (await res.json()) as { url: string };
  return payload.url;
}

export async function uploadVideoFile(file: File): Promise<string> {
  if (file.size > 24 * 1024 * 1024) {
    throw new Error('El video debe pesar menos de 24 MB.');
  }
  const contentType = file.type || 'video/mp4';
  const res = await fetch('/api/upload-video', {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body: file,
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Error al subir el video.');
  }
  const payload = (await res.json()) as { url: string };
  return payload.url;
}

export async function generateVideoPosterUrl(videoSrc: string): Promise<string> {
  try {
    const blob = await new Promise<Blob | null>((resolve) => {
      const video = document.createElement('video');
      video.crossOrigin = 'anonymous';
      video.muted = true;
      video.playsInline = true;
      video.preload = 'metadata';

      const timer = window.setTimeout(() => resolve(null), 4000);
      const cleanup = () => {
        window.clearTimeout(timer);
        video.removeAttribute('src');
        video.load();
      };

      video.onloadeddata = () => {
        try {
          video.currentTime = Math.min(0.2, video.duration ? video.duration / 2 : 0);
        } catch {
          cleanup();
          resolve(null);
        }
      };

      video.onseeked = () => {
        try {
          const w = video.videoWidth || 720;
          const h = video.videoHeight || 720;
          const maxDim = 720;
          const scale = Math.min(1, maxDim / Math.max(w, h));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            cleanup();
            resolve(null);
            return;
          }
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(
            (b) => {
              cleanup();
              resolve(b);
            },
            'image/jpeg',
            0.78
          );
        } catch {
          cleanup();
          resolve(null);
        }
      };

      video.onerror = () => {
        cleanup();
        resolve(null);
      };

      video.src = videoSrc;
    });

    if (!blob) return OFFICIAL_APP_ICON;
    const posterFile = new File([blob], `poster-${Date.now()}.jpg`, { type: 'image/jpeg' });
    return await uploadImageFile(posterFile);
  } catch {
    return OFFICIAL_APP_ICON;
  }
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const publicRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'user_private', user.uid);
  const isAdminAccount = isMasterAdminEmail(user.email) && Boolean(user.emailVerified);

  let snap;
  try {
    snap = await getDoc(publicRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
  }

  if (snap.exists()) {
    const existingData = snap.data() as UserProfile;
    if (
      isAdminAccount &&
      (existingData.role !== 'admin' ||
        existingData.verifiedBadge !== 'yellow' ||
        existingData.displayName !== ADMIN_DISPLAY_NAME)
    ) {
      try {
        await updateDoc(publicRef, {
          displayName: ADMIN_DISPLAY_NAME,
          role: 'admin',
          verifiedBadge: 'yellow',
          updatedAt: serverTimestamp(),
        });
        return {
          ...existingData,
          displayName: ADMIN_DISPLAY_NAME,
          role: 'admin',
          verifiedBadge: 'yellow',
        };
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
      }
    }
    return existingData;
  }

  const emailPrefix = user.email ? user.email.split('@')[0] : '';
  const username = isAdminAccount
    ? 'rhaaxgta'
    : sanitizeUsername(emailPrefix || user.displayName || user.uid.slice(0, 8));
  const displayName = isAdminAccount
    ? ADMIN_DISPLAY_NAME
    : clampString(user.displayName || username, MAX_LIMITS.DISPLAY_NAME_MAX) || 'Creador VibeGraNM';
  const avatarUrl = clampString(user.photoURL || '', MAX_LIMITS.URL_MAX);

  const newProfile = {
    uid: user.uid,
    username,
    displayName,
    bio: isAdminAccount
      ? 'Fundador y administrador oficial de VibeGraNM.'
      : 'Explorando luz, color y momentos en VibeGraNM.',
    avatarUrl,
    accentColor: '#0D9488',
    followersCount: 0,
    followingCount: 0,
    postsCount: 0,
    isPublicProfile: true,
    role: isAdminAccount ? ('admin' as const) : ('user' as const),
    verifiedBadge: isAdminAccount ? ('yellow' as const) : ('none' as const),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(publicRef, newProfile);
    batch.set(privateRef, {
      uid: user.uid,
      email: clampString(user.email || '', 160),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}`);
  }

  return newProfile as unknown as UserProfile;
}

export async function updateUserProfile(
  uid: string,
  updates: {
    username: string;
    displayName: string;
    bio: string;
    avatarUrl: string;
    bannerUrl?: string;
    accentColor: string;
  },
  isAdminAccount = false
): Promise<void> {
  const cleanUsername = sanitizeUsername(updates.username);
  const cleanDisplay = isAdminAccount
    ? ADMIN_DISPLAY_NAME
    : clampString(updates.displayName, MAX_LIMITS.DISPLAY_NAME_MAX) || cleanUsername;
  const cleanBio = clampString(updates.bio, MAX_LIMITS.BIO_MAX);
  const cleanAvatar = clampString(updates.avatarUrl, MAX_LIMITS.URL_MAX);
  const cleanAccent = clampString(updates.accentColor || '#0D9488', 20);

  try {
    const payload: Record<string, unknown> = {
      username: cleanUsername,
      displayName: cleanDisplay,
      bio: cleanBio,
      avatarUrl: cleanAvatar,
      accentColor: cleanAccent,
      updatedAt: serverTimestamp(),
    };
    if (updates.bannerUrl !== undefined) {
      payload.bannerUrl = clampString(updates.bannerUrl, MAX_LIMITS.URL_MAX);
    }
    if (isAdminAccount) {
      payload.role = 'admin';
      payload.verifiedBadge = 'yellow';
    }
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function fetchPublicUsersForSearch(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'users'), where('isPublicProfile', '==', true), limit(500))
    );
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function fetchUserProfileById(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch {
    return null;
  }
}

export async function setUserVerifiedBadge(
  targetUid: string,
  badge: 'none' | 'blue'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      verifiedBadge: badge,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function giftBotFollowers(
  adminUser: UserProfile,
  targetUser: UserProfile,
  rawAmount: number
): Promise<number> {
  const amount = Math.floor(Number(rawAmount));
  if (!Number.isFinite(amount) || amount < 1 || amount > MAX_BOT_FOLLOWERS_GIFT) {
    throw new Error(`Elige entre 1 y ${MAX_BOT_FOLLOWERS_GIFT.toLocaleString('es-ES')} seguidores.`);
  }

  const targetRef = doc(db, 'users', targetUser.uid);
  const actRef = doc(collection(db, 'users', targetUser.uid, 'activity'));

  try {
    const batch = writeBatch(db);
    batch.update(targetRef, {
      followersCount: increment(amount),
      updatedAt: serverTimestamp(),
    });
    batch.set(actRef, {
      recipientId: targetUser.uid,
      actorId: adminUser.uid,
      actorUsername: clampString(adminUser.username, MAX_LIMITS.USERNAME_MAX),
      actorAvatar: clampString(adminUser.avatarUrl, MAX_LIMITS.URL_MAX),
      type: 'bot_gift',
      postId: '',
      snippet: clampString(
        `+${amount.toLocaleString('es-ES')} seguidores bots regalados`,
        120
      ),
      read: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return amount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${targetUser.uid}`);
  }
}

export async function setUserBanStatus(
  targetUid: string,
  status: BanStatus
): Promise<void> {
  try {
    if (status === 'temp_5d') {
      const expiresAt = Timestamp.fromMillis(
        Date.now() + TEMP_BAN_DAYS * 24 * 60 * 60 * 1000
      );
      await updateDoc(doc(db, 'users', targetUid), {
        banStatus: 'temp_5d',
        banExpiresAt: expiresAt,
        bannedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (status === 'permanent') {
      await updateDoc(doc(db, 'users', targetUid), {
        banStatus: 'permanent',
        banExpiresAt: null,
        bannedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', targetUid), {
        banStatus: 'none',
        banExpiresAt: null,
        bannedAt: null,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function createPost(
  profile: UserProfile,
  payload: {
    imageUrl: string;
    mediaType?: 'image' | 'video';
    videoUrl?: string;
    filterName: VibeFilterName;
    caption: string;
    location: string;
    tags: string[];
    musicTrackId?: string;
    musicTitle?: string;
    musicArtist?: string;
    musicUrl?: string;
  }
): Promise<string> {
  const postRef = doc(collection(db, 'posts'));
  const userRef = doc(db, 'users', profile.uid);
  const mediaType = payload.mediaType === 'video' ? 'video' : 'image';

  const postDoc = {
    authorId: profile.uid,
    authorUsername: clampString(profile.username, MAX_LIMITS.USERNAME_MAX),
    authorDisplayName: clampString(profile.displayName, MAX_LIMITS.DISPLAY_NAME_MAX),
    authorAvatar: clampString(profile.avatarUrl, MAX_LIMITS.URL_MAX),
    imageUrl: clampString(payload.imageUrl || OFFICIAL_APP_ICON, MAX_LIMITS.URL_MAX),
    mediaType,
    videoUrl: clampString(payload.videoUrl || '', MAX_LIMITS.URL_MAX),
    filterName: payload.filterName,
    caption: clampString(payload.caption, MAX_LIMITS.CAPTION_MAX),
    location: clampString(payload.location, MAX_LIMITS.LOCATION_MAX),
    tags: sanitizeTags(payload.tags),
    visibility: 'public',
    likesCount: 0,
    commentsCount: 0,
    musicTrackId: clampString(payload.musicTrackId || '', MAX_LIMITS.MUSIC_TRACK_ID_MAX),
    musicTitle: clampString(payload.musicTitle || '', MAX_LIMITS.MUSIC_TITLE_MAX),
    musicArtist: clampString(payload.musicArtist || '', MAX_LIMITS.MUSIC_ARTIST_MAX),
    musicUrl: clampString(payload.musicUrl || '', MAX_LIMITS.URL_MAX),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(postRef, postDoc);
    batch.update(userRef, {
      postsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return postRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `posts/${postRef.id}`);
  }
}

export async function updatePostDetails(
  postId: string,
  updates: {
    caption: string;
    location: string;
    tags: string[];
    filterName: VibeFilterName;
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'posts', postId), {
      caption: clampString(updates.caption, MAX_LIMITS.CAPTION_MAX),
      location: clampString(updates.location, MAX_LIMITS.LOCATION_MAX),
      tags: sanitizeTags(updates.tags),
      filterName: updates.filterName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function deletePost(postId: string, authorId: string): Promise<void> {
  try {
    const authorRef = doc(db, 'users', authorId);
    const authorSnap = await getDoc(authorRef);
    const batch = writeBatch(db);
    batch.delete(doc(db, 'posts', postId));
    if (authorSnap.exists() && ((authorSnap.data().postsCount as number) || 0) > 0) {
      batch.update(authorRef, {
        postsCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `posts/${postId}`);
  }
}

export async function adminDeletePost(post: PostItem): Promise<void> {
  await deletePost(post.id, post.authorId);
}

export async function toggleLikePost(
  post: PostItem,
  actor: UserProfile,
  currentlyLiked: boolean
): Promise<void> {
  const postRef = doc(db, 'posts', post.id);
  const likeRef = doc(db, 'posts', post.id, 'likes', actor.uid);

  try {
    const batch = writeBatch(db);
    if (currentlyLiked) {
      batch.delete(likeRef);
      batch.update(postRef, {
        likesCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(likeRef, {
        userId: actor.uid,
        username: clampString(actor.username, MAX_LIMITS.USERNAME_MAX),
        createdAt: serverTimestamp(),
      });
      batch.update(postRef, {
        likesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      if (post.authorId !== actor.uid) {
        const actRef = doc(collection(db, 'users', post.authorId, 'activity'));
        batch.set(actRef, {
          recipientId: post.authorId,
          actorId: actor.uid,
          actorUsername: clampString(actor.username, MAX_LIMITS.USERNAME_MAX),
          actorAvatar: clampString(actor.avatarUrl, MAX_LIMITS.URL_MAX),
          type: 'like',
          postId: post.id,
          snippet: clampString(post.caption || 'Le gustó tu publicación', 120),
          read: false,
          createdAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `posts/${post.id}/likes/${actor.uid}`);
  }
}

export async function addPostComment(
  post: PostItem,
  actor: UserProfile,
  text: string
): Promise<void> {
  const cleanText = clampString(text, MAX_LIMITS.COMMENT_MAX);
  if (!cleanText) return;

  const postRef = doc(db, 'posts', post.id);
  const commentRef = doc(collection(db, 'posts', post.id, 'comments'));

  try {
    const batch = writeBatch(db);
    batch.set(commentRef, {
      authorId: actor.uid,
      authorUsername: clampString(actor.username, MAX_LIMITS.USERNAME_MAX),
      authorAvatar: clampString(actor.avatarUrl, MAX_LIMITS.URL_MAX),
      text: cleanText,
      createdAt: serverTimestamp(),
    });
    batch.update(postRef, {
      commentsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    if (post.authorId !== actor.uid) {
      const actRef = doc(collection(db, 'users', post.authorId, 'activity'));
      batch.set(actRef, {
        recipientId: post.authorId,
        actorId: actor.uid,
        actorUsername: clampString(actor.username, MAX_LIMITS.USERNAME_MAX),
        actorAvatar: clampString(actor.avatarUrl, MAX_LIMITS.URL_MAX),
        type: 'comment',
        postId: post.id,
        snippet: clampString(cleanText, 120),
        read: false,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `posts/${post.id}/comments/${commentRef.id}`);
  }
}

export async function deletePostComment(postId: string, commentId: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'posts', postId, 'comments', commentId));
    batch.update(doc(db, 'posts', postId), {
      commentsCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `posts/${postId}/comments/${commentId}`);
  }
}

export async function toggleSavePost(
  uid: string,
  postId: string,
  currentlySaved: boolean
): Promise<void> {
  const savedRef = doc(db, 'users', uid, 'saved', postId);
  try {
    if (currentlySaved) {
      await deleteDoc(savedRef);
    } else {
      await setDoc(savedRef, {
        postId,
        userId: uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/saved/${postId}`);
  }
}

export async function toggleFollowUser(
  actor: UserProfile,
  target: UserProfile,
  currentlyFollowing: boolean
): Promise<void> {
  if (actor.uid === target.uid) return;
  const followId = `${actor.uid}_${target.uid}`;
  const followRef = doc(db, 'follows', followId);
  const actorRef = doc(db, 'users', actor.uid);
  const targetRef = doc(db, 'users', target.uid);

  try {
    const batch = writeBatch(db);
    if (currentlyFollowing) {
      batch.delete(followRef);
      batch.update(actorRef, {
        followingCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      batch.update(targetRef, {
        followersCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(followRef, {
        followerId: actor.uid,
        targetUserId: target.uid,
        createdAt: serverTimestamp(),
      });
      batch.update(actorRef, {
        followingCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      batch.update(targetRef, {
        followersCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      const actRef = doc(collection(db, 'users', target.uid, 'activity'));
      batch.set(actRef, {
        recipientId: target.uid,
        actorId: actor.uid,
        actorUsername: clampString(actor.username, MAX_LIMITS.USERNAME_MAX),
        actorAvatar: clampString(actor.avatarUrl, MAX_LIMITS.URL_MAX),
        type: 'follow',
        postId: '',
        snippet: 'Comenzó a seguirte en VibeGraNM',
        read: false,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `follows/${followId}`);
  }
}

export async function createStory(
  profile: UserProfile,
  payload: {
    imageUrl: string;
    caption: string;
    vibeTheme: StoryVibeTheme;
    musicTrackId?: string;
    musicTitle?: string;
    musicArtist?: string;
    musicUrl?: string;
  }
): Promise<void> {
  const storyRef = doc(collection(db, 'stories'));
  try {
    await setDoc(storyRef, {
      authorId: profile.uid,
      authorUsername: clampString(profile.username, MAX_LIMITS.USERNAME_MAX),
      authorAvatar: clampString(profile.avatarUrl, MAX_LIMITS.URL_MAX),
      imageUrl: clampString(payload.imageUrl, MAX_LIMITS.URL_MAX),
      caption: clampString(payload.caption, MAX_LIMITS.STORY_CAPTION_MAX),
      vibeTheme: payload.vibeTheme,
      visibility: 'public',
      musicTrackId: clampString(payload.musicTrackId || '', MAX_LIMITS.MUSIC_TRACK_ID_MAX),
      musicTitle: clampString(payload.musicTitle || '', MAX_LIMITS.MUSIC_TITLE_MAX),
      musicArtist: clampString(payload.musicArtist || '', MAX_LIMITS.MUSIC_ARTIST_MAX),
      musicUrl: clampString(payload.musicUrl || '', MAX_LIMITS.URL_MAX),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `stories/${storyRef.id}`);
  }
}

export async function deleteStory(storyId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'stories', storyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stories/${storyId}`);
  }
}

export function getConversationId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export async function sendDirectMessage(
  senderUid: string,
  recipientUid: string,
  text: string,
  conversationExists: boolean,
  sticker?: { url: string; label?: string }
): Promise<void> {
  const cleanStickerUrl = clampString(sticker?.url || '', MAX_LIMITS.URL_MAX);
  const cleanStickerLabel = clampString(sticker?.label || '', MAX_LIMITS.STICKER_LABEL_MAX);
  const cleanText = cleanStickerUrl
    ? cleanStickerLabel || 'Sticker'
    : clampString(text, MAX_LIMITS.MESSAGE_MAX);

  if (!cleanText || senderUid === recipientUid) return;

  const lastMessageSummary = cleanStickerUrl
    ? cleanStickerLabel
      ? `Sticker: ${cleanStickerLabel}`
      : 'Envió un sticker'
    : cleanText;

  const convId = getConversationId(senderUid, recipientUid);
  const convRef = doc(db, 'conversations', convId);
  const msgRef = doc(collection(db, 'conversations', convId, 'messages'));

  const buildMessagePayload = () =>
    cleanStickerUrl
      ? {
          senderId: senderUid,
          text: cleanText,
          stickerUrl: cleanStickerUrl,
          stickerLabel: cleanStickerLabel,
          createdAt: serverTimestamp(),
        }
      : {
          senderId: senderUid,
          text: cleanText,
          createdAt: serverTimestamp(),
        };

  const commitSend = async (useUpdate: boolean) => {
    const batch = writeBatch(db);
    if (!useUpdate) {
      batch.set(convRef, {
        participants: [senderUid, recipientUid].sort(),
        lastMessage: lastMessageSummary,
        lastSenderId: senderUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(convRef, {
        lastMessage: lastMessageSummary,
        lastSenderId: senderUid,
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(msgRef, buildMessagePayload());
    await batch.commit();
  };

  try {
    await commitSend(conversationExists);
  } catch (err) {
    // Handle concurrent first-message race condition seamlessly
    try {
      await commitSend(!conversationExists);
    } catch (retryErr) {
      handleFirestoreError(
        retryErr ?? err,
        OperationType.WRITE,
        `conversations/${convId}/messages/${msgRef.id}`
      );
    }
  }
}

export async function createUserSticker(
  owner: UserProfile,
  payload: {
    imageDataUrl: string;
    label: string;
    isFavorite?: boolean;
  }
): Promise<UserStickerItem> {
  const imageUrl = await uploadPngDataUrl(payload.imageDataUrl);
  const stickerRef = doc(collection(db, 'users', owner.uid, 'stickers'));
  const cleanLabel = clampString(payload.label || 'Mi sticker', MAX_LIMITS.STICKER_LABEL_MAX);
  const isFavorite = payload.isFavorite ?? true;

  try {
    await setDoc(stickerRef, {
      ownerId: owner.uid,
      creatorId: owner.uid,
      creatorUsername: clampString(owner.username, MAX_LIMITS.USERNAME_MAX),
      imageUrl: clampString(imageUrl, MAX_LIMITS.URL_MAX),
      label: cleanLabel,
      isFavorite,
      createdAt: serverTimestamp(),
    });
    return {
      id: stickerRef.id,
      ownerId: owner.uid,
      creatorId: owner.uid,
      creatorUsername: owner.username,
      imageUrl,
      label: cleanLabel,
      isFavorite,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${owner.uid}/stickers/${stickerRef.id}`);
  }
}

export async function saveStickerToFavorites(
  owner: UserProfile,
  payload: {
    imageUrl: string;
    label?: string;
    creatorId: string;
    creatorUsername: string;
  }
): Promise<void> {
  const cleanUrl = clampString(payload.imageUrl, MAX_LIMITS.URL_MAX);
  if (!cleanUrl) return;
  const stickerRef = doc(collection(db, 'users', owner.uid, 'stickers'));
  try {
    await setDoc(stickerRef, {
      ownerId: owner.uid,
      creatorId: clampString(payload.creatorId || owner.uid, 128),
      creatorUsername: clampString(payload.creatorUsername || owner.username, MAX_LIMITS.USERNAME_MAX),
      imageUrl: cleanUrl,
      label: clampString(payload.label || 'Sticker', MAX_LIMITS.STICKER_LABEL_MAX),
      isFavorite: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${owner.uid}/stickers/${stickerRef.id}`);
  }
}

export async function toggleStickerFavorite(
  ownerUid: string,
  stickerId: string,
  nextFavorite: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', ownerUid, 'stickers', stickerId), {
      isFavorite: nextFavorite,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${ownerUid}/stickers/${stickerId}`);
  }
}

export async function deleteUserSticker(ownerUid: string, stickerId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', ownerUid, 'stickers', stickerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${ownerUid}/stickers/${stickerId}`);
  }
}

export async function markActivityRead(uid: string, activityId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'activity', activityId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/activity/${activityId}`);
  }
}

export async function seedStarterGallery(profile: UserProfile): Promise<void> {
  const starterPosts: {
    imageUrl: string;
    filterName: VibeFilterName;
    caption: string;
    location: string;
    tags: string[];
  }[] = [
    {
      imageUrl: GENERATED_GALLERY_ASSETS.urbanAlley,
      filterName: 'Jade Cine',
      caption: 'Reflejos de lluvia entre piedra antigua y faroles cálidos al caer la tarde.',
      location: 'Barrio Gótico',
      tags: ['nocturna', 'urbano', 'lluvia', '35mm'],
    },
    {
      imageUrl: GENERATED_GALLERY_ASSETS.coffeeStudio,
      filterName: 'Natural',
      caption: 'Ritual de mañana: filtrado artesanal, luz de ventana y bocetos nuevos.',
      location: 'Estudio Norte',
      tags: ['cafe', 'estudio', 'minimal', 'mañana'],
    },
    {
      imageUrl: GENERATED_GALLERY_ASSETS.alpineDusk,
      filterName: 'Brisa Teal',
      caption: 'Crestas alpinas sobre un mar de niebla justo antes de la primera estrella.',
      location: 'Dolomitas',
      tags: ['montaña', 'paisaje', 'crepusculo'],
    },
    {
      imageUrl: GENERATED_GALLERY_ASSETS.vinylLounge,
      filterName: 'Ámbar Vivo',
      caption: 'Sesión analógica de viernes: vinilos clásicos y sol dorado de las cinco.',
      location: 'Sala Sonora',
      tags: ['vinilo', 'musica', 'analogico'],
    },
  ];

  const batch = writeBatch(db);
  for (const item of starterPosts) {
    const postRef = doc(collection(db, 'posts'));
    batch.set(postRef, {
      authorId: profile.uid,
      authorUsername: clampString(profile.username, MAX_LIMITS.USERNAME_MAX),
      authorDisplayName: clampString(profile.displayName, MAX_LIMITS.DISPLAY_NAME_MAX),
      authorAvatar: clampString(profile.avatarUrl, MAX_LIMITS.URL_MAX),
      imageUrl: item.imageUrl,
      filterName: item.filterName,
      caption: item.caption,
      location: item.location,
      tags: item.tags,
      visibility: 'public',
      likesCount: 0,
      commentsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const storyRef = doc(collection(db, 'stories'));
  batch.set(storyRef, {
    authorId: profile.uid,
    authorUsername: clampString(profile.username, MAX_LIMITS.USERNAME_MAX),
    authorAvatar: clampString(profile.avatarUrl, MAX_LIMITS.URL_MAX),
    imageUrl: GENERATED_GALLERY_ASSETS.alpineDusk,
    caption: 'Explorando nuevas vibras visuales en VibeGraNM',
    vibeTheme: 'jade',
    visibility: 'public',
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', profile.uid), {
    postsCount: increment(starterPosts.length),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'posts');
  }
}

export async function startLiveStream(host: UserProfile, title: string): Promise<string> {
  if ((host.followersCount ?? 0) < MIN_LIVE_FOLLOWERS) {
    throw new Error(`Necesitas al menos ${MIN_LIVE_FOLLOWERS} seguidores para iniciar un Live.`);
  }

  const liveRef = doc(collection(db, 'lives'));
  const cleanTitle = clampString(title || 'Transmisión en vivo', MAX_LIMITS.LIVE_TITLE_MAX);

  try {
    await setDoc(liveRef, {
      hostId: host.uid,
      hostUsername: clampString(host.username, MAX_LIMITS.USERNAME_MAX),
      hostDisplayName: clampString(host.displayName, MAX_LIMITS.DISPLAY_NAME_MAX),
      hostAvatar: clampString(host.avatarUrl, MAX_LIMITS.URL_MAX),
      title: cleanTitle,
      status: 'live',
      viewersCount: 0,
      commentsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `lives/${liveRef.id}`);
  }

  // Notify followers in real time so they receive an immediate Live notification
  try {
    const followersQuery = query(
      collection(db, 'follows'),
      where('targetUserId', '==', host.uid),
      limit(100)
    );
    const followersSnap = await getDocs(followersQuery);
    const followerIds = followersSnap.docs
      .map((d) => (d.data() as { followerId?: string }).followerId)
      .filter((fid): fid is string => Boolean(fid) && fid !== host.uid);

    if (followerIds.length > 0) {
      const batch = writeBatch(db);
      for (const followerId of followerIds) {
        const actRef = doc(collection(db, 'users', followerId, 'activity'));
        batch.set(actRef, {
          recipientId: followerId,
          actorId: host.uid,
          actorUsername: clampString(host.username, MAX_LIMITS.USERNAME_MAX),
          actorAvatar: clampString(host.avatarUrl, MAX_LIMITS.URL_MAX),
          type: 'live',
          postId: liveRef.id,
          snippet: clampString(cleanTitle || 'Comenzó un Live ahora', 120),
          read: false,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    console.warn('No se pudieron enviar algunas notificaciones de Live:', err);
  }

  return liveRef.id;
}

export async function endLiveStream(liveId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'lives', liveId), {
      status: 'ended',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `lives/${liveId}`);
  }
}

export async function addLiveComment(
  liveId: string,
  actor: UserProfile,
  text: string
): Promise<void> {
  const cleanText = clampString(text, MAX_LIMITS.COMMENT_MAX);
  if (!cleanText) return;

  const liveRef = doc(db, 'lives', liveId);
  const commentRef = doc(collection(db, 'lives', liveId, 'comments'));

  try {
    const batch = writeBatch(db);
    batch.set(commentRef, {
      authorId: actor.uid,
      authorUsername: clampString(actor.username, MAX_LIMITS.USERNAME_MAX),
      authorAvatar: clampString(actor.avatarUrl, MAX_LIMITS.URL_MAX),
      text: cleanText,
      createdAt: serverTimestamp(),
    });
    batch.update(liveRef, {
      commentsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `lives/${liveId}/comments/${commentRef.id}`);
  }
}

export async function joinLiveAsViewer(liveId: string, viewer: UserProfile): Promise<void> {
  const peerRef = doc(db, 'lives', liveId, 'peers', viewer.uid);
  const liveRef = doc(db, 'lives', liveId);

  try {
    const existingPeer = await getDoc(peerRef);
    const batch = writeBatch(db);
    if (!existingPeer.exists()) {
      batch.set(peerRef, {
        viewerId: viewer.uid,
        viewerUsername: clampString(viewer.username, MAX_LIMITS.USERNAME_MAX),
        state: 'joining',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(liveRef, {
        viewersCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.delete(peerRef);
      batch.set(peerRef, {
        viewerId: viewer.uid,
        viewerUsername: clampString(viewer.username, MAX_LIMITS.USERNAME_MAX),
        state: 'joining',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `lives/${liveId}/peers/${viewer.uid}`);
  }
}

export async function leaveLiveAsViewer(liveId: string, viewerUid: string): Promise<void> {
  const peerRef = doc(db, 'lives', liveId, 'peers', viewerUid);
  const liveRef = doc(db, 'lives', liveId);

  try {
    const [peerSnap, liveSnap] = await Promise.all([getDoc(peerRef), getDoc(liveRef)]);
    if (!peerSnap.exists()) return;
    const batch = writeBatch(db);
    batch.delete(peerRef);
    if (liveSnap.exists() && ((liveSnap.data().viewersCount as number) || 0) > 0) {
      batch.update(liveRef, {
        viewersCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch {
    // Ignore errors during cleanup when stream already ended
  }
}

export async function updateLivePeerAsHost(
  liveId: string,
  viewerUid: string,
  payload: {
    offerSdp?: string;
    hostCandidates?: string[];
    state?: 'offered' | 'connected';
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'lives', liveId, 'peers', viewerUid), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Peer may have left before update completed
  }
}

export async function updateLivePeerAsViewer(
  liveId: string,
  viewerUid: string,
  payload: {
    answerSdp?: string;
    viewerCandidates?: string[];
    state?: 'connected';
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'lives', liveId, 'peers', viewerUid), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore if live ended
  }
}
