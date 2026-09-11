"use client";

import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import {
  createComment,
  createCommunity,
  createPost,
  getUserPostIds,
  sendMessage,
  subscribeToMessages,
  subscribeToNotifications,
  toggleCommunityMembership,
  toggleFollow,
  toggleLike,
  toggleSave,
  uploadPostMedia,
  saveProfileState,
  uploadProfileImage
} from "../lib/social";
import AppShell, { StoriesRow } from "./components/AppShell";
import AuthScreen from "./components/AuthScreen";
import OnboardingScreen from "./components/OnboardingScreen";

type Screen =
  | "home"
  | "explore"
  | "communities"
  | "messages"
  | "notifications"
  | "profile"
  | "settings"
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
  privateAccount?: boolean;
  onboardingComplete?: boolean;
  interests?: string[];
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

type ConversationDoc = {
  id: string;
  participantIds: string[];
  lastMessage?: string;
  updatedAt?: { seconds?: number } | null;
};

const navItems = [
  { key: "home", label: "Home", icon: "⌂" },
  { key: "explore", label: "Explore", icon: "◌" },
  { key: "communities", label: "Communities", icon: "◫" },
  { key: "messages", label: "Messages", icon: "✉" },
  { key: "notifications", label: "Notifications", icon: "◔" },
  { key: "profile", label: "Profile", icon: "◍" },
  { key: "settings", label: "Settings", icon: "⚙" },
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

function getSchoolName(school: UserProfile["school"]) {
  if (typeof school === "string") return school;
  if (school && typeof school === "object" && typeof school.name === "string") return school.name;
  return "";
}

export default function VibeApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [screen, setScreen] = useState<Screen>("home");
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profiles, setProfiles] = useState<Record<string, UserProfile>>({});
  const [posts, setPosts] = useState<PostWithMeta[]>([]);
  const [communities, setCommunities] = useState<CommunityDoc[]>([]);
  const [notifications, setNotifications] = useState<NotificationDoc[]>([]);
  const [conversations, setConversations] = useState<ConversationDoc[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Array<{ id: string; text: string; senderId: string; createdAt?: { seconds?: number } | null }>>([]);
  const [messageDraft, setMessageDraft] = useState("");
  const [createDraft, setCreateDraft] = useState("");
  const [createFile, setCreateFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loadingCreate, setLoadingCreate] = useState(false);
  const [search, setSearch] = useState("");
  const [userPostIds, setUserPostIds] = useState<string[]>([]);
  const [savedPostIds, setSavedPostIds] = useState<string[]>([]);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentOpen, setCommentOpen] = useState<Record<string, boolean>>({});
  const [followStatus, setFollowStatus] = useState<Record<string, boolean>>({});
  const [followLoading, setFollowLoading] = useState<Record<string, boolean>>({});
  const [followError, setFollowError] = useState<string | null>(null);
  const [communityError, setCommunityError] = useState<string | null>(null);
