"use client";

import { ChangeEvent, useEffect, useState } from "react";

type Community = {
  id: string;
  name: string;
  description: string;
  members: number;
  private: boolean;
  avatarUrl?: string;
};

type CommunityMessage = {
  id: string;
  username: string;
  text: string;
  imageUrl?: string;
  createdAt: string;
};

type CommunityPost = {
  id: string;
  username: string;
  displayName: string;
  caption: string;
  imageUrl?: string;
  createdAt: string;
  likes: number;
};

type CommunityPageProps = {
  community: Community | null;
  chatOpen: boolean;
  onBack: () => void;
  onOpenChat: () => void;
  onCloseChat: () => void;
  onUpdateCommunity: (community: Community) => void;
  darkMode: boolean;
};

function readStored<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;

  try {
    const value = window.localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStored<T>(key: string, value: T) {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage failures.
  }
}

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function CommunityPage({
  community,
  chatOpen,
  onBack,
  onOpenChat,
  onCloseChat,
  onUpdateCommunity,
  darkMode,
}: CommunityPageProps) {
  const [hydrated, setHydrated] = useState(false);
  const [joined, setJoined] = useState(false);
  const [memberCount, setMemberCount] = useState(community?.members ?? 0);

  const [messages, setMessages] = useState<CommunityMessage[]>([]);
  const [message, setMessage] = useState("");
  const [chatImageUrl, setChatImageUrl] = useState("");

  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [postText, setPostText] = useState("");
  const [postImageUrl, setPostImageUrl] = useState("");
  const [likedPosts, setLikedPosts] = useState<string[]>([]);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftDescription, setDraftDescription] = useState("");
  const [draftPrivate, setDraftPrivate] = useState(false);
  const [draftAvatarUrl, setDraftAvatarUrl] = useState("");

  useEffect(() => {
    if (!community) {
      // This is a browser hydration reset for a client-only community view.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHydrated(false);
      return;
    }

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHydrated(false);

    const joinedCommunities = readStored<string[]>(
      "vibe-joined-communities",
      [],
    );

    setJoined(joinedCommunities.includes(community.id));
    setMemberCount(community.members);

    setMessages(
      readStored<CommunityMessage[]>(
        `vibe-community-chat-${community.id}`,
        [],
      ),
    );

    setPosts(
      readStored<CommunityPost[]>(
        `vibe-community-posts-${community.id}`,
        [],
      ),
    );

    setLikedPosts(
      readStored<string[]>(
        `vibe-community-liked-posts-${community.id}`,
        [],
      ),
    );

    setDraftName(community.name);
    setDraftDescription(community.description);
    setDraftPrivate(community.private);
    setDraftAvatarUrl(community.avatarUrl ?? "");

    setHydrated(true);
  }, [community]);

  useEffect(() => {
    if (!community || !hydrated) return;

    writeStored(
      `vibe-community-chat-${community.id}`,
      messages,
    );
  }, [community, messages, hydrated]);

  useEffect(() => {
    if (!community || !hydrated) return;

    writeStored(
      `vibe-community-posts-${community.id}`,
      posts,
    );
  }, [community, posts, hydrated]);

  useEffect(() => {
    if (!community || !hydrated) return;

    writeStored(
      `vibe-community-liked-posts-${community.id}`,
      likedPosts,
    );
  }, [community, likedPosts, hydrated]);

  function handleImage(
    event: ChangeEvent<HTMLInputElement>,
    setUrl: (value: string) => void,
  ) {
    const file = event.target.files?.[0];
    if (!file || !file.type.startsWith("image/")) return;

    const reader = new FileReader();

    reader.onload = () => {
      setUrl(String(reader.result || ""));
    };

    reader.readAsDataURL(file);
  }

  function toggleJoin() {
    if (!community) return;

    const current = readStored<string[]>(
      "vibe-joined-communities",
      [],
    );

    const alreadyJoined = current.includes(community.id);
    const next = alreadyJoined
      ? current.filter((id) => id !== community.id)
      : [...current, community.id];

    writeStored("vibe-joined-communities", next);
    setJoined(!alreadyJoined);
    setMemberCount((count) =>
      Math.max(0, count + (alreadyJoined ? -1 : 1)),
    );
  }

  function createCommunityPost() {
    if (!community) return;

    const trimmed = postText.trim();
    if (!trimmed && !postImageUrl) return;

    const post: CommunityPost = {
      id: makeId("community-post"),
      username: "mason",
      displayName: "Mason",
      caption: trimmed,
      imageUrl: postImageUrl || undefined,
      createdAt: new Date().toISOString(),
      likes: 0,
    };

    setPosts((current) => [post, ...current]);
    setPostText("");
    setPostImageUrl("");
  }

  function togglePostLike(postId: string) {
    const wasLiked = likedPosts.includes(postId);

    setLikedPosts((current) =>
      wasLiked
        ? current.filter((id) => id !== postId)
        : [...current, postId],
    );

    setPosts((current) =>
      current.map((post) =>
        post.id === postId
          ? {
              ...post,
              likes: Math.max(
                0,
                post.likes + (wasLiked ? -1 : 1),
              ),
            }
          : post,
      ),
    );
  }

  function sendMessage() {
    if (!community) return;

    const trimmed = message.trim();
    if (!trimmed && !chatImageUrl) return;

    const nextMessage: CommunityMessage = {
      id: makeId("community-message"),
      username: "mason",
      text: trimmed,
      imageUrl: chatImageUrl || undefined,
      createdAt: new Date().toISOString(),
    };

    setMessages((current) => [...current, nextMessage]);
    setMessage("");
    setChatImageUrl("");
  }

  function saveCommunitySettings() {
    if (!community || !draftName.trim()) return;

    const updated: Community = {
      ...community,
      name: draftName.trim(),
      description: draftDescription.trim(),
      private: draftPrivate,
      avatarUrl: draftAvatarUrl || undefined,
    };

    onUpdateCommunity(updated);
    setMemberCount(updated.members);
    setSettingsOpen(false);
  }

  if (!community) {
    return (
      <div className="p-4">
        <div
          className={`rounded-3xl border p-8 text-center ${
            darkMode
              ? "border-white/[.08] bg-neutral-900"
              : "border-black/[.06] bg-white"
          }`}
        >
          <h2 className="font-semibold">Community not found</h2>
          <p className="mt-1 text-sm text-neutral-500">
            Go back to Discover and choose a community.
          </p>
          <button
            onClick={onBack}
            className="mt-5 rounded-full bg-black px-5 py-3 text-sm font-semibold text-white"
          >
            Back to Discover
          </button>
        </div>
      </div>
    );
  }

  if (chatOpen) {
    return (
      <div className="mx-auto max-w-2xl p-4">
        <button
          onClick={onCloseChat}
          className="mb-4 text-sm font-semibold"
        >
          ← Back to community
        </button>

        <div
          className={`flex min-h-[calc(100vh-130px)] flex-col overflow-hidden rounded-3xl border ${
            darkMode
              ? "border-white/[.08] bg-neutral-900"
              : "border-black/[.06] bg-white"
          }`}
        >
          <div
            className={`flex items-center gap-3 border-b p-4 ${
              darkMode
                ? "border-white/[.08]"
                : "border-black/[.06]"
            }`}
          >
            <CommunityAvatar community={community} />
            <div>
              <div className="font-semibold">{community.name}</div>
              <div className="text-xs text-neutral-500">
                {memberCount} members · Community chat
              </div>
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.length === 0 ? (
              <div className="flex min-h-72 items-center justify-center text-center">
                <div>
                  <div className="font-semibold">No messages yet</div>
                  <div className="mt-1 text-sm text-neutral-500">
                    Be the first to say something.
                  </div>
                </div>
              </div>
            ) : (
              messages.map((item) => (
                <div key={item.id} className="flex gap-3">
                  <AvatarLetter letter={item.username[0] || "U"} />
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                      darkMode ? "bg-neutral-800" : "bg-neutral-100"
                    }`}
                  >
                    <div className="text-xs font-semibold">@{item.username}</div>
                    {item.text && (
                      <div className="mt-1 text-sm">{item.text}</div>
                    )}
                    {item.imageUrl && (
                      <img
                        src={item.imageUrl}
                        alt=""
                        className="mt-2 max-h-72 rounded-2xl object-cover"
                      />
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div
            className={`border-t p-4 ${
              darkMode
                ? "border-white/[.08]"
                : "border-black/[.06]"
            }`}
          >
            {chatImageUrl && (
              <div className="mb-3 relative w-fit">
                <img
                  src={chatImageUrl}
                  alt=""
                  className="h-24 w-24 rounded-2xl object-cover"
                />
                <button
                  onClick={() => setChatImageUrl("")}
                  className="absolute -right-2 -top-2 rounded-full bg-black px-2 py-1 text-xs text-white"
                >
                  ✕
                </button>
              </div>
            )}

            <div className="flex gap-2">
              <label className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-neutral-100 text-lg dark:bg-neutral-800">
                ＋
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) =>
                    handleImage(event, setChatImageUrl)
                  }
                />
              </label>

              <input
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") sendMessage();
                }}
                placeholder="Message the community..."
                className={`flex-1 rounded-full px-4 py-3 text-sm outline-none ${
                  darkMode
                    ? "bg-neutral-800 text-white placeholder:text-neutral-500"
                    : "bg-neutral-100"
                }`}
              />

              <button
                onClick={sendMessage}
                disabled={!message.trim() && !chatImageUrl}
                className="rounded-full bg-black px-5 py-3 text-sm font-semibold text-white disabled:opacity-40"
              >
                Send
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4">
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="text-sm font-semibold">
          ← Discover
        </button>

        <button
          onClick={() => setSettingsOpen(true)}
          className="rounded-full border px-4 py-2 text-sm font-semibold"
        >
          ⚙ Community settings
        </button>
      </div>

      <section
        className={`overflow-hidden rounded-3xl border ${
          darkMode
            ? "border-white/[.08] bg-neutral-900"
            : "border-black/[.06] bg-white"
        }`}
      >
        <div className="h-40 bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500" />

        <div className="relative px-5 pb-6">
          <div className="-mt-12">
            <div
              className={`w-fit rounded-full p-1 ${
                darkMode ? "bg-neutral-900" : "bg-white"
              }`}
            >
              <CommunityAvatar community={community} extraLarge />
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2">
            <h1 className="text-2xl font-bold">{community.name}</h1>
            {community.private && <span title="Private community">🔒</span>}
          </div>

          <p className="mt-2 text-sm leading-6 text-neutral-500">
            {community.description || "No description yet."}
          </p>

          <div className="mt-3 text-xs text-neutral-500">
            {memberCount} {memberCount === 1 ? "member" : "members"} · {community.private ? "Private" : "Public"}
          </div>

          <div className="mt-5 grid gap-2 sm:grid-cols-2">
            <button
              onClick={toggleJoin}
              className={`rounded-full py-3 text-sm font-semibold ${
                joined
                  ? darkMode
                    ? "bg-neutral-800"
                    : "bg-neutral-100"
                  : "bg-black text-white"
              }`}
            >
              {joined ? "Leave community" : "Join community"}
            </button>

            <button
              onClick={onOpenChat}
              disabled={!joined}
              className="rounded-full border py-3 text-sm font-semibold disabled:opacity-40"
            >
              💬 Community chat
            </button>
          </div>
        </div>
      </section>

      <section
        className={`rounded-3xl border p-5 ${
          darkMode
            ? "border-white/[.08] bg-neutral-900"
            : "border-black/[.06] bg-white"
        }`}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Community posts</h2>
          <span className="text-xs text-neutral-500">{posts.length}</span>
        </div>

        <label className="mt-4 flex cursor-pointer items-center justify-center rounded-2xl border-2 border-dashed p-5 text-sm font-semibold">
          {postImageUrl ? "Photo selected" : "＋ Add a photo"}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => handleImage(event, setPostImageUrl)}
          />
        </label>

        {postImageUrl && (
          <div className="relative mt-3 w-fit">
            <img
              src={postImageUrl}
              alt=""
              className="max-h-72 rounded-2xl object-cover"
            />
            <button
              onClick={() => setPostImageUrl("")}
              className="absolute -right-2 -top-2 rounded-full bg-black px-2 py-1 text-xs text-white"
            >
              ✕
            </button>
          </div>
        )}

        <textarea
          value={postText}
          onChange={(event) => setPostText(event.target.value)}
          placeholder="Post something to this community..."
          className={`mt-3 min-h-28 w-full rounded-2xl p-4 text-sm outline-none ${
            darkMode ? "bg-neutral-800 text-white" : "bg-neutral-100"
          }`}
        />

        <button
          onClick={createCommunityPost}
          disabled={!postText.trim() && !postImageUrl}
          className="mt-3 w-full rounded-full bg-black py-3 text-sm font-semibold text-white disabled:opacity-40"
        >
          Post to community
        </button>

        <div className="mt-5 space-y-3">
          {posts.length === 0 ? (
            <div
              className={`rounded-2xl p-8 text-center ${
                darkMode ? "bg-neutral-800" : "bg-neutral-50"
              }`}
            >
              <div className="font-semibold">No community posts yet</div>
              <div className="mt-1 text-sm text-neutral-500">
                Be the first to post here.
              </div>
            </div>
          ) : (
            posts.map((post) => {
              const liked = likedPosts.includes(post.id);

              return (
                <article
                  key={post.id}
                  className={`rounded-2xl border p-4 ${
                    darkMode
                      ? "border-white/[.08]"
                      : "border-black/[.06]"
                  }`}
                >
                  <div className="text-sm font-semibold">{post.displayName}</div>
                  <div className="text-xs text-neutral-500">
                    @{post.username} · {formatDate(post.createdAt)}
                  </div>

                  {post.caption && (
                    <p className="mt-3 text-base leading-6">{post.caption}</p>
                  )}

                  {post.imageUrl && (
                    <img
                      src={post.imageUrl}
                      alt=""
                      className="mt-3 max-h-96 w-full rounded-2xl object-cover"
                    />
                  )}

                  <button
                    onClick={() => togglePostLike(post.id)}
                    className="mt-3 text-sm font-semibold"
                  >
                    {liked ? "♥" : "♡"} {post.likes}
                  </button>
                </article>
              );
            })
          )}
        </div>
      </section>

      {settingsOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className={`w-full max-w-lg rounded-3xl p-5 shadow-2xl ${
              darkMode ? "bg-neutral-900 text-white" : "bg-white text-black"
            }`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">Community settings</h2>
              <button onClick={() => setSettingsOpen(false)}>✕</button>
            </div>

            <label className="mt-5 flex cursor-pointer items-center gap-3">
              <CommunityAvatar
                community={{
                  ...community,
                  avatarUrl: draftAvatarUrl || undefined,
                }}
                extraLarge
              />
              <span className="text-sm font-semibold">Change community picture</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => handleImage(event, setDraftAvatarUrl)}
              />
            </label>

            <input
              value={draftName}
              onChange={(event) => setDraftName(event.target.value)}
              placeholder="Community name"
              className={`mt-5 w-full rounded-2xl px-4 py-3 text-sm outline-none ${
                darkMode ? "bg-neutral-800" : "bg-neutral-100"
              }`}
            />

            <textarea
              value={draftDescription}
              onChange={(event) => setDraftDescription(event.target.value)}
              placeholder="Description"
              className={`mt-3 min-h-28 w-full rounded-2xl p-4 text-sm outline-none ${
                darkMode ? "bg-neutral-800" : "bg-neutral-100"
              }`}
            />

            <label className="mt-3 flex items-center justify-between rounded-2xl bg-neutral-100 p-4 dark:bg-neutral-800">
              <div>
                <div className="font-semibold">Private community</div>
                <div className="text-xs text-neutral-500">Members need approval.</div>
              </div>
              <input
                type="checkbox"
                checked={draftPrivate}
                onChange={(event) => setDraftPrivate(event.target.checked)}
                className="h-5 w-5"
              />
            </label>

            <button
              onClick={saveCommunitySettings}
              disabled={!draftName.trim()}
              className="mt-4 w-full rounded-full bg-black py-3 text-sm font-semibold text-white disabled:opacity-40"
            >
              Save community settings
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

function CommunityAvatar({
  community,
  extraLarge = false,
}: {
  community: Community;
  extraLarge?: boolean;
}) {
  const size = extraLarge
    ? "h-24 w-24 text-3xl"
    : "h-10 w-10 text-sm";

  if (community.avatarUrl) {
    return (
      <div
        className={`overflow-hidden rounded-full bg-neutral-200 ${size}`}
      >
        <img
          src={community.avatarUrl}
          alt=""
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 via-purple-500 to-pink-500 font-bold text-white ${size}`}
    >
      {community.name[0]?.toUpperCase() || "C"}
    </div>
  );
}

function AvatarLetter({ letter }: { letter: string }) {
  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 via-purple-500 to-blue-500 text-xs font-bold text-white">
      {letter.toUpperCase()}
    </div>
  );
}
