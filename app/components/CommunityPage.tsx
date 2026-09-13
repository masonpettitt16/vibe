"use client";

import { useEffect, useMemo, useState } from "react";
import type { User } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "../../lib/firebase";
import {
  deleteCommunity,
  uploadCommunityMedia,
  updateCommunity,
} from "../../lib/social";

type Community = {
  id: string;
  name?: string;
  description?: string;
  ownerId?: string;
  memberCount?: number;
  privacy?: "public" | "private";
  moderatorIds?: string[];
};

type CommunityMember = {
  id: string;
  userId: string;
  role?: string;
};

type CommunityPost = {
  id: string;
  communityId: string;
  authorId: string;
  authorUsername?: string;
  authorName?: string;
  caption?: string;
  imageUrl?: string | null;
  videoUrl?: string | null;
  mediaType?: "image" | "video" | null;
  likeCount?: number;
  createdAt?: { seconds?: number } | null;
};

type CommunityMessage = {
  id: string;
  communityId: string;
  senderId: string;
  senderUsername?: string;
  senderName?: string;
  text?: string;
  imageUrl?: string | null;
  createdAt?: { seconds?: number } | null;
};

type UserProfile = {
  username?: string;
  displayName?: string;
};

type CommunityPageProps = {
  community: Community;
  user: User;
  chatOpen: boolean;
  onBack: () => void;
  onOpenChat: () => void;
  onCloseChat: () => void;
  onUpdateCommunity: (community: Community) => void;
};

const memberKey = (communityId: string, userId: string) => `${communityId}__${userId}`;