const [editDisplayName, setEditDisplayName] = useState("");
const [editUsername, setEditUsername] = useState("");
const [editBio, setEditBio] = useState("");
const [editSchool, setEditSchool] = useState("");
const [editInterests, setEditInterests] = useState("");
  const [editAvatarFile, setEditAvatarFile] = useState<File | null>(null);
  const [editAvatarPreview, setEditAvatarPreview] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null);
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);

      if (!nextUser) {
        setProfile(null);
        setNotifications([]);
        setConversations([]);
        setSelectedConversationId(null);
        setMessages([]);
        setUserPostIds([]);
        setSavedPostIds([]);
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
    const unsubscribe = onSnapshot(collection(db, "users"), (snapshot) => {
      const nextMap: Record<string, UserProfile> = {};

      snapshot.docs.forEach((userDoc) => {
        nextMap[userDoc.id] = {
          uid: userDoc.id,
          ...(userDoc.data() as Record<string, unknown>),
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
    const unsubscribe = onSnapshot(collection(db, "communities"), (snapshot) => {
      setCommunities(
        snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as Record<string, unknown>) })) as CommunityDoc[],
      );
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;

    const unsubscribe = subscribeToNotifications(user.uid, (items) => setNotifications(items));
    return () => unsubscribe();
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

        if (!selectedConversationId && nextConversations[0]) {
          setSelectedConversationId(nextConversations[0].id);
        }
      },
    );

    return () => unsubscribe();
  }, [user, selectedConversationId]);

  useEffect(() => {
    if (!selectedConversationId) return;

    const unsubscribe = subscribeToMessages(selectedConversationId, (items) => setMessages(items));
    return () => unsubscribe();
  }, [selectedConversationId]);

  useEffect(() => {
    if (!user) return;

    void getUserPostIds("likes", user.uid).then((ids) => setUserPostIds(ids));
    void getUserPostIds("saves", user.uid).then((ids) => setSavedPostIds(ids));
  }, [user]);

  const activeProfile = profile ?? null;
  const onboardingComplete = Boolean(activeProfile?.onboardingComplete);

  const visiblePosts = useMemo(() => {
    const queryValue = search.trim().toLowerCase();
    if (!queryValue) return posts;

    return posts.filter((post) => {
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
  }, [posts, profiles, search]);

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

      await createPost({
        authorId: user.uid,
        caption: createDraft.trim(),
        imageUrl,
        videoUrl,
        mediaType,
      });

      setCreateDraft("");
      setCreateFile(null);
      setPreviewUrl(null);
      setScreen("home");
    } finally {
      setLoadingCreate(false);
    }
  }

  async function handleLike(postId: string, liked: boolean) {
    if (!user) return;

    await toggleLike(user.uid, postId, liked);
    const next = liked ? userPostIds.filter((id) => id !== postId) : [...new Set([...userPostIds, postId])];
    setUserPostIds(next);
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
    } catch {
      setFollowError("Unable to update your follow state right now.");
    } finally {
      setFollowLoading((current) => ({ ...current, [targetUserId]: false }));
    }
  }

  async function handleComment(postId: string) {
    if (!user || !activeProfile) return;
    const value = (commentDrafts[postId] ?? "").trim();
    if (!value) return;

    await createComment({
      postId,
      authorId: user.uid,
      authorUsername: activeProfile.username ?? user.email?.split("@")[0] ?? "user",
      text: value,
    });

    setCommentDrafts((current) => ({ ...current, [postId]: "" }));
  }

  async function handleSendMessage() {
    if (!selectedConversationId || !user || !messageDraft.trim()) return;

    await sendMessage(selectedConversationId, user.uid, messageDraft.trim());
    setMessageDraft("");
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

    try {
      setCommunityError(null);
      await createCommunity({
        name: name.trim(),
        description: description.trim(),
        ownerId: user.uid,
        privacy: "public",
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
          setScreen("home");
        }}
      />
    );
  }

  const renderHome = () => (
    <div className="mx-auto max-w-2xl space-y-5 pb-24">
      <StoriesRow items={stories} />

      <div className="rounded-[28px] border border-white/10 bg-[#101319] p-4 shadow-[0_16px_40px_rgba(0,0,0,0.2)]">
        <button
          onClick={() => setScreen("create")}
          className="w-full rounded-full border border-white/10 bg-[#171b23] px-4 py-3 text-left text-sm text-[#dfe3ec] transition hover:border-[#7c5cff]/45 hover:bg-[#1a1d27]"
        >
          What&apos;s on your mind?
        </button>
      </div>

      {visiblePosts.length === 0 ? (
        <div className="rounded-[28px] border border-white/10 bg-[#101319] p-10 text-center shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
          <div className="text-xl font-bold text-white">No posts yet</div>
          <div className="mt-2 text-sm text-[#a2aab7]">Create the first post for your school community.</div>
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
          const comments = post.commentCount ?? 0;
          const likes = post.likeCount ?? 0;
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
                  <div>
                    <div className="text-sm font-semibold text-white">{author.displayName || "Vibe user"}</div>
                    <div className="text-[11px] text-[#9aa4b4]">@{author.username || post.authorUsername || "user"}</div>
                  </div>
                </div>
                <div className="text-[11px] text-[#7e8797]">{dayLabel(post.createdAt)}</div>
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
                </div>

                {commentOpen[post.id] && (
                  <div className="mt-4 rounded-2xl border border-white/10 bg-[#171b23] p-3">
                    <div className="flex gap-2">
                      <input
                        value={commentDrafts[post.id] ?? ""}
                        onChange={(event) => setCommentDrafts((current) => ({ ...current, [post.id]: event.target.value }))}
                        placeholder="Write a comment..."
                        className="flex-1 rounded-full border border-white/10 bg-[#0f141b] px-3 py-2 text-sm text-white placeholder:text-[#8d95a8] outline-none"
                      />
                      <button onClick={() => handleComment(post.id)} className="rounded-full bg-[#7c5cff] px-3 py-2 text-sm font-semibold text-white">
                        Send
                      </button>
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
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-full bg-cover bg-center ring-2 ring-white/10" style={avatarStyle(person.avatarUrl ?? null, "linear-gradient(135deg,#d1d5db,#7c5cff)")} />
                  <div>
                    <div className="font-semibold text-white">{person.displayName || person.username || "Student"}</div>
                    <div className="text-xs text-[#9aa4b4]">@{person.username || "student"}</div>
                  </div>
                </div>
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
              </div>
            );
          })}
      </div>
    </div>
  );

  const renderCommunities = () => (
    <div className="mx-auto max-w-5xl space-y-5 pb-20">
      <div className="rounded-[28px] border border-white/10 bg-[#101319] p-4 shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
        <div className="mb-3 text-xl font-bold text-white">Communities</div>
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
            <div key={community.id} className="rounded-[28px] border border-white/10 bg-[#101319] p-4 shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
              <div className="text-xl font-bold text-white">{community.name || "Community"}</div>
              <div className="mt-2 text-sm text-[#d8deee]">{community.description || "No description provided."}</div>
              <div className="mt-3 text-xs uppercase tracking-[0.14em] text-[#7c5cff]">{community.privacy || "public"}</div>
              <button onClick={() => handleJoinCommunity(community.id, false)} className="mt-4 w-full rounded-full border border-white/10 bg-white/5 px-3 py-2 text-sm font-semibold text-white transition hover:bg-white/8">
                Join
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderMessages = () => (
    <div className="mx-auto max-w-5xl pb-20">
      <div className="grid gap-4 md:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="rounded-[28px] border border-white/10 bg-[#101319] p-3 shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
          {conversations.length === 0 ? (
            <div className="p-4 text-sm text-[#9aa4b4]">No conversations yet.</div>
          ) : (
            conversations.map((conversation) => {
              const otherId = conversation.participantIds.find((id) => id !== user.uid) ?? user.uid;
              const otherProfile = profiles[otherId] ?? { username: "student", displayName: "Student" };

              return (
                <button
                  key={conversation.id}
                  onClick={() => setSelectedConversationId(conversation.id)}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left ${selectedConversationId === conversation.id ? "bg-white/5" : "hover:bg-white/4"}`}
                >
                  <div className="h-10 w-10 rounded-full bg-cover bg-center ring-2 ring-white/10" style={avatarStyle(otherProfile.avatarUrl ?? null, "linear-gradient(135deg,#d1d5db,#7c5cff)")} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-white">{otherProfile.displayName || otherProfile.username || "Student"}</div>
                    <div className="truncate text-[11px] text-[#93a0b3]">{conversation.lastMessage || "No messages yet"}</div>
                  </div>
                </button>
              );
            })
          )}
        </aside>

        <div className="rounded-[28px] border border-white/10 bg-[#101319] p-4 shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
          {selectedConversation ? (
            <>
              <div className="mb-4 border-b border-white/10 pb-3 text-sm font-semibold text-white">
                {(() => {
                  const otherId = selectedConversation.participantIds.find((id) => id !== user.uid) ?? user.uid;
                  const other = profiles[otherId] ?? { displayName: "Student", username: "student" };
                  return other.displayName || other.username || "Student";
                })()}
              </div>

              <div className="space-y-3">
                {messages.length === 0 ? (
                  <div className="py-10 text-center text-sm text-[#9aa4b4]">Start the conversation.</div>
                ) : (
                  messages.map((message) => (
                    <div key={message.id} className={`flex ${message.senderId === user.uid ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${message.senderId === user.uid ? "bg-[#7c5cff] text-white" : "bg-white/5 text-[#edf3ff]"}`}>
                        {message.text}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="mt-4 flex gap-2">
                <input
                  value={messageDraft}
                  onChange={(event) => setMessageDraft(event.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 rounded-full border border-white/10 bg-[#171b23] px-4 py-2.5 text-sm text-white placeholder:text-[#8d95a8] outline-none"
                />
                <button onClick={handleSendMessage} className="rounded-full bg-[#7c5cff] px-4 py-2.5 text-sm font-semibold text-white">
                  Send
                </button>
              </div>
            </>
          ) : (
            <div className="flex h-full min-h-[300px] items-center justify-center text-sm text-[#9aa4b4]">Pick a conversation.</div>
          )}
        </div>
      </div>
    </div>
  );

  const renderNotifications = () => (
    <div className="mx-auto max-w-3xl space-y-3 pb-20">
      {notifications.length === 0 ? (
        <div className="rounded-[28px] border border-white/10 bg-[#101319] p-10 text-center text-sm text-[#9aa4b4] shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
          No notifications yet.
        </div>
      ) : (
        notifications.map((notification) => {
          const actor = profiles[notification.actorId ?? ""] ?? { displayName: "Someone" };
          return (
            <div key={notification.id} className="rounded-[22px] border border-white/10 bg-[#101319] p-4 shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-cover bg-center ring-2 ring-white/10" style={avatarStyle(actor.avatarUrl ?? null, "linear-gradient(135deg,#d1d5db,#7c5cff)")} />
                  <div>
                    <div className="text-sm font-semibold text-white">{actor.displayName || "Someone"}</div>
                    <div className="text-xs text-[#93a0b3]">{notification.type || "activity"}</div>
                  </div>
                </div>
                <div className="text-[11px] text-[#7e8797]">{dayLabel(notification.createdAt)}</div>
              </div>
            </div>
          );
        })
      )}
    </div>
  );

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

            <div className="rounded-2xl bg-white/5 px-3 py-4 text-center">
              <div className="text-xl font-black text-white">
                —
              </div>
              <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7f899b]">
                Followers
              </div>
            </div>

            <div className="rounded-2xl bg-white/5 px-3 py-4 text-center">
              <div className="text-xl font-black text-white">
                —
              </div>
              <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7f899b]">
                Following
              </div>
            </div>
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
        <div className="text-xl font-bold text-white">Account</div>
        <div className="mt-4 space-y-3 text-sm text-[#dfe6f7]">
          <div className="rounded-2xl bg-white/5 p-3">Email: {user.email || "No email"}</div>
          <div className="rounded-2xl bg-white/5 p-3">Username: {activeProfile?.username || "Not set"}</div>
          <div className="rounded-2xl bg-white/5 p-3">School: {getSchoolName(activeProfile?.school) || "Not set"}</div>
        </div>
      </div>

      <button onClick={() => signOut(auth)} className="w-full rounded-full bg-[#7c5cff] px-4 py-3 text-sm font-semibold text-white">Sign out</button>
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
      case "settings":
        return renderSettings();
      case "create":
        return (
          <div className="mx-auto max-w-2xl pb-20">
            <div className="rounded-[28px] border border-white/10 bg-[#101319] p-5 shadow-[0_16px_40px_rgba(0,0,0,0.15)]">
              <div className="text-2xl font-bold text-white">Create post</div>
              <textarea
                value={createDraft}
                onChange={(event) => setCreateDraft(event.target.value)}
                placeholder="What&apos;s on your mind?"
                className="mt-4 min-h-[140px] w-full resize-none rounded-[24px] border border-white/10 bg-[#171b23] p-4 text-sm text-white placeholder:text-[#8d95a8] outline-none"
              />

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
  );
}
