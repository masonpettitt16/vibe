"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { deleteUser, onAuthStateChanged, signOut, type User } from "firebase/auth";
import Script from "next/script";
import {
  collection,
  deleteDoc,
  doc,
  setDoc,
  updateDoc,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import {
    createComment,
  createNotification,
  createCommunity,
  createPost,
  getOrCreateConversation,
  getUserPostIds,
  sendMessage,
  subscribeToMessages,
  subscribeToNotifications,
  toggleCommunityMembership,
  toggleFollow,
  toggleLike,
  toggleSave,
  uploadPostMedia,
  uploadMessageMedia,
  uploadChatBackground,
  uploadStoryMedia,
  saveProfileState,
  uploadProfileImage
} from "../lib/social";
import AppShell from "./components/AppShell";
import AuthScreen from "./components/AuthScreen";
import OnboardingScreen from "./components/OnboardingScreen";
import CommunityPage from "./components/CommunityPage";

// Replace this with the email address you use for Vibe admin requests.
const VIBE_ADMIN_EMAIL = "mason.pettitt1212@gmail.com";

type Screen =
  | "home"
  | "explore"
  | "communities"
  | "messages"
  | "notifications"
  | "profile"
  | "userProfile"
  | "followers"
  | "following"
  | "settings"
  | "vibeplus"
  | "create";

type SchoolRecord = {
  id?: string;
  name?: string;
  badge?: string | null;
  verification?: Record<string, unknown>;
  administrators?: string[];
  moderators?: string[];
  privacy?: Record<string, unknown>;
};

type UserProfile = {
  uid: string;
  email?: string | null;
  username?: string;
  displayName?: string;
  bio?: string;
  school?: string | SchoolRecord | null;
  avatarUrl?: string | null;
  backgroundUrl?: string | null;
  verified?: boolean;
  vibePlusActive?: boolean;
  vibePlusSince?: { seconds?: number } | null;
  privateAccount?: boolean;
  onboardingComplete?: boolean;
  interests?: string[];
  role?: "user" | "admin";
  adminExpiresAt?: { seconds?: number } | null;
  chatBackgrounds?: Record<string, ChatBackground>;
};

type PostWithMeta = {
  id: string;
  authorId: string;
  authorName?: string;
  authorUsername?: string;
  caption: string;
  imageUrl?: string | null;
  videoUrl?: string | null;
  createdAt?: { seconds?: number } | null;
  visibility?: string;
  likeCount?: number;
  commentCount?: number;
};

type CommunityDoc = {
  id: string;
  name?: string;
  description?: string;
  ownerId?: string;
  memberCount?: number;
  privacy?: "public" | "private";
};

type NotificationDoc = {
  id: string;
  type?: string;
  actorId?: string;
  userId?: string;
  targetId?: string | null;
  read?: boolean;
  createdAt?: { seconds?: number } | null;
};

type ChatBackground = {
  type: "color" | "gradient" | "image";
  value: string;
};

type StoryDoc = {
  id: string;
  authorId: string;
  mediaUrl?: string | null;
  mediaType?: "image" | "video";
  caption?: string;
  createdAt?: { seconds?: number } | null;
  expiresAt?: { seconds?: number } | null;
};

type CommentDoc = {
  id: string; postId: string; authorId: string; authorUsername?: string; text: string; parentCommentId?: string | null; createdAt?: { seconds?: number } | null;
};

type ConversationDoc = {
  id: string;
  participantIds: string[];
  lastMessage?: string;
  updatedAt?: { seconds?: number } | null;
  unreadCounts?: Record<string, number>;
};

const navItems = [
  { key: "home", label: "Home", icon: "⌂" },
  { key: "explore", label: "Explore", icon: "◌" },
  { key: "communities", label: "Communities", icon: "◫" },
  { key: "messages", label: "Messages", icon: "✉" },
  { key: "notifications", label: "Notifications", icon: "◔" },
  { key: "profile", label: "Profile", icon: "◍" },
  { key: "settings", label: "Settings", icon: "⚙" },
  { key: "vibeplus", label: "Vibe+", icon: "✦" },
] as const;

function dayLabel(value?: { seconds?: number } | null) {
  if (!value?.seconds) return "just now";

  const date = new Date(value.seconds * 1000);
  const diffMinutes = Math.max(1, Math.round((Date.now() - date.getTime()) / 60000));

  if (diffMinutes < 60) return `${diffMinutes}m`;

  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h`;

  const diffDays = Math.round(diffHours / 24);
  return `${diffDays}d`;
}

function avatarStyle(url: string | null | undefined, fallback: string) {
  return url ? { backgroundImage: `url(${url})` } : { background: fallback };
}

function getAdminExpiryMs(value?: { seconds?: number } | null) {
  return value?.seconds ? value.seconds * 1000 : null;
}

function extractMentionUserIds(text: string, profiles: Record<string, UserProfile>, currentUserId?: string) {
  const usernames = new Set(
    (text.match(/@[a-zA-Z0-9_]+/g) ?? []).map((mention) => mention.slice(1).toLowerCase()),
  );
  return Object.values(profiles)
    .filter((candidate) => candidate.uid !== currentUserId && candidate.username)
    .filter((candidate) => usernames.has(candidate.username!.replace(/^@/, "").toLowerCase()))
    .map((candidate) => candidate.uid);
}

function playNotificationSound() {
  if (typeof window === "undefined") return;
  try {
    const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, context.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(1320, context.currentTime + 0.08);
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, context.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.16);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.17);
    oscillator.addEventListener("ended", () => void context.close());
  } catch {
    // Browser autoplay/audio restrictions can block the sound; notifications still work.
  }
}

function VerifiedBadge() {
  return (
    <span
      title="Vibe Verified"
      aria-label="Vibe Verified"
      className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#4f8cff] text-[10px] font-black text-white shadow-sm"
    >
      ✓
    </span>
  );
}

function VibePlusBadge() {
  return (
    <span
      title="Vibe+ member"
      aria-label="Vibe+ member"
      className="inline-flex h-5 items-center gap-1 rounded-full bg-gradient-to-r from-[#7c5cff] to-[#b46cff] px-2 text-[10px] font-black tracking-wide text-white shadow-sm"
    >
      VIBE+
    </span>
  );
}

function renderMentionText(text: string, ownMessage = false) {
  const parts = text.split(/(@[a-zA-Z0-9_.-]+)/g);
  return parts.map((part, index) =>
    /^@[a-zA-Z0-9_.-]+$/.test(part) ? (
      <span key={`${part}-${index}`} className={ownMessage ? "font-semibold text-[#c8e3ff]" : "font-semibold text-[#60a5fa]"}>
        {part}
      </span>
    ) : (
      <span key={`${part}-${index}`}>{part}</span>
    ),
  );
}

function getPayPalConfig() {
  return {
    clientId: process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID ?? "",
    planId: process.env.NEXT_PUBLIC_PAYPAL_VIBE_PLUS_PLAN_ID ?? "",
  };
}

function PayPalVibePlusButton({ onReady }: { onReady?: () => void }) {
  const buttonRef = useRef<HTMLDivElement | null>(null);
  const renderedRef = useRef(false);
  const { clientId, planId } = getPayPalConfig();

  useEffect(() => {
    if (!clientId || !planId || !buttonRef.current || renderedRef.current) return;
    const paypal = (window as typeof window & { paypal?: { Buttons?: (options: Record<string, unknown>) => { render: (element: HTMLElement) => Promise<void> } } }).paypal;
    if (!paypal?.Buttons) return;

    renderedRef.current = true;
    void paypal.Buttons({
      style: { layout: "vertical", shape: "pill", label: "subscribe", height: 42 },
      createSubscription: (_data: unknown, actions: { subscription?: { create?: (options: { plan_id: string }) => Promise<string> } }) => {
        if (!actions.subscription?.create) throw new Error("PayPal subscriptions are unavailable.");
        return actions.subscription.create({ plan_id: planId });
      },
      onApprove: () => {
        onReady?.();
      },
      onError: (error: unknown) => {
        console.error("PayPal Vibe+ error", error);
      },
    }).render(buttonRef.current).catch((error: unknown) => {
      renderedRef.current = false;
      console.error("PayPal button render failed", error);
    });
  }, [clientId, planId, onReady]);

  if (!clientId || !planId) {
    return (
      <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-xs leading-5 text-[#aeb8c8]">
        PayPal is ready to connect. Add <code className="text-[#c9beff]">NEXT_PUBLIC_PAYPAL_CLIENT_ID</code> and <code className="text-[#c9beff]">NEXT_PUBLIC_PAYPAL_VIBE_PLUS_PLAN_ID</code> to your environment, then restart Next.js.
      </div>
    );
  }

  return <div ref={buttonRef} className="min-h-[44px]" />;
}

function getSchoolName(school: UserProfile["school"]) {
  if (typeof school === "string") return school;
  if (school && typeof school === "object" && typeof school.name === "string") return school.name;
  return "";
}

export default function VibeApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [screen, setScreen] = useState<Screen>("home");
  const notificationIdsRef = useRef<Set<string> | null>(null);
  const [notificationSoundEnabled, setNotificationSoundEnabled] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profiles, setProfiles] = useState<Record<string, UserProfile>>({});
  const [posts, setPosts] = useState<PostWithMeta[]>([]);
  const [communities, setCommunities] = useState<CommunityDoc[]>([]);
  const [joinedCommunityIds, setJoinedCommunityIds] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<NotificationDoc[]>([]);
  const [unreadMessageCounts, setUnreadMessageCounts] = useState<Record<string, number>>({});
  const [storiesFeed, setStoriesFeed] = useState<StoryDoc[]>([]);
  const [selectedStoryId, setSelectedStoryId] = useState<string | null>(null);
  const [storyReplyDraft, setStoryReplyDraft] = useState("");
  const [storyLikes, setStoryLikes] = useState<Record<string, string[]>>({});
  const [storyComments, setStoryComments] = useState<Record<string, Array<{
    id: string;
    storyId: string;
    authorId: string;
    text: string;
    createdAt?: { seconds?: number } | null;
  }>>>({});
  const [storyCaption, setStoryCaption] = useState("");
  const [storyFile, setStoryFile] = useState<File | null>(null);
  const [storyPreviewUrl, setStoryPreviewUrl] = useState<string | null>(null);
  const [storyComposerOpen, setStoryComposerOpen] = useState(false);
  const [storyUploading, setStoryUploading] = useState(false);
  const [conversations, setConversations] = useState<ConversationDoc[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const [nicknames, setNicknames] = useState<Record<string, string>>({});
  const [messages, setMessages] = useState<Array<{ id: string; text: string; senderId: string; type?: "text" | "image" | "video"; mediaUrl?: string | null; mediaType?: "image" | "video" | null; createdAt?: { seconds?: number } | null; replyTo?: { messageId: string; text: string; senderId: string } | null; reactions?: Record<string, string>; readBy?: string[] }>>([]);
  const [messageDraft, setMessageDraft] = useState("");
  const [messageFile, setMessageFile] = useState<File | null>(null);
  const [messagePreviewUrl, setMessagePreviewUrl] = useState<string | null>(null);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const [chatBackgrounds, setChatBackgrounds] = useState<Record<string, ChatBackground>>({});
  const [chatBackgroundOpen, setChatBackgroundOpen] = useState(false);
  const [chatBackgroundUploading, setChatBackgroundUploading] = useState(false);
  const [replyingTo, setReplyingTo] = useState<{ id: string; text: string; senderId: string } | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [createDraft, setCreateDraft] = useState("");
  const [createFile, setCreateFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loadingCreate, setLoadingCreate] = useState(false);
  const [search, setSearch] = useState("");
  const [userPostIds, setUserPostIds] = useState<string[]>([]);
  const [savedPostIds, setSavedPostIds] = useState<string[]>([]);
  const [vibedPostIds, setVibedPostIds] = useState<string[]>([]);
  const [vibeCounts, setVibeCounts] = useState<Record<string, number>>({});
  const [commentsByPost, setCommentsByPost] = useState<Record<string, CommentDoc[]>>({});
  const [commentReplyTarget, setCommentReplyTarget] = useState<{ postId: string; commentId: string; authorUsername: string } | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [mentionTarget, setMentionTarget] = useState<{ kind: "message" | "story" | "create" | "comment"; id?: string; start: number; query: string } | null>(null);
  const [commentOpen, setCommentOpen] = useState<Record<string, boolean>>({});
  const [followStatus, setFollowStatus] = useState<Record<string, boolean>>({});
  const [followLoading, setFollowLoading] = useState<Record<string, boolean>>({});
  const [followError, setFollowError] = useState<string | null>(null);
  const [blockedUserIds, setBlockedUserIds] = useState<string[]>([]);
  const [hiddenPostIds, setHiddenPostIds] = useState<string[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [viewedFollowerIds, setViewedFollowerIds] = useState<string[]>([]);
  const [viewedFollowingIds, setViewedFollowingIds] = useState<string[]>([]);
  const [followerIds, setFollowerIds] = useState<string[]>([]);
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [messageError, setMessageError] = useState<string | null>(null);
  const [communityError, setCommunityError] = useState<string | null>(null);
  const [selectedCommunityId, setSelectedCommunityId] = useState<string | null>(null);
const [communityChatOpen, setCommunityChatOpen] = useState(false);
const [editDisplayName, setEditDisplayName] = useState("");
const [editUsername, setEditUsername] = useState("");
const [editBio, setEditBio] = useState("");
const [editSchool, setEditSchool] = useState("");
const [editInterests, setEditInterests] = useState("");
  const [editAvatarFile, setEditAvatarFile] = useState<File | null>(null);
  const [editAvatarPreview, setEditAvatarPreview] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState("");
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null);
  const [vibePlusOpen, setVibePlusOpen] = useState(false);
  const [vibePlusEmailAdmin, setVibePlusEmailAdmin] = useState<"yes" | "no">("yes");
  const [vibePlusRequestSent, setVibePlusRequestSent] = useState(false);

  function updateMentionMenu(value: string, cursor: number | null, kind: "message" | "story" | "create" | "comment", id?: string) {
    if (cursor == null) {
      setMentionTarget(null);
      return;
    }

    // Look only at the current @-token immediately before the cursor.
    // This makes the picker open as soon as the user types @, even in the
    // middle of a sentence, and keeps filtering while they continue typing.
    const beforeCursor = value.slice(0, cursor);
    const match = /(?:^|[\s(])@([a-zA-Z0-9_.-]*)$/.exec(beforeCursor);
    if (!match) {
      setMentionTarget(null);
      return;
    }

    const matched = match[1] ?? "";
    const prefixLength = match[0].startsWith("@") ? 0 : 1;
    const start = (match.index ?? 0) + prefixLength;
    setMentionTarget({ kind, id, start, query: matched });
  }

  function closeMentionMenu() {
    setMentionTarget(null);
  }

  function getMentionCandidates() {
    const queryText = mentionTarget?.query.toLowerCase() ?? "";
    const normalizedQuery = queryText.replace(/^@/, "");
    return Object.values(profiles)
      .filter((candidate) => candidate.username)
      .filter((candidate) => {
        if (!normalizedQuery) return true;
        const username = candidate.username!.replace(/^@/, "").toLowerCase();
        const displayName = (candidate.displayName ?? "").toLowerCase();
        return username.startsWith(normalizedQuery) || displayName.startsWith(normalizedQuery);
      })
      .sort((a, b) => (a.username ?? "").localeCompare(b.username ?? ""))
      .slice(0, 20);
  }

  function insertMention(candidate: UserProfile) {
    if (!mentionTarget || !candidate.username) return;
    const username = candidate.username.replace(/^@/, "");
    const replacement = `@${username} `;
    const target = mentionTarget;
    const replaceEnd = target.start + 1 + target.query.length;

    if (target.kind === "message") {
      const next = messageDraft.slice(0, target.start) + replacement + messageDraft.slice(replaceEnd);
      setMessageDraft(next);
    } else if (target.kind === "story") {
      const next = storyReplyDraft.slice(0, target.start) + replacement + storyReplyDraft.slice(replaceEnd);
      setStoryReplyDraft(next);
    } else if (target.kind === "create") {
      const next = createDraft.slice(0, target.start) + replacement + createDraft.slice(replaceEnd);
      setCreateDraft(next);
    } else if (target.id) {
      const current = commentDrafts[target.id] ?? "";
      const next = current.slice(0, target.start) + replacement + current.slice(replaceEnd);
      setCommentDrafts((currentDrafts) => ({ ...currentDrafts, [target.id!]: next }));
    }

    setMentionTarget(null);
  }

  function renderMentionMenu(kind: "message" | "story" | "create" | "comment", id?: string) {
    if (!mentionTarget || mentionTarget.kind !== kind || mentionTarget.id !== id) return null;
    const candidates = getMentionCandidates();
    return (
      <div className="absolute left-0 bottom-[calc(100%+10px)] z-[9999] w-[min(360px,calc(100vw-32px))] overflow-hidden rounded-2xl border border-white/10 bg-[#11161e] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#8993a6]">Mention someone</span>
          <span className="text-[11px] text-[#697386]">@{mentionTarget.query || "user"}</span>
        </div>
        <div className="max-h-64 overflow-y-auto p-1.5">
          {candidates.length ? candidates.map((candidate) => (
            <button
              key={candidate.uid}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => insertMention(candidate)}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-white/10"
            >
              {candidate.avatarUrl ? (
                <img src={candidate.avatarUrl} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#262d3a] text-xs font-bold text-white">
                  {(candidate.displayName || candidate.username || "U").slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-white">{candidate.displayName || candidate.username || "User"}{candidate.vibePlusActive && <VibePlusBadge />}</div>
                <div className="truncate text-xs text-[#8993a6]">@{(candidate.username || "user").replace(/^@/, "")}</div>
              </div>
              {candidate.verified && <span className="text-xs text-[#9f8cff]">✓</span>}
            </button>
          )) : (
            <div className="px-3 py-5 text-center text-sm text-[#8993a6]">No users match @{mentionTarget.query}</div>
          )}
        </div>
      </div>
    );
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);

      if (!nextUser) {
        setProfile(null);
        setNotifications([]);
        setConversations([]);
        setSelectedConversationId(null);
        setMessages([]);
        setUnreadMessageCounts({});
        setUserPostIds([]);
        setSavedPostIds([]);
        setVibedPostIds([]);
        setVibeCounts({});
        setCommentsByPost({});
      }

      setAuthLoading(false);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;

    const unsubscribe = onSnapshot(doc(db, "users", user.uid), (snapshot) => {
      if (snapshot.exists()) {
        setProfile({ uid: snapshot.id, ...(snapshot.data() as Record<string, unknown>) } as UserProfile);
      } else {
        setProfile(null);
      }
    });

    return () => unsubscribe();
  }, [user]);
useEffect(() => {
    setChatBackgrounds(profile?.chatBackgrounds ?? {});
  }, [profile?.chatBackgrounds]);

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, "users"), (snapshot) => {
      const nextMap: Record<string, UserProfile> = {};

      snapshot.docs.forEach((userDoc) => {
        const data = userDoc.data() as Record<string, unknown>;
        nextMap[userDoc.id] = {
          uid: typeof data.uid === "string" ? data.uid : userDoc.id,
          ...data,
        } as UserProfile;
      });

      setProfiles(nextMap);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      query(collection(db, "posts"), orderBy("createdAt", "desc")),
      (snapshot) => {
        const nextPosts = snapshot.docs.map((postDoc) => ({
          id: postDoc.id,
          ...(postDoc.data() as Record<string, unknown>),
        })) as PostWithMeta[];
        setPosts(nextPosts);
      },
    );

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) {
      setBlockedUserIds([]);
      setHiddenPostIds([]);
      return;
    }

    const unsubscribeBlocks = onSnapshot(
      query(collection(db, "blocks"), where("userId", "==", user.uid)),
      (snapshot) => {
        setBlockedUserIds(
          snapshot.docs
            .map((item) => (item.data() as { blockedUserId?: string }).blockedUserId)
            .filter((id): id is string => typeof id === "string"),
        );
      },
      (error) => console.error("Block listener failed:", error),
    );

    const unsubscribeHidden = onSnapshot(
      query(collection(db, "hiddenPosts"), where("userId", "==", user.uid)),
      (snapshot) => {
        setHiddenPostIds(
          snapshot.docs
            .map((item) => (item.data() as { postId?: string }).postId)
            .filter((id): id is string => typeof id === "string"),
        );
      },
      (error) => console.error("Hidden post listener failed:", error),
    );

    return () => {
      unsubscribeBlocks();
      unsubscribeHidden();
    };
  }, [user]);

  useEffect(() => {
    if (!user) {
      setJoinedCommunityIds([]);
      return;
    }

    const unsubscribe = onSnapshot(
      query(
        collection(db, "communityMembers"),
        where("userId", "==", user.uid),
      ),
      (snapshot) => {
        setJoinedCommunityIds(
          snapshot.docs
            .map((item) => (item.data() as { communityId?: string }).communityId)
            .filter((id): id is string => typeof id === "string"),
        );
      },
      (error) => {
        console.error("Community membership listener failed:", error);
      },
    );

    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, "communities"), (snapshot) => {
      setCommunities(
        snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as Record<string, unknown>) })) as CommunityDoc[],
      );
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsubscribe = onSnapshot(collection(db, "comments"), (snapshot) => {
      const grouped: Record<string, CommentDoc[]> = {};
      snapshot.docs.forEach((item) => {
        const comment = { id: item.id, ...(item.data() as Record<string, unknown>) } as CommentDoc;
        if (!grouped[comment.postId]) grouped[comment.postId] = [];
        grouped[comment.postId].push(comment);
      });
      Object.values(grouped).forEach((items) => items.sort((a, b) => (a.createdAt?.seconds ?? 0) - (b.createdAt?.seconds ?? 0)));
      setCommentsByPost(grouped);
    });
    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const unsubscribe = onSnapshot(collection(db, "vibes"), (snapshot) => {
      const counts: Record<string, number> = {};
      const mine: string[] = [];
      snapshot.docs.forEach((item) => {
        const data = item.data() as { postId?: string; userId?: string };
        if (!data.postId) return;
        counts[data.postId] = (counts[data.postId] ?? 0) + 1;
        if (data.userId === user.uid) mine.push(data.postId);
      });
      setVibeCounts(counts);
      setVibedPostIds(mine);
    });
    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    if (!user) return;

    const unsubscribe = onSnapshot(
      query(
        collection(db, "follows"),
        where("followerId", "==", user.uid),
      ),
      (snapshot) => {
        const ids = snapshot.docs
          .map((followDoc) => (followDoc.data() as { followingId?: string }).followingId)
          .filter((id): id is string => typeof id === "string");

        const nextStatus: Record<string, boolean> = {};
        ids.forEach((id) => {
          nextStatus[id] = true;
        });

        setFollowingIds(ids);
        setFollowStatus(nextStatus);
      },
    );

    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    if (!user) return;

    const unsubscribe = onSnapshot(
      query(collection(db, "follows"), where("followingId", "==", user.uid)),
      (snapshot) => {
        const ids = snapshot.docs
          .map((followDoc) => (followDoc.data() as { followerId?: string }).followerId)
          .filter((id): id is string => typeof id === "string");

        setFollowerIds(ids);
      },
    );

    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    if (!user || !selectedProfileId) {
      setViewedFollowerIds([]);
      setViewedFollowingIds([]);
      return;
    }

    const unsubscribeFollowers = onSnapshot(
      query(
        collection(db, "follows"),
        where("followingId", "==", selectedProfileId),
      ),
      (snapshot) => {
        setViewedFollowerIds(
          snapshot.docs
            .map((followDoc) => (followDoc.data() as { followerId?: string }).followerId)
            .filter((id): id is string => typeof id === "string"),
        );
      },
    );

    const unsubscribeFollowing = onSnapshot(
      query(
        collection(db, "follows"),
        where("followerId", "==", selectedProfileId),
      ),
      (snapshot) => {
        setViewedFollowingIds(
          snapshot.docs
            .map((followDoc) => (followDoc.data() as { followingId?: string }).followingId)
            .filter((id): id is string => typeof id === "string"),
        );
      },
    );

    return () => {
      unsubscribeFollowers();
      unsubscribeFollowing();
    };
  }, [user, selectedProfileId]);

  useEffect(() => {
    if (!user) {
      notificationIdsRef.current = null;
      return;
    }

    const unsubscribe = subscribeToNotifications(user.uid, (items) => {
      const previousIds = notificationIdsRef.current;
      const nextIds = new Set(items.map((item) => item.id));
      if (previousIds) {
        const hasNewUnread = items.some((item) => !previousIds.has(item.id) && !item.read);
        if (hasNewUnread && notificationSoundEnabled) playNotificationSound();
      }
      notificationIdsRef.current = nextIds;
      setNotifications(items);
    });
    return () => unsubscribe();
  }, [user, notificationSoundEnabled]);

  useEffect(() => {
    if (!user) {
      setStoriesFeed([]);
      return;
    }

    const unsubscribe = onSnapshot(
      query(collection(db, "stories"), orderBy("createdAt", "desc")),
      (snapshot) => {
        const now = Date.now();
        const active = snapshot.docs
          .map((item) => ({ id: item.id, ...(item.data() as Record<string, unknown>) }))
          .filter((story) => {
            const expiresAt = (story as StoryDoc).expiresAt?.seconds;
            return !expiresAt || expiresAt * 1000 > now;
          }) as StoryDoc[];
        setStoriesFeed(active);
      },
      (error) => console.error("Stories listener failed:", error),
    );

    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    if (!user) {
      setStoryLikes({});
      setStoryComments({});
      return;
    }

    const unsubscribeLikes = onSnapshot(
      collection(db, "storyLikes"),
      (snapshot) => {
        const grouped: Record<string, string[]> = {};
        snapshot.docs.forEach((item) => {
          const data = item.data() as { storyId?: string; userId?: string };
          if (!data.storyId || !data.userId) return;
          if (!grouped[data.storyId]) grouped[data.storyId] = [];
          grouped[data.storyId].push(data.userId);
        });
        setStoryLikes(grouped);
      },
      (error) => console.error("Story likes listener failed:", error),
    );

    const unsubscribeComments = onSnapshot(
      collection(db, "storyComments"),
      (snapshot) => {
        const grouped: Record<string, Array<{
          id: string;
          storyId: string;
          authorId: string;
          text: string;
          createdAt?: { seconds?: number } | null;
        }>> = {};

        snapshot.docs.forEach((item) => {
          const data = item.data() as {
            storyId?: string;
            authorId?: string;
            text?: string;
            createdAt?: { seconds?: number } | null;
          };
          if (!data.storyId || !data.authorId || !data.text) return;
          if (!grouped[data.storyId]) grouped[data.storyId] = [];
          grouped[data.storyId].push({
            id: item.id,
            storyId: data.storyId,
            authorId: data.authorId,
            text: data.text,
            createdAt: data.createdAt,
          });
        });

        Object.values(grouped).forEach((items) => {
          items.sort((a, b) => (a.createdAt?.seconds ?? 0) - (b.createdAt?.seconds ?? 0));
        });
        setStoryComments(grouped);
      },
      (error) => console.error("Story comments listener failed:", error),
    );

    return () => {
      unsubscribeLikes();
      unsubscribeComments();
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;

    const unsubscribe = onSnapshot(
      query(collection(db, "conversations"), where("participantIds", "array-contains", user.uid)),
      (snapshot) => {
        const nextConversations = snapshot.docs.map((docSnapshot) => ({
          id: docSnapshot.id,
          ...(docSnapshot.data() as Record<string, unknown>),
        })) as ConversationDoc[];

        setConversations(nextConversations);

        if (!selectedConversationId && nextConversations.length) {
          const latestConversation = [...nextConversations].sort(
            (a, b) => (b.updatedAt?.seconds ?? 0) - (a.updatedAt?.seconds ?? 0),
          )[0];
          setSelectedConversationId(latestConversation.id);
        }
      },
    );

    return () => unsubscribe();
  }, [user, selectedConversationId]);

  useEffect(() => {
    if (!selectedConversationId) {
      setMessages([]);
      setTypingUsers([]);
      return;
    }

    const unsubscribe = subscribeToMessages(selectedConversationId, (items) => setMessages(items));

    const unsubscribeTyping = onSnapshot(
      collection(db, "conversations", selectedConversationId, "typing"),
      (snapshot) => {
        setTypingUsers(
          snapshot.docs
            .map((item) => (item.data() as { userId?: string }).userId)
            .filter((id): id is string => typeof id === "string" && id !== user?.uid),
        );
      },
      (error) => console.error("Typing listener failed:", error),
    );

    return () => {
      unsubscribe();
      unsubscribeTyping();
    };
  }, [selectedConversationId, user?.uid]);

  useEffect(() => {
    if (!selectedConversationId) return;
    requestAnimationFrame(() => {
      if (messageListRef.current) messageListRef.current.scrollTop = messageListRef.current.scrollHeight;
    });
  }, [selectedConversationId, messages.length]);

  useEffect(() => {
    if (!selectedConversationId || !user || messages.length === 0) return;
    void markMessagesRead();
  }, [selectedConversationId, messages, user]);

  useEffect(() => {
    if (!user) return;
    const nextCounts: Record<string, number> = {};
    conversations.forEach((conversation) => {
      const count = conversation.unreadCounts?.[user.uid] ?? 0;
      if (count > 0) nextCounts[conversation.id] = count;
    });
    setUnreadMessageCounts(nextCounts);
  }, [conversations, user]);

  useEffect(() => {
    if (!user) return;

    void getUserPostIds("likes", user.uid).then((ids) => setUserPostIds(ids));
    void getUserPostIds("saves", user.uid).then((ids) => setSavedPostIds(ids));
  }, [user]);

  const activeProfile = profile ?? null;
  const onboardingComplete = Boolean(activeProfile?.onboardingComplete);

  useEffect(() => {
    if (!user) { setNicknames({}); return; }
    try {
      const raw = window.localStorage.getItem(`vibe:nicknames:${user.uid}`);
      setNicknames(raw ? JSON.parse(raw) : {});
    } catch { setNicknames({}); }
  }, [user]);

  function getNickname(userId: string, fallback: string) {
    return nicknames[userId]?.trim() || fallback;
  }

  function setUserNickname(userId: string, fallback: string) {
    if (!user) return;
    const current = nicknames[userId] ?? "";
    const next = window.prompt(`Nickname for ${fallback}`, current);
    if (next === null) return;
    const cleaned = next.trim().slice(0, 40);
    const updated = { ...nicknames };
    if (cleaned) updated[userId] = cleaned; else delete updated[userId];
    setNicknames(updated);
    window.localStorage.setItem(`vibe:nicknames:${user.uid}`, JSON.stringify(updated));
  }


  useEffect(() => {
    setMentionTarget(null);
  }, [screen, selectedConversationId, selectedStoryId]);

  const visiblePosts = useMemo(() => {
    const queryValue = search.trim().toLowerCase();
    const safePosts = posts.filter(
      (post) =>
        !blockedUserIds.includes(post.authorId) &&
        !hiddenPostIds.includes(post.id),
    );

    if (!queryValue) return safePosts;

    return safePosts.filter((post) => {
      const author = profiles[post.authorId] ?? {};
      const haystack = [
        author.displayName,
        author.username,
        getSchoolName(author.school),
        post.caption,
        post.authorName,
        post.authorUsername,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(queryValue);
    });
  }, [posts, profiles, search, blockedUserIds, hiddenPostIds]);

  const sortedConversations = useMemo(
    () =>
      [...conversations].sort(
        (a, b) => (b.updatedAt?.seconds ?? 0) - (a.updatedAt?.seconds ?? 0),
      ),
    [conversations],
  );

  const selectedConversation = conversations.find((item) => item.id === selectedConversationId) ?? null;

  const stories = useMemo(
    () =>
      Object.values(profiles)
        .filter((item) => item.uid && (item.displayName || item.username))
        .slice(0, 10)
        .map((item, index) => ({
          id: item.uid ?? item.username ?? `story-${index}`,
          uid: item.uid,
          username: item.username,
          displayName: item.displayName,
          avatarUrl: item.avatarUrl,
        })),
    [profiles],
  );

  const trendingTags = useMemo(() => {
    const counts = new Map<string, number>();

    posts.forEach((post) => {
      const matches = (post.caption ?? "").match(/#[a-zA-Z0-9_]+/g) ?? [];
      matches.forEach((tag) => {
        const cleaned = tag.replace("#", "").toLowerCase();
        if (!cleaned) return;
        counts.set(cleaned, (counts.get(cleaned) ?? 0) + 1);
      });
    });

    return [...counts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [posts]);

  async function handleCreateStory() {
    if (!user || (!storyCaption.trim() && !storyFile)) return;

    setStoryUploading(true);
    try {
      let mediaUrl: string | undefined;
      let mediaType: "image" | "video" | undefined;

      if (storyFile) {
        const upload = await uploadStoryMedia(user.uid, storyFile);
        mediaUrl = upload.url;
        mediaType = upload.mediaType;
      }

      const storyRef = doc(collection(db, "stories"));
      await setDoc(storyRef, {
        authorId: user.uid,
        caption: storyCaption.trim(),
        mediaUrl: mediaUrl ?? null,
        mediaType: mediaType ?? null,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      setStoryCaption("");
      setStoryFile(null);
      setStoryPreviewUrl(null);
      setStoryComposerOpen(false);
    } catch (error) {
      console.error("Story creation failed:", error);
      window.alert("Could not post your story right now.");
    } finally {
      setStoryUploading(false);
    }
  }

  async function handleOpenStory(story: StoryDoc) {
    if (!user) return;
    setSelectedStoryId(story.id);
    try {
      await setDoc(
        doc(db, "storyViews", `${story.id}__${user.uid}`),
        { storyId: story.id, viewerId: user.uid, viewedAt: new Date() },
        { merge: true },
      );
    } catch (error) {
      console.error("Story view failed:", error);
    }
  }

  async function handleStoryReply(story: StoryDoc) {
    if (!user || !storyReplyDraft.trim() || story.authorId === user.uid) return;
    const text = storyReplyDraft.trim();
    try {
      await setDoc(doc(collection(db, "storyReplies")), {
        storyId: story.id,
        authorId: user.uid,
        text,
        createdAt: new Date(),
      });
      await createNotification(story.authorId, "storyReply", user.uid, story.id);
      setStoryReplyDraft("");
    } catch (error) {
      console.error("Story reply failed:", error);
      window.alert("Could not send that reply right now.");
    }
  }

  async function handleStoryLike(story: StoryDoc) {
    if (!user) return;

    const likeRef = doc(db, "storyLikes", `${story.id}__${user.uid}`);
    const liked = (storyLikes[story.id] ?? []).includes(user.uid);

    try {
      if (liked) {
        await deleteDoc(likeRef);
      } else {
        await setDoc(likeRef, {
          storyId: story.id,
          userId: user.uid,
          createdAt: new Date(),
        });

        if (story.authorId !== user.uid) {
          await createNotification(story.authorId, "storyLike", user.uid, story.id);
        }
      }
    } catch (error) {
      console.error("Story like failed:", error);
    }
  }

  async function handleStoryComment(story: StoryDoc) {
    if (!user || !storyReplyDraft.trim()) return;

    const text = storyReplyDraft.trim();
    setStoryReplyDraft("");

    try {
      await setDoc(doc(collection(db, "storyComments")), {
        storyId: story.id,
        authorId: user.uid,
        text,
        createdAt: new Date(),
      });

      if (story.authorId !== user.uid) {
        try {
          await createNotification(story.authorId, "storyComment", user.uid, story.id);
        } catch (error) {
          console.error("Story comment notification failed:", error);
        }
      }

      const mentionedUserIds = extractMentionUserIds(text, profiles, user.uid);
      await Promise.all(
        mentionedUserIds.map((mentionedUserId) =>
          createNotification(mentionedUserId, "mention", user.uid, story.id),
        ),
      );
    } catch (error) {
      console.error("Story comment failed:", error);
      setStoryReplyDraft(text);
      window.alert("Could not add that comment right now.");
    }
  }

  async function handleDeleteStory(story: StoryDoc) {
    if (!user || story.authorId !== user.uid) return;
    if (!window.confirm("Delete this story?")) return;
    try {
      await deleteDoc(doc(db, "stories", story.id));
      setSelectedStoryId(null);
    } catch (error) {
      console.error("Story delete failed:", error);
    }
  }

  const activeStories = useMemo(() => {
    const byAuthor = new Map<string, StoryDoc>();
    storiesFeed.forEach((story) => {
      if (!byAuthor.has(story.authorId)) byAuthor.set(story.authorId, story);
    });
    return [...byAuthor.values()];
  }, [storiesFeed]);

  const selectedStory = storiesFeed.find((story) => story.id === selectedStoryId) ?? null;

  async function handleCreatePost() {
    if (!user || !activeProfile || (!createDraft.trim() && !createFile)) return;

    setLoadingCreate(true);

    try {
      let imageUrl: string | undefined;
      let videoUrl: string | undefined;
      let mediaType: "image" | "video" | undefined;

      if (createFile) {
        const upload = await uploadPostMedia(user.uid, createFile);
        imageUrl = upload.mediaType === "image" ? upload.url : undefined;
        videoUrl = upload.mediaType === "video" ? upload.url : undefined;
        mediaType = upload.mediaType;
      }

      const caption = createDraft.trim();
      await createPost({
        authorId: user.uid,
        caption,
        imageUrl,
        videoUrl,
        mediaType,
      });

      const mentionedUserIds = extractMentionUserIds(caption, profiles, user.uid);
      if (mentionedUserIds.length > 0) {
        // Posts do not have a known document id until createPost resolves in the current helper,
        // so mention notifications use a lightweight target-less notification for now.
        await Promise.all(
          mentionedUserIds.map((mentionedUserId) => createNotification(mentionedUserId, "mention", user.uid)),
        );
      }

      setCreateDraft("");
      setCreateFile(null);
      setPreviewUrl(null);
      setScreen("home");
    } finally {
      setLoadingCreate(false);
    }
  }

  async function handleDeletePost(post: PostWithMeta) {
    if (!user || post.authorId !== user.uid) return;
    if (!window.confirm("Delete this post?")) return;

    try {
      await deleteDoc(doc(db, "posts", post.id));
    } catch (error) {
      console.error("Delete post failed:", error);
      window.alert("Could not delete this post right now.");
    }
  }

  async function handleLike(postId: string, liked: boolean) {
    if (!user) return;

    await toggleLike(user.uid, postId, liked);
    const next = liked ? userPostIds.filter((id) => id !== postId) : [...new Set([...userPostIds, postId])];
    setUserPostIds(next);

    if (!liked) {
      const post = posts.find((item) => item.id === postId);
      if (post?.authorId && post.authorId !== user.uid) {
        try {
          await createNotification(post.authorId, "like", user.uid, postId);
        } catch (error) {
          console.error("Like notification failed:", error);
        }
      }
    }
  }

  async function handleSave(postId: string, saved: boolean) {
    if (!user) return;

    await toggleSave(user.uid, postId, saved);
    const next = saved ? savedPostIds.filter((id) => id !== postId) : [...new Set([...savedPostIds, postId])];
    setSavedPostIds(next);
  }

  async function handleFollow(targetUserId: string) {
    if (!user || targetUserId === user.uid) return;

    const isFollowing = Boolean(followStatus[targetUserId]);
    setFollowLoading((current) => ({ ...current, [targetUserId]: true }));
    setFollowError(null);

    try {
      await toggleFollow(user.uid, targetUserId, isFollowing);
      setFollowStatus((current) => ({
        ...current,
        [targetUserId]: !isFollowing,
      }));

      if (!isFollowing) {
        try {
          await createNotification(targetUserId, "follow", user.uid);
        } catch (error) {
          console.error("Follow notification failed:", error);
        }
      }
    } catch (error) {
      console.error("Follow failed:", error);
      setFollowError(
        error instanceof Error
          ? error.message
          : "Unable to update your follow state right now.",
      );
    } finally {
      setFollowLoading((current) => ({ ...current, [targetUserId]: false }));
    }
  }

  async function handleComment(postId: string) {
    if (!user || !activeProfile) return;
    const value = (commentDrafts[postId] ?? "").trim();
    if (!value) return;
    const parentCommentId =
      commentReplyTarget?.postId === postId ? commentReplyTarget.commentId : null;

    setCommentDrafts((current) => ({ ...current, [postId]: "" }));
    setCommentReplyTarget(null);

    try {
      await createComment({
        postId,
        authorId: user.uid,
        authorUsername: activeProfile.username ?? user.email?.split("@")[0] ?? "user",
        text: value,
        parentCommentId,
      });

      const post = posts.find((item) => item.id === postId);
      const parentComment = parentCommentId
        ? (commentsByPost[postId] ?? []).find((comment) => comment.id === parentCommentId)
        : null;
      const notifyUserId = parentComment?.authorId ?? post?.authorId;

      if (notifyUserId && notifyUserId !== user.uid) {
        try {
          await createNotification(
            notifyUserId,
            parentComment ? "reply" : "comment",
            user.uid,
            postId,
          );
        } catch (error) {
          console.error("Comment notification failed:", error);
        }
      }

      const mentionedUserIds = extractMentionUserIds(value, profiles, user.uid);
      await Promise.all(
        mentionedUserIds.map((mentionedUserId) =>
          createNotification(mentionedUserId, "mention", user.uid, postId),
        ),
      );
    } catch (error) {
      console.error("Comment failed:", error);
      setCommentDrafts((current) => ({ ...current, [postId]: value }));
    }
  }

  async function handleDeleteComment(comment: CommentDoc) {
    if (!user || comment.authorId !== user.uid) return;
    if (!window.confirm("Delete this comment?")) return;

    try {
      await deleteDoc(doc(db, "comments", comment.id));
    } catch (error) {
      console.error("Delete comment failed:", error);
    }
  }

  async function handleReport(
    targetType: "user" | "post" | "comment",
    targetId: string,
  ) {
    if (!user) return;

    const reason = window.prompt("Why are you reporting this? (optional)", "");
    if (reason === null) return;

    try {
      await setDoc(doc(collection(db, "reports")), {
        userId: user.uid,
        targetType,
        targetId,
        reason: reason.trim(),
        status: "open",
        createdAt: new Date(),
      });
      window.alert("Thanks — your report has been submitted.");
    } catch (error) {
      console.error("Report failed:", error);
      window.alert("Could not submit the report right now.");
    }
  }

  async function handleBlock(targetUserId: string) {
    if (!user || targetUserId === user.uid) return;

    const blocked = blockedUserIds.includes(targetUserId);
    try {
      const blockId = `${user.uid}__${targetUserId}`;
      if (blocked) {
        await deleteDoc(doc(db, "blocks", blockId));
      } else {
        await setDoc(doc(db, "blocks", blockId), {
          userId: user.uid,
          blockedUserId: targetUserId,
          createdAt: new Date(),
        });
      }

      if (!blocked && selectedProfileId === targetUserId) {
        setScreen("home");
      }
    } catch (error) {
      console.error("Block update failed:", error);
      window.alert("Could not update your block list right now.");
    }
  }

  async function handleHidePost(postId: string) {
    if (!user) return;

    const hidden = hiddenPostIds.includes(postId);
    try {
      const hiddenId = `${user.uid}__${postId}`;
      if (hidden) {
        await deleteDoc(doc(db, "hiddenPosts", hiddenId));
      } else {
        await setDoc(doc(db, "hiddenPosts", hiddenId), {
          userId: user.uid,
          postId,
          createdAt: new Date(),
        });
      }
    } catch (error) {
      console.error("Hide post failed:", error);
      window.alert("Could not hide that post right now.");
    }
  }

  async function handleNotificationClick(notification: NotificationDoc) {
    if (!user) return;

    if (!notification.read) {
      try {
        await updateDoc(doc(db, "notifications", notification.id), { read: true });
        setNotifications((current) =>
          current.map((item) =>
            item.id === notification.id ? { ...item, read: true } : item,
          ),
        );
      } catch (error) {
        console.error("Could not mark notification as read:", error);
      }
    }

    const type = notification.type ?? "";
    const targetId = notification.targetId ?? null;

    if (type === "follow" && notification.actorId) {
      setSelectedProfileId(notification.actorId);
      setScreen("userProfile");
      return;
    }

    if ((type === "message" || type === "mentionMessage") && targetId) {
      setSelectedConversationId(targetId);
      setScreen("messages");
      return;
    }

    if ((type === "storyLike" || type === "storyComment" || type === "storyReply") && targetId) {
      setSelectedStoryId(targetId);
      setScreen("home");
      return;
    }

    if ((type === "like" || type === "comment" || type === "reply" || type === "mention") && targetId) {
      setScreen("home");
      setCommentOpen((current) => ({
        ...current,
        [targetId]: type !== "like",
      }));
    }
  }

  async function handleMarkAllNotificationsRead() {
    if (!user) return;

    const unread = notifications.filter((notification) => !notification.read);

    try {
      await Promise.all(
        unread.map((notification) =>
          updateDoc(doc(db, "notifications", notification.id), { read: true }),
        ),
      );
      setNotifications((current) =>
        current.map((notification) => ({ ...notification, read: true })),
      );
    } catch (error) {
      console.error("Could not mark notifications as read:", error);
    }
  }

  async function handleClearNotifications() {
    if (!user || notifications.length === 0) return;
    if (!window.confirm("Clear all notifications?")) return;

    try {
      await Promise.all(
        notifications.map((notification) =>
          deleteDoc(doc(db, "notifications", notification.id)),
        ),
      );
      setNotifications([]);
    } catch (error) {
      console.error("Could not clear notifications:", error);
      window.alert("Could not clear notifications right now.");
    }
  }

  async function handleVibeIt(postId: string) {
    if (!user) return;
    const vibeRef = doc(db, "vibes", `${user.uid}__${postId}`);
    try {
      if (vibedPostIds.includes(postId)) await deleteDoc(vibeRef);
      else await setDoc(vibeRef, { userId: user.uid, postId, createdAt: new Date() });
    } catch (error) { console.error("Vibe-it failed:", error); }
  }

  async function handleStartConversation(targetUserId: string) {
  if (!user || targetUserId === user.uid) return;

  try {
    const conversationId = await getOrCreateConversation(
      user.uid,
      targetUserId,
    );

    setSelectedConversationId(conversationId);
    setScreen("messages");
  } catch (error) {
    console.error("Could not start conversation:", error);
    setMessageError(
      error instanceof Error
        ? error.message
        : "Could not start this conversation.",
    );
  }
}
  const selectedChatBackground =
    selectedConversationId ? chatBackgrounds[selectedConversationId] : undefined;

  function chatBackgroundStyle(background?: ChatBackground): React.CSSProperties {
    if (!background) return {};
    if (background.type === "image") {
      return {
        backgroundImage: `linear-gradient(rgba(10,12,18,.34), rgba(10,12,18,.34)), url("${background.value}")`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      };
    }
    return { background: background.value };
  }

  async function setChatBackground(background: ChatBackground | null) {
    if (!user || !selectedConversationId) return;
    if (!profile?.vibePlusActive) {
      setChatBackgroundOpen(false);
      setScreen("vibeplus");
      return;
    }

    const next = { ...chatBackgrounds };
    if (background) next[selectedConversationId] = background;
    else delete next[selectedConversationId];

    setChatBackgrounds(next);
    setChatBackgroundOpen(false);

    try {
      await updateDoc(doc(db, "users", user.uid), {
        chatBackgrounds: next,
        updatedAt: new Date(),
      });
    } catch (error) {
      console.error("Could not save chat background:", error);
      setChatBackgrounds(chatBackgrounds);
      setMessageError("Could not save the chat background.");
    }
  }

  async function handleChatBackgroundUpload(file: File | null) {
    if (!file || !user || !selectedConversationId) return;
    if (!profile?.vibePlusActive) {
      setChatBackgroundOpen(false);
      setScreen("vibeplus");
      return;
    }
    if (!file.type.startsWith("image/")) {
      setMessageError("Chat backgrounds must be an image.");
      return;
    }

    setChatBackgroundUploading(true);
    setMessageError(null);
    try {
      const url = await uploadChatBackground(user.uid, selectedConversationId, file);
      await setChatBackground({ type: "image", value: url });
    } catch (error) {
      console.error("Chat background upload failed:", error);
      setMessageError(error instanceof Error ? error.message : "Could not upload that background.");
    } finally {
      setChatBackgroundUploading(false);
    }
  }

  async function handleSendMessage() {
    if (
      !selectedConversationId ||
      !user ||
      (!messageDraft.trim() && !messageFile) ||
      sendingMessage
    ) return;

    const text = messageDraft.trim();
    const file = messageFile;
    const previewToClear = messagePreviewUrl;
    setMessageError(null);
    setMessageDraft("");
    setMessageFile(null);
    setMessagePreviewUrl(null);
    setSendingMessage(true);

    try {
      if (editingMessageId) {
        await updateDoc(
          doc(db, "conversations", selectedConversationId, "messages", editingMessageId),
          { text, editedAt: new Date() },
        );
        setEditingMessageId(null);
      } else {
        let mediaUrl: string | undefined;
        let mediaType: "image" | "video" | undefined;

        if (file) {
          const upload = await uploadMessageMedia(user.uid, selectedConversationId, file);
          mediaUrl = upload.url;
          mediaType = upload.mediaType;
        }

        await sendMessage(
          selectedConversationId,
          user.uid,
          text,
          mediaUrl,
          mediaType,
          replyingTo
            ? { messageId: replyingTo.id, text: replyingTo.text, senderId: replyingTo.senderId }
            : undefined,
        );
        setReplyingTo(null);

        const mentionedUserIds = extractMentionUserIds(text, profiles, user.uid);
        await Promise.all(
          mentionedUserIds.map((mentionedUserId) =>
            createNotification(mentionedUserId, "mentionMessage", user.uid, selectedConversationId),
          ),
        );
      }
      await setTyping(false);
    } catch (error) {
      console.error("Message failed:", error);
      setMessageDraft(text);
      setMessageFile(file);
      setMessagePreviewUrl(previewToClear);
      setMessageError(
        error instanceof Error
          ? error.message
          : "Could not send the message.",
      );
    } finally {
      setSendingMessage(false);
    }
  }

  async function handleReactToMessage(messageId: string, emoji: string) {
    if (!selectedConversationId || !user) return;
    const message = messages.find((item) => item.id === messageId);
    if (!message) return;

    const nextReactions = { ...(message.reactions ?? {}) };
    if (nextReactions[user.uid] === emoji) {
      delete nextReactions[user.uid];
    } else {
      nextReactions[user.uid] = emoji;
    }

    try {
      await updateDoc(
        doc(db, "conversations", selectedConversationId, "messages", messageId),
        { reactions: nextReactions },
      );
    } catch (error) {
      console.error("Message reaction failed:", error);
      setMessageError("Could not update that reaction.");
    }
  }

  function startEditingMessage(message: { id: string; text: string; senderId: string }) {
    if (message.senderId !== user?.uid) return;
    setReplyingTo(null);
    setEditingMessageId(message.id);
    setMessageDraft(message.text);
  }

  async function handleDeleteMessage(messageId: string) {
    if (!selectedConversationId || !user) return;

    const shouldDelete = window.confirm("Delete this message?");
    if (!shouldDelete) return;

    setMessageError(null);

    try {
      await deleteDoc(
        doc(
          db,
          "conversations",
          selectedConversationId,
          "messages",
          messageId,
        ),
      );
    } catch (error) {
      console.error("Delete message failed:", error);
      setMessageError(
        error instanceof Error
          ? error.message
          : "Could not delete that message.",
      );
    }
  }

  async function handleJoinCommunity(communityId: string, joined: boolean) {
    if (!user) return;
    await toggleCommunityMembership(communityId, user.uid, joined);
  }

  async function handleCreateCommunity() {
    if (!user) {
      setCommunityError("You must be signed in to create a community.");
      return;
    }

    const name = window.prompt("Community name");
    const description = window.prompt("Community description");

    if (!name?.trim() || !description?.trim()) {
      setCommunityError("Community name and description are required.");
      return;
    }

    const privacyAnswer = window.prompt(
      "Community privacy: type public or private",
      "public",
    );
    const privacy =
      privacyAnswer?.trim().toLowerCase() === "private"
        ? "private"
        : "public";

    try {
      setCommunityError(null);
      await createCommunity({
        name: name.trim(),
        description: description.trim(),
        ownerId: user.uid,
        privacy,
      });
      setScreen("communities");
    } catch (error) {
      console.error("Community creation failed", error);
      setCommunityError("Could not create the community right now. Please try again.");
    }
  }

  async function handleSaveProfile() {
    if (!user) return;

    setSavingProfile(true);
    setProfileSaveError(null);

    try {
      let avatarUrl = activeProfile?.avatarUrl ?? null;

      if (editAvatarFile) {
        avatarUrl = await uploadProfileImage(user.uid, editAvatarFile, "avatar");
      }

      await saveProfileState(user.uid, {
        displayName: editDisplayName.trim(),
        username: editUsername.trim().replace(/^@/, ""),
        bio: editBio.trim(),
        school: editSchool.trim(),
        interests: editInterests.split(",").map((item) => item.trim()).filter(Boolean),
        avatarUrl,
      });

      setEditAvatarFile(null);
      setEditAvatarPreview(null);
      setScreen("profile");
    } catch (error) {
      console.error("Profile update failed", error);
      setProfileSaveError("Could not save your profile right now. Please try again.");
    } finally {
      setSavingProfile(false);
    }
  }

  const adminExpiryMs = getAdminExpiryMs(activeProfile?.adminExpiresAt);
  const adminActive = activeProfile?.role === "admin" && (!adminExpiryMs || adminExpiryMs > Date.now());

  const myPosts = posts.filter((post) => post.authorId === user?.uid);

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-neutral-100 text-sm text-neutral-500">
        Loading Vibe...
      </main>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  if (user && (!profile || !onboardingComplete)) {
    return (
      <OnboardingScreen
        user={user}
        initialUsername={profile?.username ?? user.email?.split("@")[0] ?? ""}
        initialDisplayName={profile?.displayName ?? user.displayName ?? ""}
       onComplete={() => {
  setProfile((current) => ({
    ...(current ?? {}),
    uid: user.uid,
    email: user.email,
    onboardingComplete: true,
  }));
  setScreen("home");
}}
      />
    );
  }


  const renderHome = () => (
    <div className="mx-auto max-w-2xl space-y-5 pb-24">
      <div className="rounded-[28px] border border-white/10 bg-[#101319] p-4 shadow-[0_16px_40px_rgba(0,0,0,0.2)]">
        <div className="mb-3 flex items-center justify-between">
          <div className="text-sm font-semibold text-white">Stories</div>
          <button type="button" onClick={() => setStoryComposerOpen((current) => !current)} className="rounded-full bg-[#7c5cff] px-3 py-1.5 text-xs font-semibold text-white">
            + Add story
          </button>
        </div>
        <div className="flex gap-3 overflow-x-auto pb-1">
          {activeStories.length === 0 ? (
            <div className="py-2 text-sm text-[#8f98aa]">No active stories yet.</div>
          ) : activeStories.map((story) => {
            const storyAuthor = profiles[story.authorId] ?? { displayName: "Student", username: "student", avatarUrl: null };
            return (
              <button key={story.id} type="button" onClick={() => void handleOpenStory(story)} className="w-[72px] shrink-0 text-center">
                <div className="mx-auto h-14 w-14 rounded-full bg-cover bg-center p-0.5 ring-2 ring-[#7c5cff]" style={avatarStyle(storyAuthor.avatarUrl ?? null, "linear-gradient(135deg,#d1d5db,#7c5cff)")}>
                  <div className="h-full w-full rounded-full border-2 border-[#101319] bg-cover bg-center" style={avatarStyle(storyAuthor.avatarUrl ?? null, "linear-gradient(135deg,#d1d5db,#7c5cff)")} />
                </div>
                <div className="mt-1 truncate text-[11px] text-[#dfe5f2]">{storyAuthor.username || storyAuthor.displayName || "student"}</div>
              </button>
            );
          })}
        </div>
        {storyComposerOpen && (
          <div className="mt-4 rounded-2xl border border-white/10 bg-[#171b23] p-3">
            <div className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#8f98aa]">Create story</div>
            <label className="flex cursor-pointer items-center justify-center rounded-2xl border border-dashed border-white/10 bg-[#0f141b] px-4 py-4 text-sm font-semibold text-[#dfe5f2]">
              {storyFile ? storyFile.name : "Add a photo or video (optional)"}
              <input type="file" accept="image/*,video/*" className="hidden" onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                setStoryFile(file);
                setStoryPreviewUrl(file ? URL.createObjectURL(file) : null);
              }} />
            </label>
            {storyPreviewUrl && (
              <div className="mt-3 overflow-hidden rounded-2xl border border-white/10">
                {storyFile?.type.startsWith("video/") ? (
                  <video src={storyPreviewUrl} controls className="max-h-72 w-full bg-black object-contain" />
                ) : (
                  <img src={storyPreviewUrl} alt="Story preview" className="max-h-72 w-full object-contain" />
                )}
              </div>
            )}
            <textarea value={storyCaption} onChange={(event) => setStoryCaption(event.target.value)} placeholder="Add text too, or leave it blank for a photo/video story..." maxLength={280} className="mt-3 min-h-[110px] w-full resize-none rounded-2xl border border-white/10 bg-[#0f141b] px-4 py-3 text-sm text-white placeholder:text-[#8d95a8] outline-none" />
            <div className="mt-1 text-right text-[11px] text-[#697386]">{storyCaption.length}/280</div>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => { setStoryComposerOpen(false); setStoryCaption(""); setStoryFile(null); setStoryPreviewUrl(null); }} className="flex-1 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-sm font-semibold text-white">Cancel</button>
              <button type="button" onClick={() => void handleCreateStory()} disabled={(!storyCaption.trim() && !storyFile) || storyUploading} className="flex-1 rounded-full bg-[#7c5cff] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{storyUploading ? "Posting..." : "Post story"}</button>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-[28px] border border-white/10 bg-[#101319] p-4 shadow-[0_16px_40px_rgba(0,0,0,0.2)]">
        <button
          onClick={() => setScreen("create")}
          className="w-full rounded-full border border-white/10 bg-[#171b23] px-4 py-3 text-left text-sm text-[#dfe3ec] transition hover:border-[#7c5cff]/45 hover:bg-[#1a1d27]"
        >
          What&apos;s on your mind?
        </button>
      </div>

      {selectedStory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-lg overflow-hidden rounded-[28px] border border-white/10 bg-[#101319] shadow-2xl">
            <button type="button" onClick={() => { setSelectedStoryId(null); setStoryReplyDraft(""); }} className="absolute right-3 top-3 z-10 rounded-full bg-black/50 px-3 py-1.5 text-sm text-white">✕</button>
            <div className="relative flex min-h-[420px] items-center justify-center bg-[#171b23] p-4 text-center">
              {selectedStory.mediaUrl && selectedStory.mediaType === "video" ? (
                <video src={selectedStory.mediaUrl} controls playsInline className="max-h-[70vh] w-full rounded-2xl bg-black object-contain" />
              ) : selectedStory.mediaUrl && selectedStory.mediaType === "image" ? (
                <img src={selectedStory.mediaUrl} alt="Story" className="max-h-[70vh] w-full rounded-2xl object-contain" />
              ) : (
                <div className="max-w-md px-4 text-2xl font-semibold leading-relaxed text-white">{selectedStory.caption || ""}</div>
              )}
              {selectedStory.mediaUrl && selectedStory.caption && (
                <div className="absolute bottom-5 left-5 right-5 rounded-2xl bg-black/65 px-4 py-3 text-left text-base font-medium leading-6 text-white backdrop-blur-sm">{selectedStory.caption}</div>
              )}
            </div>
            <div className="flex items-center gap-3 p-4">
              <div className="h-9 w-9 rounded-full bg-cover bg-center" style={avatarStyle(profiles[selectedStory.authorId]?.avatarUrl ?? null, "linear-gradient(135deg,#d1d5db,#7c5cff)")} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-white">{profiles[selectedStory.authorId]?.displayName || profiles[selectedStory.authorId]?.username || "Student"}{profiles[selectedStory.authorId]?.verified && <VerifiedBadge />}{profiles[selectedStory.authorId]?.vibePlusActive && <VibePlusBadge />}</div>
                <div className="text-[11px] text-[#8f98aa]">@{profiles[selectedStory.authorId]?.username || "student"} · {dayLabel(selectedStory.createdAt)}</div>
              </div>
              {selectedStory.authorId === user.uid && <button type="button" onClick={() => void handleDeleteStory(selectedStory)} className="rounded-full bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300">Delete</button>}
            </div>
            <div className="border-t border-white/10 p-3">
              <div className="mb-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleStoryLike(selectedStory)}
                  className="rounded-full bg-white/5 px-4 py-2 text-sm font-semibold text-white"
                >
                  {(storyLikes[selectedStory.id] ?? []).includes(user.uid) ? "❤️" : "♡"}{" "}
                  {(storyLikes[selectedStory.id] ?? []).length}
                </button>
              </div>

              <div className="mb-3 max-h-32 space-y-2 overflow-y-auto">
                {(storyComments[selectedStory.id] ?? []).map((comment) => (
                  <div key={comment.id} className="rounded-2xl bg-[#171b23] px-3 py-2 text-sm text-[#edf3ff]">
                    <span className="font-semibold">
                      @{profiles[comment.authorId]?.username || "student"}
                    </span>{" "}
                    {renderMentionText(comment.text)}
                  </div>
                ))}
              </div>

              <div className="relative flex gap-2">
                {renderMentionMenu("story")}
                <input
                  value={storyReplyDraft}
                  onChange={(event) => {
                    setStoryReplyDraft(event.target.value);
                    updateMentionMenu(event.target.value, event.currentTarget.selectionStart, "story");
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      closeMentionMenu();
                      void handleStoryComment(selectedStory);
                    }
                  }}
                  onFocus={(event) => updateMentionMenu(event.currentTarget.value, event.currentTarget.selectionStart, "story")}
                  onClick={(event) => updateMentionMenu(event.currentTarget.value, event.currentTarget.selectionStart, "story")}
                  onKeyUp={(event) => updateMentionMenu(event.currentTarget.value, event.currentTarget.selectionStart, "story")}
                  placeholder="Comment on this story... Use @ to mention someone"
                  maxLength={280}
                  className="min-w-0 flex-1 rounded-full border border-white/10 bg-[#171b23] px-4 py-2.5 text-sm text-white placeholder:text-[#8d95a8] outline-none"
                />
                <button
                  type="button"
                  onClick={() => { closeMentionMenu(); void handleStoryComment(selectedStory); }}
                  className="rounded-full bg-[#7c5cff] px-4 py-2.5 text-sm font-semibold text-white"
                >
                  Send
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {visiblePosts.length === 0 ? (
        <div className="rounded-[28px] border border-white/10 bg-[#101319] p-10 text-center shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
          <div className="text-xl font-bold text-white">No posts yet</div>
          <div className="mt-2 text-sm text-[#a2aab7]">Create the first post on Vibe.</div>
        </div>
      ) : (
        visiblePosts.map((post) => {
          const author = profiles[post.authorId] ?? {
            username: post.authorUsername ?? "user",
            displayName: post.authorName ?? "Vibe user",
            avatarUrl: null,
          };
          const liked = userPostIds.includes(post.id);
          const saved = savedPostIds.includes(post.id);
          const postComments = commentsByPost[post.id] ?? [];
          const comments = postComments.length || post.commentCount || 0;
          const likes = post.likeCount ?? 0;
          const vibeCount = vibeCounts[post.id] ?? 0;
          const vibed = vibedPostIds.includes(post.id);
          const isFollowing = Boolean(followStatus[post.authorId]);
          const isOwnPost = post.authorId === user.uid;

          return (
            <article key={post.id} className="overflow-hidden rounded-[28px] border border-white/10 bg-[#101319] shadow-[0_18px_44px_rgba(0,0,0,0.2)]">
              <div className="flex items-center justify-between p-4">
                <div className="flex items-center gap-3">
                  <div
                    className="h-10 w-10 rounded-full bg-cover bg-center ring-2 ring-white/10"
                    style={avatarStyle(author.avatarUrl ?? null, "linear-gradient(135deg,#d1d5db,#7c5cff)")}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProfileId(post.authorId);
                      setScreen("userProfile");
                    }}
                    className="text-left"
                  >
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-white">{author.displayName || "Vibe user"}{author.verified && <VerifiedBadge />}{author.vibePlusActive && <VibePlusBadge />}</div>
                    <div className="text-[11px] text-[#9aa4b4]">@{author.username || post.authorUsername || "user"}</div>
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-[11px] text-[#7e8797]">{dayLabel(post.createdAt)}</div>
                  {isOwnPost && (
                    <button
                      type="button"
                      onClick={() => void handleDeletePost(post)}
                      className="rounded-full bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/20"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>

              {post.imageUrl && (
                <img src={post.imageUrl} alt="Post" className="max-h-[500px] w-full object-cover" />
              )}

              {post.videoUrl && (
                <video src={post.videoUrl} controls className="max-h-[500px] w-full bg-black" />
              )}

              <div className="p-4">
                <p className="whitespace-pre-wrap text-[15px] leading-7 text-[#e6ebf5]">{post.caption}</p>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button onClick={() => handleLike(post.id, liked)} className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${liked ? "bg-[#7c5cff] text-white" : "bg-white/5 text-[#edf3ff] hover:bg-white/8"}`}>
                    ♡ {likes}
                  </button>
                  <button onClick={() => setCommentOpen((current) => ({ ...current, [post.id]: !current[post.id] }))} className="rounded-full bg-white/5 px-3 py-1.5 text-sm font-medium text-[#edf3ff] transition hover:bg-white/8">
                    💬 {comments}
                  </button>
                  <button onClick={() => handleSave(post.id, saved)} className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${saved ? "bg-[#1d2230] text-white" : "bg-white/5 text-[#edf3ff] hover:bg-white/8"}`}>
                    {saved ? "Saved" : "Save"}
                  </button>
                  <button onClick={() => void handleVibeIt(post.id)} className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${vibed ? "bg-[#7c5cff] text-white" : "bg-white/5 text-[#edf3ff] hover:bg-white/8"}`}>
                    {vibed ? "Vibed" : "Vibe-it"} · {vibeCount}
                  </button>
                  {!isOwnPost && (
                    <button
                      onClick={() => handleFollow(post.authorId)}
                      disabled={Boolean(followLoading[post.authorId])}
                      className={`ml-auto rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                        isFollowing ? "border-[#7c5cff]/40 bg-[#7c5cff]/12 text-white" : "border-white/10 bg-white/5 text-[#edf3ff] hover:bg-white/8"
                      } disabled:opacity-60`}
                    >
                      {followLoading[post.authorId] ? "Saving..." : isFollowing ? "Following" : "Follow"}
                    </button>
                  )}
                  {!isOwnPost && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleHidePost(post.id)}
                        className="rounded-full bg-white/5 px-3 py-1.5 text-sm font-medium text-[#9aa4b4] transition hover:bg-white/10 hover:text-white"
                      >
                        Hide
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleReport("post", post.id)}
                        className="rounded-full bg-white/5 px-3 py-1.5 text-sm font-medium text-[#9aa4b4] transition hover:bg-red-500/10 hover:text-red-300"
                      >
                        Report
                      </button>
                    </>
                  )}
                </div>

                {commentOpen[post.id] && (
                  <div className="mt-4 rounded-2xl border border-white/10 bg-[#171b23] p-3">
                    {postComments.length > 0 && <div className="mb-3 space-y-3">{postComments.filter((c) => !c.parentCommentId).map((comment) => (
                      <div key={comment.id}>
                        <div className="rounded-2xl bg-[#0f141b] px-3 py-2">
                          <div className="text-xs font-semibold text-[#c9d1e2]">@{comment.authorUsername || "user"}</div>
                          <div className="mt-1 text-sm text-[#edf3ff]">{renderMentionText(comment.text)}</div>
                          <button type="button" onClick={() => setCommentReplyTarget({ postId: post.id, commentId: comment.id, authorUsername: comment.authorUsername || "user" })} className="mt-2 text-[11px] font-semibold text-[#9aa4b4] hover:text-white">Reply</button>
                          {comment.authorId === user.uid && (
                            <button type="button" onClick={() => void handleDeleteComment(comment)} className="ml-3 mt-2 text-[11px] font-semibold text-[#8993a6] hover:text-red-300">Delete</button>
                          )}
                          {comment.authorId !== user.uid && (
                            <button type="button" onClick={() => void handleReport("comment", comment.id)} className="ml-3 mt-2 text-[11px] font-semibold text-[#8993a6] hover:text-red-300">Report</button>
                          )}
                        </div>
                        {postComments.filter((reply) => reply.parentCommentId === comment.id).map((reply) => (
                          <div key={reply.id} className="ml-6 mt-2 rounded-2xl bg-[#0b1016] px-3 py-2">
                            <div className="text-xs font-semibold text-[#c9d1e2]">@{reply.authorUsername || "user"}</div>
                            <div className="mt-1 text-sm text-[#edf3ff]">{renderMentionText(reply.text)}</div>
                            {reply.authorId === user.uid && (
                              <button type="button" onClick={() => void handleDeleteComment(reply)} className="mt-2 text-[11px] font-semibold text-[#8993a6] hover:text-red-300">Delete</button>
                            )}
                            {reply.authorId !== user.uid && (
                              <button type="button" onClick={() => void handleReport("comment", reply.id)} className="ml-3 mt-2 text-[11px] font-semibold text-[#8993a6] hover:text-red-300">Report</button>
                            )}
                          </div>
                        ))}
                      </div>
                    ))}</div>}
                    {commentReplyTarget?.postId === post.id && <div className="mb-2 flex items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-xs text-[#aeb8c8]"><span>↩ Replying to @{commentReplyTarget.authorUsername}</span><button type="button" onClick={() => setCommentReplyTarget(null)} className="text-[#8993a6] hover:text-white">Cancel</button></div>}
                    <div className="relative flex gap-2">
                      {renderMentionMenu("comment", post.id)}
                      <input
                        value={commentDrafts[post.id] ?? ""}
                        onChange={(event) => {
                          setCommentDrafts((current) => ({ ...current, [post.id]: event.target.value }));
                          updateMentionMenu(event.target.value, event.currentTarget.selectionStart, "comment", post.id);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && !event.shiftKey) {
                            event.preventDefault();
                            closeMentionMenu();
                            void handleComment(post.id);
                          }
                        }}
                        onFocus={(event) => updateMentionMenu(event.currentTarget.value, event.currentTarget.selectionStart, "comment", post.id)}
                        onClick={(event) => updateMentionMenu(event.currentTarget.value, event.currentTarget.selectionStart, "comment", post.id)}
                        onKeyUp={(event) => updateMentionMenu(event.currentTarget.value, event.currentTarget.selectionStart, "comment", post.id)}
                        placeholder={commentReplyTarget?.postId === post.id ? "Write a reply... Use @ to mention someone" : "Write a comment... Use @ to mention someone"}
                        className="flex-1 rounded-full border border-white/10 bg-[#0f141b] px-3 py-2 text-sm text-white placeholder:text-[#8d95a8] outline-none"
                      />
                      <button onClick={() => { closeMentionMenu(); void handleComment(post.id); }} className="rounded-full bg-[#7c5cff] px-3 py-2 text-sm font-semibold text-white">{commentReplyTarget?.postId === post.id ? "Reply" : "Send"}</button>
                    </div>
                  </div>
                )}
              </div>
            </article>
          );
        })
      )}
    </div>
  );

  const renderExplore = () => (
    <div className="mx-auto max-w-5xl space-y-5 pb-20">
      <div className="rounded-[28px] border border-white/10 bg-[#101319] p-4 shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search people, schools, communities..."
          className="w-full rounded-full border border-white/10 bg-[#171b23] px-4 py-3 text-sm text-white placeholder:text-[#8e95a6] outline-none"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Object.values(profiles)
          .filter((item) => item.uid !== user.uid)
          .filter((item) => {
            if (!search.trim()) return true;
            const target = [item.displayName, item.username, getSchoolName(item.school)].filter(Boolean).join(" ").toLowerCase();
            return target.includes(search.toLowerCase());
          })
          .slice(0, 12)
          .map((person) => {
            const isFollowing = Boolean(followStatus[person.uid]);

            return (
              <div key={person.uid} className="rounded-[28px] border border-white/10 bg-[#101319] p-4 shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProfileId(person.uid);
                    setScreen("userProfile");
                  }}
                  className="flex w-full items-center gap-3 text-left"
                >
                  <div className="h-12 w-12 rounded-full bg-cover bg-center ring-2 ring-white/10" style={avatarStyle(person.avatarUrl ?? null, "linear-gradient(135deg,#d1d5db,#7c5cff)")} />
                  <div>
                    <div className="font-semibold text-white">{person.displayName || person.username || "Student"}</div>
                    <div className="text-xs text-[#9aa4b4]">@{person.username || "student"}</div>
                  </div>
                </button>
                <div className="mt-3 text-sm text-[#d7deee]">{person.bio || "New on Vibe."}</div>
                <button
                  onClick={() => handleFollow(person.uid)}
                  disabled={Boolean(followLoading[person.uid])}
                  className={`mt-4 w-full rounded-full px-3 py-2 text-sm font-semibold transition ${
                    isFollowing ? "border border-[#7c5cff]/40 bg-[#7c5cff]/12 text-white" : "bg-[#7c5cff] text-white hover:brightness-110"
                  } disabled:opacity-60`}
                >
                  {followLoading[person.uid] ? "Saving..." : isFollowing ? "Following" : "Follow"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleStartConversation(person.uid)}
                  className="mt-2 w-full rounded-full border border-white/10 bg-white/5 px-3 py-2 text-sm font-semibold text-white transition hover:bg-white/10"
                >
                  Message
                </button>
              </div>
            );
          })}
      </div>
    </div>
  );

  const renderCommunities = () => {
  if (selectedCommunityId) {
    const selectedCommunity = communities.find(
      (community) => community.id === selectedCommunityId,
    );

    if (!selectedCommunity) {
      return (
        <div className="mx-auto max-w-5xl pb-20">
          <button
            onClick={() => setSelectedCommunityId(null)}
            className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white"
          >
            ← Back to Communities
          </button>

          <div className="mt-5 rounded-[28px] border border-white/10 bg-[#101319] p-10 text-center text-white">
            Community not found.
          </div>
        </div>
      );
    }

    return (
      <CommunityPage
        community={selectedCommunity}
        user={user}
        chatOpen={communityChatOpen}
        onBack={() => {
          setCommunityChatOpen(false);
          setSelectedCommunityId(null);
        }}
        onOpenChat={() => setCommunityChatOpen(true)}
        onCloseChat={() => setCommunityChatOpen(false)}
        onUpdateCommunity={(updatedCommunity) => {
          setCommunities((current) =>
            current.map((community) =>
              community.id === updatedCommunity.id
                ? updatedCommunity
                : community,
            ),
          );
        }}
      />
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5 pb-20">
      <div className="rounded-[28px] border border-white/10 bg-[#101319] p-4 shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
        <div className="mb-3 text-xl font-bold text-white">
          Communities
        </div>

        <button
          onClick={() => void handleCreateCommunity()}
          className="rounded-full bg-[#7c5cff] px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110"
        >
          Create community
        </button>

        {communityError && (
          <div className="mt-3 rounded-2xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {communityError}
          </div>
        )}
      </div>

      {communities.length === 0 ? (
        <div className="rounded-[28px] border border-white/10 bg-[#101319] p-10 text-center text-sm text-[#9aa4b4] shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
          No communities yet.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {communities.map((community) => (
            <div
              key={community.id}
              className="rounded-[28px] border border-white/10 bg-[#101319] p-4 shadow-[0_16px_40px_rgba(0,0,0,0.15)]"
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedCommunityId(community.id);
                  setCommunityChatOpen(false);
                }}
                className="w-full text-left"
              >
                <div className="text-xl font-bold text-white">
                  {community.name || "Community"}
                </div>

                <div className="mt-2 text-sm text-[#d8deee]">
                  {community.description ||
                    "No description provided."}
                </div>

                <div className="mt-3 text-xs uppercase tracking-[0.14em] text-[#7c5cff]">
                  {community.privacy || "public"}
                </div>

                <div className="mt-4 w-full rounded-full border border-white/10 bg-white/5 px-3 py-2 text-center text-sm font-semibold text-white transition hover:bg-white/10">
                  View community
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  void handleJoinCommunity(
                    community.id,
                    joinedCommunityIds.includes(community.id),
                  )
                }
                className="mt-2 w-full rounded-full bg-[#7c5cff] px-3 py-2 text-sm font-semibold text-white transition hover:brightness-110"
              >
                {joinedCommunityIds.includes(community.id)
                  ? "Leave"
                  : "Join"}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

  async function setTyping(isTyping: boolean) {
    if (!user || !selectedConversationId) return;

    const typingRef = doc(db, "conversations", selectedConversationId, "typing", user.uid);

    try {
      if (isTyping) {
        await setDoc(typingRef, { userId: user.uid, updatedAt: new Date() });
      } else {
        await deleteDoc(typingRef);
      }
    } catch (error) {
      console.error("Typing update failed:", error);
    }
  }

  async function markMessagesRead() {
    if (!user || !selectedConversationId) return;

    const unread = messages.filter(
      (message) => message.senderId !== user.uid && !message.readBy?.includes(user.uid),
    );

    try {
      await Promise.all(
        unread.map((message) =>
          updateDoc(
            doc(db, "conversations", selectedConversationId, "messages", message.id),
            { readBy: [...(message.readBy ?? []), user.uid] },
          ),
        ),
      );
    } catch (error) {
      console.error("Read receipts update failed:", error);
    }
  }

  async function handleSelectConversation(conversationId: string) {
    setSelectedConversationId(conversationId);
    if (!user) return;

    const conversation = conversations.find((item) => item.id === conversationId);
    if ((conversation?.unreadCounts?.[user.uid] ?? 0) > 0) {
      try {
        await updateDoc(doc(db, "conversations", conversationId), {
          [`unreadCounts.${user.uid}`]: 0,
        });
        setUnreadMessageCounts((current) => {
          const next = { ...current };
          delete next[conversationId];
          return next;
        });
      } catch (error) {
        console.error("Could not mark conversation as read:", error);
      }
    }
  }

  const renderMessages = () => (
    <div className="mx-auto max-w-5xl pb-20">
      <div className="grid gap-4 md:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="rounded-[28px] border border-white/10 bg-[#101319] p-3 shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
          {conversations.length === 0 ? (
            <div className="p-4 text-sm text-[#9aa4b4]">No conversations yet.</div>
          ) : (
            sortedConversations.map((conversation) => {
              const otherId = conversation.participantIds.find((id) => id !== user.uid) ?? user.uid;
              const otherProfile = profiles[otherId] ?? { username: "student", displayName: "Student" };

              return (
                <button
                  key={conversation.id}
                  onClick={() => void handleSelectConversation(conversation.id)}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left ${selectedConversationId === conversation.id ? "bg-white/5" : "hover:bg-white/4"}`}
                >
                  <div className="h-10 w-10 rounded-full bg-cover bg-center ring-2 ring-white/10" style={avatarStyle(otherProfile.avatarUrl ?? null, "linear-gradient(135deg,#d1d5db,#7c5cff)")} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-white">{getNickname(otherId, otherProfile.displayName || otherProfile.username || "Student")}</div>
                    <div className="truncate text-[11px] text-[#93a0b3]">{conversation.lastMessage || "No messages yet"}</div>
                  </div>
                  {(unreadMessageCounts[conversation.id] ?? 0) > 0 && (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#7c5cff] px-1.5 text-[10px] font-bold text-white">
                      {(unreadMessageCounts[conversation.id] ?? 0) > 9 ? "9+" : unreadMessageCounts[conversation.id]}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </aside>

        <div
          className="relative flex h-[calc(100vh-140px)] max-h-[760px] min-h-[520px] flex-col overflow-hidden rounded-[28px] border border-white/10 bg-[#101319] p-4 shadow-[0_16px_40px_rgba(0,0,0,0.15)]"
          style={chatBackgroundStyle(selectedChatBackground)}
        >
          {selectedChatBackground?.type === "image" && (
            <div className="pointer-events-none absolute inset-0 bg-[#0b0d12]/25" />
          )}
          <div className="relative z-10 flex min-h-0 flex-1 flex-col">
          {selectedConversation ? (
            <>
              <div className="mb-4 border-b border-white/10 pb-3 text-sm font-semibold text-white">
                {(() => {
                  const otherId = selectedConversation.participantIds.find((id) => id !== user.uid) ?? user.uid;
                  const other = profiles[otherId] ?? { displayName: "Student", username: "student" };
                  return getNickname(otherId, other.displayName || other.username || "Student");
                })()}
                <button
                  type="button"
                  onClick={() => {
                    const otherId = selectedConversation.participantIds.find((id) => id !== user.uid) ?? user.uid;
                    const other = profiles[otherId] ?? { displayName: "Student", username: "student" };
                    setUserNickname(otherId, other.displayName || other.username || "Student");
                  }}
                  className="mt-1 rounded-full px-2 py-1 text-[11px] font-medium text-[#8993a6] hover:bg-white/5 hover:text-white"
                >
                  {(() => {
                    const otherId = selectedConversation.participantIds.find((id) => id !== user.uid) ?? user.uid;
                    return nicknames[otherId] ? "Edit nickname" : "Set nickname";
                  })()}
                </button>

                <div className="relative mt-1">
                  <button
                    type="button"
                    onClick={() => setChatBackgroundOpen((open) => !open)}
                    className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-semibold text-[#cbd3e3] hover:bg-white/10"
                    title="Customize this chat background"
                  >
                    ✨ Background
                  </button>

                  {chatBackgroundOpen && (
                    <div className="absolute right-0 top-8 z-30 w-72 rounded-2xl border border-white/10 bg-[#11151d]/95 p-3 shadow-2xl backdrop-blur-xl">
                      {profile?.vibePlusActive ? (
                        <>
                          <div className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-[#8f99ab]">
                            Chat background
                          </div>
                          <div className="grid grid-cols-4 gap-2">
                            {[
                              ["Default", "color", "#101319"],
                              ["Violet", "gradient", "linear-gradient(135deg,#6d4cff,#a855f7)"],
                              ["Ocean", "gradient", "linear-gradient(135deg,#0f766e,#2563eb)"],
                              ["Sunset", "gradient", "linear-gradient(135deg,#f97316,#db2777)"],
                              ["Midnight", "gradient", "linear-gradient(135deg,#111827,#312e81)"],
                              ["Mint", "gradient", "linear-gradient(135deg,#064e3b,#0f766e)"],
                              ["Pink", "gradient", "linear-gradient(135deg,#831843,#7e22ce)"],
                              ["Sky", "color", "#172554"],
                            ].map(([label, type, value]) => (
                              <button
                                key={label}
                                type="button"
                                onClick={() =>
                                  void setChatBackground(
                                    label === "Default"
                                      ? null
                                      : { type: type as ChatBackground["type"], value },
                                  )
                                }
                                className="group overflow-hidden rounded-xl border border-white/10 bg-white/5 p-1 text-left hover:border-white/25"
                              >
                                <div
                                  className="h-10 rounded-lg"
                                  style={{ background: value }}
                                />
                                <div className="mt-1 truncate px-1 text-[9px] font-semibold text-[#aeb8c8]">
                                  {label}
                                </div>
                              </button>
                            ))}
                          </div>

                          <label className="mt-3 flex cursor-pointer items-center justify-center rounded-xl border border-dashed border-white/15 bg-white/5 px-3 py-2.5 text-xs font-semibold text-white hover:bg-white/10">
                            {chatBackgroundUploading ? "Uploading..." : "🖼️ Use your own image"}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={chatBackgroundUploading}
                              onChange={(event) => {
                                const file = event.target.files?.[0] ?? null;
                                void handleChatBackgroundUpload(file);
                                event.currentTarget.value = "";
                              }}
                            />
                          </label>

                          <button
                            type="button"
                            onClick={() => void setChatBackground(null)}
                            className="mt-2 w-full rounded-xl px-3 py-2 text-xs font-semibold text-[#8993a6] hover:bg-white/5 hover:text-white"
                          >
                            Reset to default
                          </button>
                        </>
                      ) : (
                        <div>
                          <div className="text-sm font-bold text-white">✨ Vibe+ feature</div>
                          <p className="mt-1 text-xs leading-5 text-[#aeb8c8]">
                            Custom chat backgrounds are available with Vibe+.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setChatBackgroundOpen(false);
                              setScreen("vibeplus");
                            }}
                            className="mt-3 w-full rounded-full bg-[#7c5cff] px-3 py-2 text-xs font-bold text-white"
                          >
                            View Vibe+
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div ref={messageListRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-2 [scrollbar-width:thin]">
                {messages.length === 0 ? (
                  <div className="py-10 text-center text-sm text-[#9aa4b4]">Start the conversation.</div>
                ) : (
                  messages.map((message) => {
                    const reactionCounts = Object.values(message.reactions ?? {}).reduce<Record<string, number>>((counts, emoji) => {
                      counts[emoji] = (counts[emoji] ?? 0) + 1;
                      return counts;
                    }, {});
                    const myReaction = message.reactions?.[user.uid];

                    return (
                      <div key={message.id} className={`flex ${message.senderId === user.uid ? "justify-end" : "justify-start"}`}>
                        <div className={`group flex max-w-[88%] items-center gap-2 ${message.senderId === user.uid ? "flex-row-reverse" : "flex-row"}`}>
                          <div className="relative">
                            {message.replyTo && (
                              <div className="mb-1 max-w-[280px] rounded-xl border border-white/10 bg-black/15 px-3 py-1.5 text-[11px] text-[#b8c1d2]">
                                ↩ Replying to: <span className="text-[#e6ebf5]">{renderMentionText(message.replyTo.text)}</span>
                              </div>
                            )}
                            <div className={`overflow-hidden rounded-2xl px-3 py-2 text-sm ${message.senderId === user.uid ? "bg-[#7c5cff] text-white" : "bg-white/5 text-[#edf3ff]"}`}>
                              {message.mediaUrl && message.mediaType === "video" && (
                                <video src={message.mediaUrl} controls playsInline className="mb-2 max-h-80 max-w-full rounded-xl bg-black" />
                              )}
                              {message.mediaUrl && message.mediaType === "image" && (
                                <img src={message.mediaUrl} alt="Message attachment" className="mb-2 max-h-80 max-w-full rounded-xl object-contain" />
                              )}
                              {message.text && <div className="whitespace-pre-wrap">{renderMentionText(message.text, message.senderId === user.uid)}</div>}
                              {message.senderId === user.uid && editingMessageId === message.id && (
                                <span className="ml-2 text-[10px] opacity-60">editing</span>
                              )}
                            </div>
                            {Object.keys(reactionCounts).length > 0 && (
                              <div className={`absolute -bottom-3 ${message.senderId === user.uid ? "right-1" : "left-1"} rounded-full border border-white/10 bg-[#171b23] px-1.5 py-0.5 text-xs shadow-lg`}>
                                {Object.entries(reactionCounts).map(([emoji, count]) => (
                                  <span key={emoji} className={myReaction === emoji ? "font-bold" : ""}>{emoji}{count > 1 ? count : ""} </span>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
                            <button type="button" onClick={() => setReplyingTo({ id: message.id, text: message.text, senderId: message.senderId })} className="rounded-full px-2 py-1 text-[11px] font-semibold text-[#8993a6] hover:bg-white/5 hover:text-white">Reply</button>
                            <button type="button" onClick={() => void handleReactToMessage(message.id, "❤️")} className={`rounded-full px-2 py-1 text-[12px] hover:bg-white/5 ${myReaction === "❤️" ? "opacity-100" : ""}`} title="React with heart">❤️</button>
                            <button type="button" onClick={() => void handleReactToMessage(message.id, "😂")} className={`rounded-full px-2 py-1 text-[12px] hover:bg-white/5 ${myReaction === "😂" ? "opacity-100" : ""}`} title="React with laugh">😂</button>
                            <button type="button" onClick={() => void handleReactToMessage(message.id, "🔥")} className={`rounded-full px-2 py-1 text-[12px] hover:bg-white/5 ${myReaction === "🔥" ? "opacity-100" : ""}`} title="React with fire">🔥</button>
                            {message.senderId === user.uid && (
                              <>
                                <button type="button" onClick={() => startEditingMessage(message)} className="rounded-full px-2 py-1 text-[11px] font-semibold text-[#8993a6] hover:bg-white/5 hover:text-white">Edit</button>
                                <button type="button" onClick={() => void handleDeleteMessage(message.id)} className="rounded-full px-2 py-1 text-[11px] font-semibold text-[#8993a6] hover:bg-red-500/10 hover:text-red-300">Delete</button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                {typingUsers.length > 0 && (
                  <div className="px-1 pt-1 text-xs text-[#8993a6]">Typing…</div>
                )}
              </div>

              {messageError && (
                <div className="mb-3 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                  {messageError}
                </div>
              )}

              {(replyingTo || editingMessageId) && (
                <div className="mb-2 flex items-center justify-between rounded-2xl border border-white/10 bg-[#171b23] px-3 py-2 text-xs text-[#aeb8c8]">
                  <span>{editingMessageId ? "Editing message" : <>↩ Replying to: <span className="text-white">{replyingTo?.text}</span></>}</span>
                  <button type="button" onClick={() => { setReplyingTo(null); setEditingMessageId(null); setMessageDraft(""); }} className="rounded-full px-2 py-1 text-[#8993a6] hover:bg-white/5 hover:text-white">Cancel</button>
                </div>
              )}
              {messagePreviewUrl && (
                <div className="mb-2 flex items-center gap-2 rounded-2xl border border-white/10 bg-[#171b23] p-2">
                  {messageFile?.type.startsWith("video/") ? (
                    <video src={messagePreviewUrl} controls className="h-20 w-20 rounded-xl object-cover" />
                  ) : (
                    <img src={messagePreviewUrl} alt="Message preview" className="h-20 w-20 rounded-xl object-cover" />
                  )}
                  <div className="min-w-0 flex-1 text-xs text-[#aeb8c8]">
                    <div className="truncate font-semibold text-white">{messageFile?.name}</div>
                    <div>Ready to send</div>
                  </div>
                  <button type="button" onClick={() => { setMessageFile(null); setMessagePreviewUrl(null); }} className="rounded-full px-2 py-1 text-[#8993a6] hover:bg-white/5 hover:text-white">✕</button>
                </div>
              )}
              <div className="relative mt-4 flex gap-2">
                {renderMentionMenu("message")}
                <label className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-[#171b23] text-lg text-white hover:bg-white/10" title="Photo, video or GIF">
                  ＋
                  <input
                    type="file"
                    accept="image/*,image/gif,video/*"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;
                      setMessageFile(file);
                      setMessagePreviewUrl(file ? URL.createObjectURL(file) : null);
                      event.currentTarget.value = "";
                    }}
                  />
                </label>
                <input
                  value={messageDraft}
                  onChange={(event) => {
                    const value = event.target.value;
                    setMessageDraft(value);
                    updateMentionMenu(value, event.currentTarget.selectionStart, "message");
                    void setTyping(Boolean(value.trim()));
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      closeMentionMenu();
                      void handleSendMessage();
                    }
                  }}
                  onClick={(event) => updateMentionMenu(event.currentTarget.value, event.currentTarget.selectionStart, "message")}
                  onKeyUp={(event) => updateMentionMenu(event.currentTarget.value, event.currentTarget.selectionStart, "message")}
                  onFocus={(event) => {
                    updateMentionMenu(event.currentTarget.value, event.currentTarget.selectionStart, "message");
                    if (messageDraft.trim()) void setTyping(true);
                  }}
                  onBlur={() => void setTyping(false)}
                  placeholder="Type a message... Use @username to mention someone"
                  className="min-w-0 flex-1 rounded-full border border-white/10 bg-[#171b23] px-4 py-2.5 text-sm text-white placeholder:text-[#8d95a8] outline-none"
                />
                <button type="button" onClick={() => { closeMentionMenu(); void handleSendMessage(); }} disabled={sendingMessage || (!messageDraft.trim() && !messageFile)} className="rounded-full bg-[#7c5cff] px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
                  {sendingMessage ? "Sending..." : editingMessageId ? "Save" : "Send"}
                </button>
              </div>
            </>
          ) : (
            <div className="flex h-full min-h-[300px] items-center justify-center text-sm text-[#9aa4b4]">Pick a conversation.</div>
          )}
          </div>
        </div>
      </div>
    </div>
  );

  const renderNotifications = () => {
    const unreadCount = notifications.filter((notification) => !notification.read).length;

    const notificationText: Record<string, string> = {
      like: "liked your post",
      comment: "commented on your post",
      reply: "replied to your post",
      follow: "followed you",
      message: "sent you a message",
      storyLike: "liked your story",
      storyComment: "commented on your story",
      storyReply: "replied to your story",
      mention: "mentioned you",
      mentionMessage: "mentioned you in a message",
    };

    return (
      <div className="mx-auto max-w-3xl space-y-3 pb-20">
        <div className="flex items-center justify-between rounded-[28px] border border-white/10 bg-[#101319] px-5 py-4 shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
          <div>
            <div className="text-xl font-bold text-white">Notifications</div>
            <div className="mt-1 text-xs text-[#8993a6]">
              {unreadCount > 0
                ? `${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}`
                : "You&apos;re all caught up"}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllNotificationsRead()}
                className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-[#dfe6f7] transition hover:bg-white/10"
              >
                Mark all read
              </button>
            )}
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={() => void handleClearNotifications()}
                className="rounded-full border border-red-500/20 bg-red-500/5 px-3 py-2 text-xs font-semibold text-red-200 transition hover:bg-red-500/10"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {notifications.length === 0 ? (
          <div className="rounded-[28px] border border-white/10 bg-[#101319] p-10 text-center text-sm text-[#9aa4b4] shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
            No notifications yet.
          </div>
        ) : (
          notifications.map((notification) => {
            const actor = profiles[notification.actorId ?? ""] ?? {
              displayName: "Someone",
              username: "someone",
              avatarUrl: null,
            };
            const action = notificationText[notification.type ?? ""] ?? "interacted with you";

            return (
              <button
                key={notification.id}
                type="button"
                onClick={() => void handleNotificationClick(notification)}
                className={`w-full rounded-[22px] border p-4 text-left shadow-[0_16px_40px_rgba(0,0,0,0.15)] transition hover:border-white/20 hover:bg-[#151922] ${
                  notification.read
                    ? "border-white/10 bg-[#101319]"
                    : "border-[#7c5cff]/25 bg-[#171426]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className="h-11 w-11 shrink-0 rounded-full bg-cover bg-center ring-2 ring-white/10"
                    style={avatarStyle(
                      actor.avatarUrl ?? null,
                      "linear-gradient(135deg,#d1d5db,#7c5cff)",
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm text-[#e8edf9]">
                      <span className="font-semibold text-white">
                        {actor.displayName || actor.username || "Someone"}
                      </span>{" "}
                      {action}
                    </div>
                    {actor.username && (
                      <div className="mt-0.5 text-[11px] text-[#8993a6]">
                        @{actor.username}
                      </div>
                    )}
                  </div>
                  {!notification.read && (
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#7c5cff]" title="Unread" />
                  )}
                  <div className="text-[11px] text-[#7e8797]">
                    {dayLabel(notification.createdAt)}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    );
  };

  const renderUserProfile = () => {
    const viewedProfile = selectedProfileId
      ? profiles[selectedProfileId]
      : null;

    if (!viewedProfile || !selectedProfileId) {
      return (
        <div className="mx-auto max-w-3xl pb-20">
          <button
            onClick={() => setScreen("explore")}
            className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white"
          >
            ← Explore
          </button>
          <div className="mt-5 rounded-[28px] border border-white/10 bg-[#101319] p-10 text-center text-white">
            Profile not found.
          </div>
        </div>
      );
    }

    const viewedIsFollowing = Boolean(followStatus[selectedProfileId]);
    const viewedPosts = posts.filter(
      (post) => post.authorId === selectedProfileId,
    );

    return (
      <div className="mx-auto max-w-4xl pb-20">
        <button
          onClick={() => setScreen("explore")}
          className="mb-4 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white"
        >
          ← Explore
        </button>

        <div className="overflow-hidden rounded-[28px] border border-white/10 bg-[#101319] shadow-[0_20px_60px_rgba(0,0,0,0.2)]">
          <div
            className="h-44 bg-cover bg-center"
            style={avatarStyle(
              viewedProfile.backgroundUrl ?? null,
              "linear-gradient(135deg,#171a24,#2d2550,#101319)",
            )}
          />

          <div className="px-5 pb-6">
            <div className="-mt-12 flex items-end justify-between gap-4">
              <div
                className="h-24 w-24 shrink-0 rounded-full border-4 border-[#101319] bg-cover bg-center ring-2 ring-white/10"
                style={avatarStyle(
                  viewedProfile.avatarUrl ?? null,
                  "linear-gradient(135deg,#d1d5db,#7c5cff)",
                )}
              />

              <div className="flex gap-2">
                <button
                  onClick={() => void handleFollow(selectedProfileId)}
                  disabled={Boolean(followLoading[selectedProfileId])}
                  className={`rounded-full px-4 py-2 text-sm font-semibold ${
                    viewedIsFollowing
                      ? "border border-[#7c5cff]/40 bg-[#7c5cff]/12 text-white"
                      : "bg-[#7c5cff] text-white"
                  } disabled:opacity-60`}
                >
                  {followLoading[selectedProfileId]
                    ? "Saving..."
                    : viewedIsFollowing
                      ? "Following"
                      : "Follow"}
                </button>

                {!blockedUserIds.includes(selectedProfileId) && (
                  <button
                    onClick={() => void handleStartConversation(selectedProfileId)}
                    className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white"
                  >
                    Message
                  </button>
                )}
                <button
                  onClick={() => void handleBlock(selectedProfileId)}
                  className="rounded-full border border-red-500/20 bg-red-500/5 px-4 py-2 text-sm font-semibold text-red-200"
                >
                  {blockedUserIds.includes(selectedProfileId) ? "Unblock" : "Block"}
                </button>
                <button
                  onClick={() => void handleReport("user", selectedProfileId)}
                  className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-[#c7cfdf]"
                >
                  Report
                </button>
              </div>
            </div>

            <div className="mt-4">
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-black text-white">
                  {viewedProfile.displayName || viewedProfile.username || "Student"}
                </h1>
                {viewedProfile.verified && <VerifiedBadge />}
                {viewedProfile.vibePlusActive && <VibePlusBadge />}
              </div>
              <div className="mt-1 text-sm text-[#8993a6]">
                @{viewedProfile.username || "student"}
              </div>
              <p className="mt-4 max-w-2xl text-sm leading-6 text-[#d9e1f0]">
                {viewedProfile.bio || "No bio yet."}
              </p>
            </div>

            <div className="mt-6 grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-white/5 px-3 py-4 text-center">
                <div className="text-xl font-black text-white">
                  {viewedPosts.length}
                </div>
                <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7f899b]">
                  Posts
                </div>
              </div>

              <button
                onClick={() => setScreen("followers")}
                className="rounded-2xl bg-white/5 px-3 py-4 text-center transition hover:bg-white/10"
              >
                <div className="text-xl font-black text-white">
                  {viewedFollowerIds.length}
                </div>
                <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7f899b]">
                  Followers
                </div>
              </button>

              <button
                onClick={() => setScreen("following")}
                className="rounded-2xl bg-white/5 px-3 py-4 text-center transition hover:bg-white/10"
              >
                <div className="text-xl font-black text-white">
                  {viewedFollowingIds.length}
                </div>
                <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7f899b]">
                  Following
                </div>
              </button>
            </div>
          </div>
        </div>

        {followError && (
          <div className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {followError}
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {viewedPosts.map((post) => (
            <div
              key={post.id}
              className="aspect-square overflow-hidden rounded-2xl border border-white/10 bg-[#101319]"
            >
              {post.imageUrl ? (
                <img src={post.imageUrl} alt="Post" className="h-full w-full object-cover" />
              ) : post.videoUrl ? (
                <video src={post.videoUrl} className="h-full w-full object-cover" muted playsInline />
              ) : (
                <div className="flex h-full items-center justify-center p-5 text-center text-sm text-[#dfe6f7]">
                  {post.caption || "Post"}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderFollowList = (kind: "followers" | "following") => {
    const isOwnProfile = !selectedProfileId || selectedProfileId === user.uid;
    const ids = isOwnProfile
      ? kind === "followers"
        ? followerIds
        : followingIds
      : kind === "followers"
        ? viewedFollowerIds
        : viewedFollowingIds;

    const title = kind === "followers" ? "Followers" : "Following";
    const backScreen = isOwnProfile ? "profile" : "userProfile";

    return (
      <div className="mx-auto max-w-2xl pb-20">
        <button
          onClick={() => setScreen(backScreen)}
          className="mb-4 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white"
        >
          ← Back
        </button>

        <div className="rounded-[28px] border border-white/10 bg-[#101319] p-5">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-black text-white">{title}</h1>
              <p className="mt-1 text-sm text-[#8993a6]">
                {ids.length} {ids.length === 1 ? "person" : "people"}
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-2">
            {ids.length === 0 ? (
              <div className="rounded-2xl bg-white/5 p-8 text-center text-sm text-[#8993a6]">
                No {title.toLowerCase()} yet.
              </div>
            ) : (
              ids.map((id) => {
                const person = profiles[id];
                if (!person) return null;

                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setSelectedProfileId(id);
                      setScreen("userProfile");
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl bg-white/5 p-3 text-left transition hover:bg-white/10"
                  >
                    <div
                      className="h-11 w-11 shrink-0 rounded-full bg-cover bg-center ring-2 ring-white/10"
                      style={avatarStyle(
                        person.avatarUrl ?? null,
                        "linear-gradient(135deg,#d1d5db,#7c5cff)",
                      )}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 truncate text-sm font-semibold text-white">
                        <span className="truncate">{person.displayName || person.username || "Student"}</span>
                        {person.verified && <VerifiedBadge />}
                        {person.vibePlusActive && <VibePlusBadge />}
                      </div>
                      <div className="truncate text-xs text-[#8993a6]">
                        @{person.username || "student"}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderProfile = () => {
  const schoolName = getSchoolName(activeProfile?.school);
  const myPosts = posts.filter((post) => post.authorId === user.uid);

  return (
    <div className="mx-auto max-w-4xl pb-20">
      {/* Profile header */}
      <div className="overflow-hidden rounded-[28px] border border-white/10 bg-[#101319] shadow-[0_20px_60px_rgba(0,0,0,0.2)]">
        {/* Cover */}
        <div
          className="h-48 bg-gradient-to-br from-[#171a24] via-[#25213d] to-[#101319] bg-cover bg-center"
          style={avatarStyle(
            activeProfile?.backgroundUrl ?? null,
            "linear-gradient(135deg,#171a24,#2d2550,#101319)"
          )}
        />

        <div className="px-5 pb-5">
          {/* Avatar + actions */}
          <div className="-mt-12 flex items-end justify-between gap-4">
            <div
              className="h-24 w-24 shrink-0 rounded-full border-4 border-[#101319] bg-cover bg-center ring-2 ring-white/10"
              style={avatarStyle(
                activeProfile?.avatarUrl ?? null,
                "linear-gradient(135deg,#d1d5db,#7c5cff)"
              )}
            />

            <div className="flex gap-2">
              <button
               onClick={() => {
  setEditDisplayName(activeProfile?.displayName ?? "");
  setEditUsername(activeProfile?.username ?? "");
  setEditBio(activeProfile?.bio ?? "");
  setEditSchool(getSchoolName(activeProfile?.school));
  setEditInterests((activeProfile?.interests ?? []).join(", "));
  setScreen("settings");
}}
                className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                Edit profile
              </button>

              <button
                onClick={() => signOut(auth)}
                className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-[#aeb7c8] transition hover:bg-white/10"
              >
                Sign out
              </button>
            </div>
          </div>

          {/* Name */}
          <div className="mt-4">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-black tracking-[-0.05em] text-white">
                {activeProfile?.displayName ||
                  user.displayName ||
                  "Student"}
              </h1>
              {activeProfile?.verified && <VerifiedBadge />}
              {activeProfile?.vibePlusActive && <VibePlusBadge />}
            </div>

            <div className="mt-1 text-sm text-[#8993a6]">
              @{activeProfile?.username ||
                user.email?.split("@")[0] ||
                "student"}
            </div>
          </div>

          {/* Bio */}
          <div className="mt-4 max-w-2xl text-sm leading-6 text-[#d9e1f0]">
            {activeProfile?.bio || "No bio yet."}
          </div>

          {/* Profile metadata */}
          <div className="mt-4 flex flex-wrap gap-2">
            {schoolName && (
              <span className="rounded-full bg-white/5 px-3 py-1.5 text-xs font-medium text-[#dfe6f7]">
                🎓 {schoolName}
              </span>
            )}

            {(activeProfile?.interests ?? [])
              .slice(0, 5)
              .map((interest) => (
                <span
                  key={interest}
                  className="rounded-full bg-white/5 px-3 py-1.5 text-xs font-medium text-[#dfe6f7]"
                >
                  {interest}
                </span>
              ))}
          </div>

          {/* Stats */}
          <div className="mt-6 grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-white/5 px-3 py-4 text-center">
              <div className="text-xl font-black text-white">
                {myPosts.length}
              </div>
              <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7f899b]">
                Posts
              </div>
            </div>

            <button
              onClick={() => {
                setSelectedProfileId(user.uid);
                setScreen("followers");
              }}
              className="rounded-2xl bg-white/5 px-3 py-4 text-center transition hover:bg-white/10"
            >
              <div className="text-xl font-black text-white">
                {followerIds.length}
              </div>
              <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7f899b]">
                Followers
              </div>
            </button>

            <button
              onClick={() => {
                setSelectedProfileId(user.uid);
                setScreen("following");
              }}
              className="rounded-2xl bg-white/5 px-3 py-4 text-center transition hover:bg-white/10"
            >
              <div className="text-xl font-black text-white">
                {followingIds.length}
              </div>
              <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7f899b]">
                Following
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Posts */}
      <div className="mt-5">
        <div className="mb-3 flex items-center justify-between px-1">
          <h2 className="text-lg font-bold text-white">
            Your posts
          </h2>

          <span className="text-xs text-[#737d90]">
            {myPosts.length} {myPosts.length === 1 ? "post" : "posts"}
          </span>
        </div>

        {myPosts.length === 0 ? (
          <div className="rounded-[28px] border border-white/10 bg-[#101319] p-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/5 text-2xl">
              ✨
            </div>

            <div className="mt-4 text-base font-bold text-white">
              Nothing here yet
            </div>

            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#8993a6]">
              Your posts will appear here once you share something
              with Vibe.
            </p>

            <button
              onClick={() => setScreen("create")}
              className="mt-5 rounded-full bg-[#7c5cff] px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
            >
              Create your first post
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {myPosts.map((post) => (
              <div
                key={post.id}
                className="group relative aspect-square overflow-hidden rounded-2xl border border-white/10 bg-[#101319]"
              >
                {post.imageUrl ? (
                  <img
                    src={post.imageUrl}
                    alt="Your post"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                ) : post.videoUrl ? (
                  <video
                    src={post.videoUrl}
                    className="h-full w-full object-cover"
                    muted
                    playsInline
                  />
                ) : (
                  <div className="flex h-full items-center justify-center p-5 text-center text-sm text-[#dfe6f7]">
                    {post.caption || "Post"}
                  </div>
                )}

                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 opacity-0 transition group-hover:opacity-100">
                  <div className="line-clamp-2 text-xs text-white">
                    {post.caption}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

  async function handleDeleteAccount() {
    if (!user || deletingAccount) return;

    const firstConfirm = window.confirm(
      "Delete your Vibe profile and account? This cannot be undone.",
    );
    if (!firstConfirm) return;

    const secondConfirm = window.confirm(
      "Are you absolutely sure? You will be signed out and your account will be permanently deleted.",
    );
    if (!secondConfirm) return;

    setDeletingAccount(true);
    setDeleteAccountError("");

    try {
      // Remove the user's profile document first. Firestore rules allow
      // users to delete their own profile document.
      await deleteDoc(doc(db, "users", user.uid));

      // Then permanently delete the Firebase Authentication account.
      await deleteUser(user);

      // Auth state will take the app back to the signed-out screen.
    } catch (error: unknown) {
      console.error("Account deletion failed:", error);

      const code =
        typeof error === "object" &&
        error !== null &&
        "code" in error
          ? String((error as { code?: unknown }).code)
          : "";

      if (
        code === "auth/requires-recent-login" ||
        code === "auth/requires-recent-login"
      ) {
        setDeleteAccountError(
          "For security, Firebase requires you to sign in again before this account can be deleted. Please sign out, sign back in, then try again.",
        );
      } else {
        setDeleteAccountError(
          "We couldn't delete your account. Nothing else was changed. Please try again.",
        );
      }
    } finally {
      setDeletingAccount(false);
    }
  }

  function handleVibePlusRequest() {
    if (!user) return;

    const profileName = activeProfile?.displayName || activeProfile?.username || user.email || "Vibe user";
    const username = activeProfile?.username ? `@${activeProfile.username}` : "Not set";
    const subject = encodeURIComponent("Vibe+ request");
    const body = encodeURIComponent(
      `Hi Vibe admin!\n\nI would like to get Vibe+.\n\nName: ${profileName}\nUsername: ${username}\nEmail: ${user.email || "Not available"}\n\nPlease send me the Vibe+ payment link.\n`
    );

    // This opens the user's mail app with a ready-to-send request.
    // For fully automatic email delivery, connect a server email provider later.
    window.location.href = `mailto:${VIBE_ADMIN_EMAIL}?subject=${subject}&body=${body}`;
    setVibePlusRequestSent(true);
  }

  async function handleGrantTemporaryAdmin() {
    if (!adminActive) return;
    const username = window.prompt("Username to make temporary admin (without @)");
    if (!username?.trim()) return;
    const hoursText = window.prompt("How many hours? (1-168)", "24");
    const hours = Number(hoursText);
    if (!Number.isFinite(hours) || hours < 1 || hours > 168) {
      window.alert("Choose between 1 and 168 hours.");
      return;
    }

    const target = Object.values(profiles).find(
      (candidate) => candidate.username?.toLowerCase() === username.trim().replace(/^@/, "").toLowerCase(),
    );
    if (!target) {
      window.alert("That username could not be found.");
      return;
    }

    try {
      await updateDoc(doc(db, "users", target.uid), {
        role: "admin",
        adminExpiresAt: new Date(Date.now() + hours * 60 * 60 * 1000),
      });
      window.alert(`@${target.username} is now a temporary admin for ${hours} hour${hours === 1 ? "" : "s"}.`);
    } catch (error) {
      console.error("Temporary admin update failed:", error);
      window.alert("Could not update that admin role. Check your Firestore rules.");
    }
  }

  const renderVibePlus = () => (
    <div className="mx-auto max-w-4xl space-y-5 pb-20">
      <div className="overflow-hidden rounded-[32px] border border-[#7c5cff]/30 bg-gradient-to-br from-[#20173a] via-[#171426] to-[#101319] p-6 shadow-[0_20px_60px_rgba(124,92,255,0.18)]">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-black text-white">Vibe+</h1>
              <VibePlusBadge />
            </div>
            <p className="mt-2 max-w-xl text-sm leading-6 text-[#c0c6d5]">Vibe+ is currently a manually activated membership. The Vibe admin can activate or remove it from the admin panel after payment.</p>
          </div>
          {activeProfile?.vibePlusActive ? (
            <div className="rounded-2xl border border-[#7c5cff]/30 bg-[#7c5cff]/15 px-4 py-3 text-sm font-bold text-[#ded7ff]">You&apos;re a Vibe+ member 💜</div>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-white">€2.99 / month</div>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {[
          ["🏷️", "VIBE+ badge", "A special VIBE+ badge appears on your profile."],
          ["💜", "VIBE+ member status", "Your account is marked as a VIBE+ member."],
          ["⭐", "Early supporter recognition", "Supporters can be recognised as part of VIBE+ as the program grows."],
        ].map(([icon, title, description]) => (
          <div key={title} className="rounded-3xl border border-white/10 bg-[#101319] p-4 shadow-[0_12px_30px_rgba(0,0,0,0.12)]">
            <div className="text-2xl">{icon}</div>
            <div className="mt-2 font-bold text-white">{title}</div>
            <div className="mt-1 text-sm leading-5 text-[#8993a6]">{description}</div>
          </div>
        ))}
      </div>

      {!activeProfile?.vibePlusActive && (
        <div className="rounded-[28px] border border-[#7c5cff]/25 bg-[#171426] p-5">
          <h2 className="text-lg font-bold text-white">Get Vibe+</h2>
          <p className="mt-2 text-sm leading-6 text-[#aeb8c8]">Send the Vibe admin a request. They&apos;ll reply with the Revolut payment link, and once payment is confirmed they can activate Vibe+ on your account.</p>
          <div className="mt-4 rounded-2xl border border-white/10 bg-black/10 p-4">
            <div className="text-sm font-semibold text-white">Send email to admin?</div>
            <div className="mt-1 text-xs leading-5 text-[#8993a6]">Choose Yes to open your email app with your Vibe+ request already filled in.</div>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => setVibePlusEmailAdmin("yes")} className={`rounded-full px-4 py-2 text-sm font-semibold ${vibePlusEmailAdmin === "yes" ? "bg-[#7c5cff] text-white" : "bg-white/5 text-[#aeb8c8]"}`}>Yes</button>
              <button type="button" onClick={() => setVibePlusEmailAdmin("no")} className={`rounded-full px-4 py-2 text-sm font-semibold ${vibePlusEmailAdmin === "no" ? "bg-[#7c5cff] text-white" : "bg-white/5 text-[#aeb8c8]"}`}>No</button>
            </div>
            {vibePlusEmailAdmin === "yes" ? (
              <button type="button" onClick={handleVibePlusRequest} className="mt-4 w-full rounded-full bg-[#7c5cff] px-4 py-3 text-sm font-bold text-white transition hover:brightness-110">{vibePlusRequestSent ? "Request email opened ✓" : "Request Vibe+"}</button>
            ) : (
              <div className="mt-4 rounded-2xl bg-white/5 p-3 text-sm text-[#c0c6d5]">DM the Vibe admin and ask for the Vibe+ payment link.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );

  const renderSettings = () => (
    <div className="mx-auto max-w-3xl space-y-4 pb-20">
      <div className="rounded-[28px] border border-white/10 bg-[#101319] p-5 shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
        <div className="text-xl font-bold text-white">Edit profile</div>

        <div className="mt-5 flex items-center gap-4">
          <div
            className="h-20 w-20 shrink-0 rounded-full border-2 border-white/10 bg-cover bg-center ring-2 ring-white/5"
            style={avatarStyle(editAvatarPreview ?? activeProfile?.avatarUrl ?? null, "linear-gradient(135deg,#d1d5db,#7c5cff)")}
          />
          <label className="cursor-pointer rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/10">
            Change profile picture
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                setEditAvatarFile(file);
                setEditAvatarPreview(file ? URL.createObjectURL(file) : null);
              }}
            />
          </label>
        </div>

        <div className="mt-5 space-y-4">
          <input value={editDisplayName} onChange={(event) => setEditDisplayName(event.target.value)} placeholder="Display name" className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none" />
          <input value={editUsername} onChange={(event) => setEditUsername(event.target.value)} placeholder="Username" className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none" />
          <textarea value={editBio} onChange={(event) => setEditBio(event.target.value)} placeholder="Bio" className="min-h-[100px] w-full resize-none rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none" />
          <input value={editSchool} onChange={(event) => setEditSchool(event.target.value)} placeholder="School" className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none" />
          <input value={editInterests} onChange={(event) => setEditInterests(event.target.value)} placeholder="Interests (comma separated)" className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none" />

          {profileSaveError && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{profileSaveError}</div>
          )}

          <div className="flex gap-2">
            <button onClick={() => setScreen("profile")} disabled={savingProfile} className="flex-1 rounded-full border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/10 disabled:opacity-50">Cancel</button>
            <button onClick={handleSaveProfile} disabled={savingProfile} className="flex-1 rounded-full bg-[#7c5cff] px-4 py-3 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-50">
              {savingProfile ? "Saving..." : "Save changes"}
            </button>
          </div>
        </div>
      </div>

      <div className="rounded-[28px] border border-white/10 bg-[#101319] p-5 shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
        <div className="text-xl font-bold text-white">Notifications</div>
        <div className="mt-3 flex items-center justify-between rounded-2xl bg-white/5 p-3">
          <div>
            <div className="text-sm font-semibold text-white">Notification sounds</div>
            <div className="mt-1 text-xs text-[#8993a6]">Play a small sound when a new notification arrives.</div>
          </div>
          <button type="button" onClick={() => setNotificationSoundEnabled((current) => !current)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${notificationSoundEnabled ? "bg-[#7c5cff] text-white" : "bg-white/10 text-[#aeb8c8]"}`}>
            {notificationSoundEnabled ? "On" : "Off"}
          </button>
        </div>
      </div>

      {adminActive && (
        <div className="rounded-[28px] border border-[#7c5cff]/25 bg-[#171426] p-5 shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xl font-bold text-white">Temporary admin</div>
              <div className="mt-1 text-xs text-[#b7aaff]">{adminExpiryMs ? `Active until ${new Date(adminExpiryMs).toLocaleString()}` : "Permanent admin"}</div>
            </div>
            <span className="rounded-full bg-[#7c5cff]/20 px-3 py-1.5 text-xs font-bold text-[#c9beff]">ADMIN</span>
          </div>
          <p className="mt-3 text-sm leading-6 text-[#aeb8c8]">Grant another Vibe user a temporary admin role. The role automatically stops working after its expiry time.</p>
          <button type="button" onClick={() => void handleGrantTemporaryAdmin()} className="mt-4 w-full rounded-full bg-[#7c5cff] px-4 py-3 text-sm font-semibold text-white">Grant temporary admin</button>
        </div>
      )}

      <div className="rounded-[28px] border border-[#7c5cff]/25 bg-gradient-to-br from-[#171426] to-[#101319] p-5 shadow-[0_16px_40px_rgba(0,0,0,0.18)]">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xl font-bold text-white">Vibe+ <span className="rounded-full bg-[#7c5cff]/20 px-2 py-0.5 text-[10px] font-bold text-[#c9beff]">PREMIUM</span></div>
            <div className="mt-1 text-sm text-[#aeb8c8]">Vibe+ membership · €2.99/month · currently activated manually by the Vibe admin.</div>
          </div>
          <button type="button" onClick={() => setVibePlusOpen((open) => !open)} className="rounded-full bg-[#7c5cff] px-4 py-2 text-sm font-semibold text-white">{vibePlusOpen ? "Hide" : "See Vibe+"}</button>
        </div>
        {vibePlusOpen && (
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {[
              ["🏷️", "VIBE+ badge", "A special VIBE+ badge appears on your profile."],
              ["💜", "VIBE+ member status", "Your account is marked as a VIBE+ member."],
              ["⭐", "Early supporter recognition", "Supporters can be recognised as part of VIBE+ as the program grows."],
            ].map(([icon, title, description]) => (
              <div key={title} className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <div className="text-lg">{icon}</div>
                <div className="mt-1 text-sm font-semibold text-white">{title}</div>
                <div className="mt-1 text-xs leading-5 text-[#8993a6]">{description}</div>
              </div>
            ))}
            <div className="sm:col-span-2 rounded-2xl border border-[#7c5cff]/20 bg-[#7c5cff]/10 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-white">Vibe+ membership <VibePlusBadge /></div>
                  <div className="mt-1 text-xs text-[#b7aaff]">Want Vibe+? Send the admin a request and they can reply with your Revolut payment link.</div>
                </div>
              </div>

              <div className="mt-4 rounded-2xl border border-white/10 bg-black/10 p-4">
                <div className="text-sm font-semibold text-white">Send email to admin?</div>
                <div className="mt-1 text-xs leading-5 text-[#8993a6]">Choose Yes to open your email app with a pre-filled Vibe+ request.</div>
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => setVibePlusEmailAdmin("yes")} className={`rounded-full px-4 py-2 text-sm font-semibold ${vibePlusEmailAdmin === "yes" ? "bg-[#7c5cff] text-white" : "bg-white/5 text-[#aeb8c8]"}`}>Yes</button>
                  <button type="button" onClick={() => setVibePlusEmailAdmin("no")} className={`rounded-full px-4 py-2 text-sm font-semibold ${vibePlusEmailAdmin === "no" ? "bg-[#7c5cff] text-white" : "bg-white/5 text-[#aeb8c8]"}`}>No</button>
                </div>
                {vibePlusEmailAdmin === "yes" && (
                  <button type="button" onClick={handleVibePlusRequest} className="mt-4 w-full rounded-full bg-[#7c5cff] px-4 py-3 text-sm font-semibold text-white hover:bg-[#6d4ff0]">
                    Email admin about Vibe+
                  </button>
                )}
                {vibePlusEmailAdmin === "no" && (
                  <div className="mt-4 rounded-2xl bg-white/5 px-4 py-3 text-sm text-[#cbd3e2]">You can message the admin directly instead.</div>
                )}
                {vibePlusRequestSent && vibePlusEmailAdmin === "yes" && (
                  <div className="mt-3 text-xs text-[#b7aaff]">Your email app should now be open with the request ready to send.</div>
                )}
              </div>

              {activeProfile?.vibePlusActive && (
                <div className="mt-4 rounded-2xl border border-[#7c5cff]/20 bg-[#7c5cff]/10 px-4 py-3 text-sm font-semibold text-[#dcd5ff]">You&apos;re a Vibe+ member <VibePlusBadge /></div>
              )}
              <div className="mt-3 text-[11px] leading-5 text-[#8993a6]">Admin email: <code className="text-[#b7aaff]">VIBE_ADMIN_EMAIL</code>. Replace the placeholder near the top of this file with your Vibe admin email.</div>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-[28px] border border-white/10 bg-[#101319] p-5 shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
        <div className="text-xl font-bold text-white">Account</div>
        <div className="mt-4 space-y-3 text-sm text-[#dfe6f7]">
          <div className="rounded-2xl bg-white/5 p-3">Email: {user.email || "No email"}</div>
          <div className="rounded-2xl bg-white/5 p-3">Username: {activeProfile?.username || "Not set"}</div>
          <div className="rounded-2xl bg-white/5 p-3">School: {getSchoolName(activeProfile?.school) || "Not set"}</div>
        </div>
      </div>

      <button onClick={() => signOut(auth)} className="w-full rounded-full bg-[#7c5cff] px-4 py-3 text-sm font-semibold text-white">Sign out</button>

      <div className="rounded-[28px] border border-red-500/20 bg-red-500/5 p-5">
        <div className="text-lg font-bold text-red-200">Danger zone</div>
        <p className="mt-2 text-sm leading-6 text-[#aeb8c8]">
          Permanently delete your Vibe account and profile. This cannot be undone.
        </p>

        {deleteAccountError && (
          <div className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {deleteAccountError}
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleDeleteAccount()}
          disabled={deletingAccount}
          className="mt-4 w-full rounded-full border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-200 transition hover:bg-red-500/20 disabled:opacity-50"
        >
          {deletingAccount ? "Deleting account..." : "Delete my account"}
        </button>
      </div>
    </div>
  );

  const renderScreen = () => {
    switch (screen) {
      case "explore":
        return renderExplore();
      case "communities":
        return renderCommunities();
      case "messages":
        return renderMessages();
      case "notifications":
        return renderNotifications();
      case "profile":
        return renderProfile();
      case "userProfile":
        return renderUserProfile();
      case "followers":
        return renderFollowList("followers");
      case "following":
        return renderFollowList("following");
      case "settings":
        return renderSettings();
      case "vibeplus":
        return renderVibePlus();
      case "create":
        return (
          <div className="mx-auto max-w-2xl pb-20">
            <div className="rounded-[28px] border border-white/10 bg-[#101319] p-5 shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
              <div className="text-2xl font-bold text-white">Create post</div>
              <div className="relative">
                {renderMentionMenu("create")}
                <textarea
                  value={createDraft}
                  onChange={(event) => {
                    setCreateDraft(event.target.value);
                    updateMentionMenu(event.target.value, event.currentTarget.selectionStart, "create");
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      closeMentionMenu();
                      void handleCreatePost();
                    }
                  }}
                  onFocus={(event) => updateMentionMenu(event.currentTarget.value, event.currentTarget.selectionStart, "create")}
                  onClick={(event) => updateMentionMenu(event.currentTarget.value, event.currentTarget.selectionStart, "create")}
                  onKeyUp={(event) => updateMentionMenu(event.currentTarget.value, event.currentTarget.selectionStart, "create")}
                  placeholder="What&apos;s on your mind? Use @ to mention someone"
                  className="mt-4 min-h-[140px] w-full resize-none rounded-[24px] border border-white/10 bg-[#171b23] p-4 text-sm text-white placeholder:text-[#8d95a8] outline-none"
                />
              </div>

              <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-[24px] border-2 border-dashed border-white/10 bg-white/5 p-6 text-center text-sm text-[#aeb8c8]">
                <span className="text-3xl text-[#e8edf9]">＋</span>
                <span className="mt-2">{createFile ? createFile.name : "Add a photo or video"}</span>
                <input type="file" accept="image/*,video/*" className="hidden" onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  setCreateFile(file);
                  if (!file) {
                    setPreviewUrl(null);
                    return;
                  }
                  setPreviewUrl(URL.createObjectURL(file));
                }} />
              </label>

              {previewUrl && (
                <div className="mt-4 overflow-hidden rounded-[20px] border border-white/10">
                  {createFile?.type.startsWith("video/") ? (
                    <video src={previewUrl} controls className="w-full object-cover" />
                  ) : (
                    <img src={previewUrl} alt="Preview" className="w-full object-cover" />
                  )}
                </div>
              )}

              <button onClick={handleCreatePost} disabled={loadingCreate || (!createDraft.trim() && !createFile)} className="mt-5 w-full rounded-full bg-[#7c5cff] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
                {loadingCreate ? "Posting..." : "Post"}
              </button>
            </div>
          </div>
        );
      case "home":
      default:
        return renderHome();
    }
  };

  return (
    <>
      <AppShell
        navItems={navItems}
        screen={screen}
        search={search}
        setScreen={setScreen}
        setSearch={setSearch}
        user={user}
        profile={profile}
        profiles={profiles}
        communities={communities}
        trendingTags={trendingTags}
        followError={followError}
        onCreate={() => setScreen("create")}
      >
        {renderScreen()}
      </AppShell>
    </>
  );
}