function dateLabel(value?: { seconds?: number } | null) {
  if (!value?.seconds) return "just now";
  return new Date(value.seconds * 1000).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

export default function CommunityPage({
  community,
  user,
  chatOpen,
  onBack,
  onOpenChat,
  onCloseChat,
  onUpdateCommunity,
}: CommunityPageProps) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [members, setMembers] = useState<CommunityMember[]>([]);
  const [joined, setJoined] = useState(false);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [messages, setMessages] = useState<CommunityMessage[]>([]);
  const [likedPostIds, setLikedPostIds] = useState<string[]>([]);
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});
  const [postText, setPostText] = useState("");
  const [postFile, setPostFile] = useState<File | null>(null);
  const [postPreview, setPostPreview] = useState<string | null>(null);
  const [messageText, setMessageText] = useState("");
  const [messageFile, setMessageFile] = useState<File | null>(null);
  const [messagePreview, setMessagePreview] = useState<string | null>(null);
  const [savingPost, setSavingPost] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [communityError, setCommunityError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftName, setDraftName] = useState(community.name ?? "");
  const [draftDescription, setDraftDescription] = useState(community.description ?? "");
  const [draftPrivacy, setDraftPrivacy] = useState<"public" | "private">(community.privacy ?? "public");

  const isModerator = community.ownerId === user.uid || Boolean(community.moderatorIds?.includes(user.uid));

  useEffect(() => {
    setDraftName(community.name ?? "");
    setDraftDescription(community.description ?? "");
    setDraftPrivacy(community.privacy ?? "public");
    setCommunityError(null);
  }, [community.id, community.name, community.description]);

  useEffect(() => {
    const unsubscribe = onSnapshot(doc(db, "users", user.uid), (snapshot) => {
      setProfile(snapshot.exists() ? snapshot.data() as UserProfile : null);
    });
    return () => unsubscribe();
  }, [user.uid]);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      query(collection(db, "communityMembers"), where("communityId", "==", community.id)),
      (snapshot) => {
        const next = snapshot.docs.map((item) => ({
          id: item.id,
          ...(item.data() as Omit<CommunityMember, "id">),
        }));
        setMembers(next);
        setJoined(next.some((item) => item.userId === user.uid));
      },
      (error) => setCommunityError(error.message),
    );
    return () => unsubscribe();
  }, [community.id, user.uid]);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      query(collection(db, "communityPosts"), where("communityId", "==", community.id)),
      (snapshot) => {
        const next = snapshot.docs.map((item) => ({
          id: item.id,
          ...(item.data() as Omit<CommunityPost, "id">),
        }));
        next.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
        setPosts(next);
      },
      (error) => setCommunityError(error.message),
    );
    return () => unsubscribe();
  }, [community.id]);

  useEffect(() => {
    if (!joined) {
      setMessages([]);
      return;
    }

    const unsubscribe = onSnapshot(
      query(collection(db, "communityMessages"), where("communityId", "==", community.id)),
      (snapshot) => {
        const next = snapshot.docs.map((item) => ({
          id: item.id,
          ...(item.data() as Omit<CommunityMessage, "id">),
        }));
        next.sort((a, b) => (a.createdAt?.seconds ?? 0) - (b.createdAt?.seconds ?? 0));
        setMessages(next);
      },
      (error) => setCommunityError(error.message),
    );
    return () => unsubscribe();
  }, [community.id, joined]);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      query(collection(db, "communityPostLikes"), where("communityId", "==", community.id)),
      (snapshot) => {
        const counts: Record<string, number> = {};
        const mine: string[] = [];
        snapshot.docs.forEach((item) => {
          const data = item.data();
          const postId = String(data.postId ?? "");
          if (!postId) return;
          counts[postId] = (counts[postId] ?? 0) + 1;
          if (data.userId === user.uid) mine.push(postId);
        });
        setLikeCounts(counts);
        setLikedPostIds(mine);
      },
      (error) => setCommunityError(error.message),
    );
    return () => unsubscribe();
  }, [community.id, user.uid]);

  const memberCount = members.length;
  const canInteract = joined;

  const memberLabel = useMemo(
    () => `${memberCount} ${memberCount === 1 ? "member" : "members"}`,
    [memberCount],
  );

  async function toggleJoin() {
    setCommunityError(null);
    const ref = doc(db, "communityMembers", memberKey(community.id, user.uid));
    try {
      if (joined) {
        await deleteDoc(ref);
        setJoined(false);
      } else {
        await setDoc(ref, {
          communityId: community.id,
          userId: user.uid,
          role: "member",
          createdAt: new Date(),
        });
        setJoined(true);
      }
    } catch (error) {
      console.error("Community membership failed", error);
      setCommunityError("Could not update your membership right now.");
    }
  }

  async function createPost() {
    if (!canInteract || (!postText.trim() && !postFile)) return;
    setSavingPost(true);
    setCommunityError(null);
    try {
      let imageUrl: string | null = null;
      let videoUrl: string | null = null;
      let mediaType: "image" | "video" | null = null;

      if (postFile) {
        const upload = await uploadCommunityMedia(user.uid, community.id, postFile);
        mediaType = upload.mediaType;
        if (upload.mediaType === "image") imageUrl = upload.url;
        else videoUrl = upload.url;
      }

      await addDoc(collection(db, "communityPosts"), {
        communityId: community.id,
        authorId: user.uid,
        authorUsername: profile?.username ?? user.email?.split("@")[0] ?? "user",
        authorName: profile?.displayName ?? user.displayName ?? "Vibe user",
        caption: postText.trim(),
        imageUrl,
        videoUrl,
        mediaType,
        likeCount: 0,
        createdAt: new Date(),
      });

      setPostText("");
      setPostFile(null);
      setPostPreview(null);
    } catch (error) {
      console.error("Community post failed", error);
      setCommunityError("Could not post to this community right now.");
    } finally {
      setSavingPost(false);
    }
  }

  async function sendMessage() {
    if (!canInteract || (!messageText.trim() && !messageFile)) return;
    setSendingMessage(true);
    setCommunityError(null);
    try {
      let imageUrl: string | null = null;
      if (messageFile) {
        const upload = await uploadCommunityMedia(user.uid, community.id, messageFile);
        imageUrl = upload.url;
      }

      await addDoc(collection(db, "communityMessages"), {
        communityId: community.id,
        senderId: user.uid,
        senderUsername: profile?.username ?? user.email?.split("@")[0] ?? "user",
        senderName: profile?.displayName ?? user.displayName ?? "Vibe user",
        text: messageText.trim(),
        imageUrl,
        createdAt: new Date(),
      });

      setMessageText("");
      setMessageFile(null);
      setMessagePreview(null);
    } catch (error) {
      console.error("Community message failed", error);
      setCommunityError("Could not send that message right now.");
    } finally {
      setSendingMessage(false);
    }
  }

  async function toggleLike(post: CommunityPost) {
    if (!canInteract) return;
    const likeId = `${post.id}__${user.uid}`;
    const ref = doc(db, "communityPostLikes", likeId);
    try {
      if (likedPostIds.includes(post.id)) {
        await deleteDoc(ref);
      } else {
        await setDoc(ref, {
          postId: post.id,
          communityId: community.id,
          userId: user.uid,
          createdAt: new Date(),
        });
      }
    } catch (error) {
      console.error("Community like failed", error);
      setCommunityError("Could not update that like right now.");
    }
  }

  async function handleDeleteCommunity() {
    if (community.ownerId !== user.uid) return;
    const confirmed = window.confirm(
      `Delete “${community.name || "this community"}”? This cannot be undone.`,
    );
    if (!confirmed) return;

    try {
      await deleteCommunity(community.id, user.uid);
      setSettingsOpen(false);
      onBack();
    } catch (error) {
      console.error("Community deletion failed", error);
      setCommunityError("Could not delete this community right now.");
    }
  }

  async function saveSettings() {
    if (!isModerator || !draftName.trim()) return;
    try {
      await updateCommunity(community.id, {
        name: draftName.trim(),
        description: draftDescription.trim(),
        privacy: draftPrivacy,
      });
      onUpdateCommunity({
        ...community,
        name: draftName.trim(),
        description: draftDescription.trim(),
        privacy: draftPrivacy,
      });
      setSettingsOpen(false);
    } catch (error) {
      console.error("Community settings failed", error);
      setCommunityError("Could not save community settings right now.");
    }
  }

  function chooseFile(file: File | null, setFile: (value: File | null) => void, setPreview: (value: string | null) => void) {
    if (!file) return;
    if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) return;
    setFile(file);
    setPreview(URL.createObjectURL(file));
  }

  if (chatOpen) {
    return (
      <div className="mx-auto max-w-3xl pb-20">
        <button onClick={onCloseChat} className="mb-4 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white">← Community</button>
        <div className="overflow-hidden rounded-[28px] border border-white/10 bg-[#101319]">
          <div className="border-b border-white/10 p-5">
            <h1 className="text-xl font-bold text-white">{community.name}</h1>
            <p className="mt-1 text-sm text-[#8993a6]">{memberLabel} · Community chat</p>
          </div>
          <div className="min-h-[420px] space-y-3 overflow-y-auto p-5">
            {messages.length === 0 ? (
              <div className="flex min-h-[360px] items-center justify-center text-center text-sm text-[#8993a6]">No messages yet. Be the first to say something.</div>
            ) : messages.map((item) => (
              <div key={item.id} className={`flex ${item.senderId === user.uid ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[80%] rounded-2xl px-4 py-3 ${item.senderId === user.uid ? "bg-[#7c5cff] text-white" : "bg-white/5 text-[#edf3ff]"}`}>
                  <div className="text-[11px] font-semibold opacity-70">@{item.senderUsername || "user"}</div>
                  {item.text && <div className="mt-1 text-sm leading-6">{item.text}</div>}
                  {item.imageUrl && <img src={item.imageUrl} alt="" className="mt-2 max-h-72 rounded-2xl object-cover" />}
                  <div className="mt-1 text-[10px] opacity-50">{dateLabel(item.createdAt)}</div>
                </div>
              </div>
            ))}
          </div>
          {communityError && <div className="mx-5 mb-3 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{communityError}</div>}
          <div className="border-t border-white/10 p-4">
            {messagePreview && <img src={messagePreview} alt="" className="mb-3 h-24 rounded-2xl object-cover" />}
            <div className="flex gap-2">
              <label className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/5 text-lg text-white">＋<input type="file" accept="image/*,video/*" className="hidden" onChange={(event) => chooseFile(event.target.files?.[0] ?? null, setMessageFile, setMessagePreview)} /></label>
              <input value={messageText} onChange={(event) => setMessageText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendMessage(); } }} disabled={!canInteract || sendingMessage} placeholder={canInteract ? "Message the community..." : "Join the community to chat"} className="min-w-0 flex-1 rounded-full border border-white/10 bg-[#171b23] px-4 py-3 text-sm text-white outline-none placeholder:text-[#7f899b]" />
              <button onClick={() => void sendMessage()} disabled={!canInteract || sendingMessage || (!messageText.trim() && !messageFile)} className="rounded-full bg-[#7c5cff] px-5 py-3 text-sm font-semibold text-white disabled:opacity-40">{sendingMessage ? "Sending..." : "Send"}</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-20">
      <div className="flex items-center justify-between gap-3">
        <button onClick={onBack} className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white">← Communities</button>
        {isModerator && <button onClick={() => setSettingsOpen(true)} className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white">⚙ Settings</button>}
      </div>

      <section className="overflow-hidden rounded-[28px] border border-white/10 bg-[#101319]">
        <div className="h-40 bg-gradient-to-br from-[#171a24] via-[#34285d] to-[#101319]" />
        <div className="px-5 pb-6">
          <div className="-mt-10 flex items-end justify-between gap-4">
            <div className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-[#101319] bg-[#7c5cff] text-2xl font-black text-white">{community.name?.[0]?.toUpperCase() ?? "C"}</div>
            <button onClick={() => void toggleJoin()} className={`rounded-full px-5 py-2.5 text-sm font-semibold ${joined ? "border border-white/10 bg-white/5 text-white" : "bg-[#7c5cff] text-white"}`}>{joined ? "Leave community" : "Join community"}</button>
          </div>
          <h1 className="mt-4 text-2xl font-black text-white">{community.name || "Community"}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#cbd3e2]">{community.description || "No description yet."}</p>
          <div className="mt-3 text-xs text-[#8993a6]">{memberLabel} · {community.privacy || "public"}</div>
          {communityError && <div className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{communityError}</div>}
          <button onClick={onOpenChat} disabled={!canInteract} className="mt-5 w-full rounded-full border border-white/10 bg-white/5 py-3 text-sm font-semibold text-white disabled:opacity-40">💬 Open community chat</button>
        </div>
      </section>

      <section className="rounded-[28px] border border-white/10 bg-[#101319] p-5">
        <div className="flex items-center justify-between"><h2 className="text-lg font-bold text-white">Community posts</h2><span className="text-xs text-[#8993a6]">{posts.length}</span></div>
        <textarea value={postText} onChange={(event) => setPostText(event.target.value)} disabled={!canInteract || savingPost} placeholder={canInteract ? "Post something to this community..." : "Join the community to post"} className="mt-4 min-h-28 w-full resize-none rounded-2xl border border-white/10 bg-[#171b23] p-4 text-sm text-white outline-none placeholder:text-[#7f899b]" />
        {postPreview && <div className="mt-3"><img src={postPreview} alt="Preview" className="max-h-72 rounded-2xl object-cover" /></div>}
        <div className="mt-3 flex gap-2">
          <label className="flex cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-semibold text-white">＋ Media<input type="file" accept="image/*,video/*" className="hidden" onChange={(event) => chooseFile(event.target.files?.[0] ?? null, setPostFile, setPostPreview)} /></label>
          <button onClick={() => void createPost()} disabled={!canInteract || savingPost || (!postText.trim() && !postFile)} className="flex-1 rounded-full bg-[#7c5cff] py-2.5 text-sm font-semibold text-white disabled:opacity-40">{savingPost ? "Posting..." : "Post to community"}</button>
        </div>

        <div className="mt-5 space-y-3">
          {posts.length === 0 ? <div className="rounded-2xl bg-white/5 p-8 text-center text-sm text-[#8993a6]">No community posts yet.</div> : posts.map((post) => {
            const liked = likedPostIds.includes(post.id);
            return <article key={post.id} className="rounded-2xl border border-white/10 bg-[#171b23] p-4">
              <div className="text-sm font-semibold text-white">{post.authorName || "Vibe user"}</div>
              <div className="text-xs text-[#8993a6]">@{post.authorUsername || "user"} · {dateLabel(post.createdAt)}</div>
              {post.caption && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[#e4e9f4]">{post.caption}</p>}
              {post.imageUrl && <img src={post.imageUrl} alt="Community post" className="mt-3 max-h-[520px] w-full rounded-2xl object-cover" />}
              {post.videoUrl && <video src={post.videoUrl} controls className="mt-3 max-h-[520px] w-full rounded-2xl bg-black" />}
              <button onClick={() => void toggleLike(post)} disabled={!canInteract} className="mt-3 rounded-full bg-white/5 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40">{liked ? "♥" : "♡"} {likeCounts[post.id] ?? 0}</button>
            </article>;
          })}
        </div>
      </section>

      {settingsOpen && isModerator && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => setSettingsOpen(false)}>
        <div className="w-full max-w-lg rounded-[28px] border border-white/10 bg-[#101319] p-5 text-white" onClick={(event) => event.stopPropagation()}>
          <div className="flex items-center justify-between"><h2 className="text-xl font-bold">Community settings</h2><button onClick={() => setSettingsOpen(false)}>✕</button></div>
          <input value={draftName} onChange={(event) => setDraftName(event.target.value)} placeholder="Community name" className="mt-5 w-full rounded-2xl border border-white/10 bg-[#171b23] px-4 py-3 text-sm outline-none" />
          <textarea value={draftDescription} onChange={(event) => setDraftDescription(event.target.value)} placeholder="Description" className="mt-3 min-h-28 w-full rounded-2xl border border-white/10 bg-[#171b23] p-4 text-sm outline-none" />

          <label className="mt-3 block text-sm font-semibold text-white">Privacy</label>
          <select
            value={draftPrivacy}
            onChange={(event) => setDraftPrivacy(event.target.value as "public" | "private")}
            className="mt-2 w-full rounded-2xl border border-white/10 bg-[#171b23] px-4 py-3 text-sm text-white outline-none"
          >
            <option value="public">Public — anyone can view posts</option>
            <option value="private">Private — only members can view posts and chat</option>
          </select>

          <button onClick={() => void saveSettings()} disabled={!draftName.trim()} className="mt-4 w-full rounded-full bg-[#7c5cff] py-3 text-sm font-semibold disabled:opacity-40">Save settings</button>
          {community.ownerId === user.uid && (
            <button
              type="button"
              onClick={() => void handleDeleteCommunity()}
              className="mt-3 w-full rounded-full border border-red-400/30 bg-red-500/10 py-3 text-sm font-semibold text-red-300 transition hover:bg-red-500/15"
            >
              Delete community
            </button>
          )}
        </div>
      </div>}
    </div>
  );
}
