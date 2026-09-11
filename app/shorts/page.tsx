"use client";

import { useState } from "react";

const videos = [
  {
    username: "ava",
    name: "Ava",
    caption: "late afternoon energy ✨",
    likes: 823,
    comments: 42,
    gradient: "from-blue-500 via-purple-500 to-pink-500",
    verified: true,
  },
  {
    username: "noah",
    name: "Noah",
    caption: "game day ⚽️",
    likes: 612,
    comments: 31,
    gradient: "from-indigo-500 via-blue-500 to-cyan-400",
    verified: false,
  },
  {
    username: "mia",
    name: "Mia",
    caption: "working on something new 👀",
    likes: 1402,
    comments: 76,
    gradient: "from-purple-500 via-pink-500 to-orange-400",
    verified: true,
  },
  {
    username: "liam",
    name: "Liam",
    caption: "late night edit 🎧",
    likes: 388,
    comments: 18,
    gradient: "from-teal-400 via-blue-500 to-indigo-600",
    verified: false,
  },
];

export default function ShortsPage() {
  return (
    <main className="min-h-screen bg-black text-white">
      <header className="sticky top-0 z-40 flex items-center justify-between bg-black/80 px-4 py-4 backdrop-blur-xl">
        <h1 className="text-2xl font-bold">Shorts</h1>

        <button className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/20">
          Following
        </button>
      </header>

      <div className="mx-auto max-w-2xl">
        {videos.map((video) => (
          <ShortVideo key={video.username} video={video} />
        ))}
      </div>
    </main>
  );
}

function ShortVideo({
  video,
}: {
  video: (typeof videos)[number];
}) {
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [playing, setPlaying] = useState(false);

  return (
    <article className="relative min-h-[calc(100vh-72px)] snap-start overflow-hidden">
      {/* Fake video area for now */}
      <button
        onClick={() => setPlaying(!playing)}
        className={`absolute inset-0 flex items-center justify-center bg-gradient-to-br ${video.gradient}`}
      >
        <span className="text-7xl transition-transform duration-200">
          {playing ? "❚❚" : "▶"}
        </span>
      </button>

      {/* Dark gradient over bottom */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/80 to-transparent" />

      {/* Creator / caption */}
      <div className="absolute bottom-6 left-4 right-20">
        <button className="flex items-center gap-2 text-left">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 via-purple-500 to-blue-500 font-bold">
            {video.name[0]}
          </div>

          <span className="font-semibold">
            @{video.username}
            {video.verified && (
              <span className="ml-1 text-blue-400">✓</span>
            )}
          </span>
        </button>

        <p className="mt-3 text-sm">{video.caption}</p>

        <p className="mt-2 text-xs text-white/60">
          Original sound · Vibe
        </p>
      </div>

      {/* Actions */}
      <div className="absolute bottom-7 right-4 flex flex-col items-center gap-5">
        <ActionButton
          icon={liked ? "♥" : "♡"}
          label={String(video.likes + (liked ? 1 : 0))}
          active={liked}
          onClick={() => setLiked(!liked)}
        />

        <ActionButton
          icon="◯"
          label={String(video.comments)}
        />

        <ActionButton icon="↗" label="Share" />

        <ActionButton
          icon={saved ? "🔖" : "⌑"}
          label=""
          onClick={() => setSaved(!saved)}
        />

        <button className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 via-purple-500 to-blue-500 text-xs font-bold">
          {video.name[0]}
        </button>
      </div>
    </article>
  );
}

function ActionButton({
  icon,
  label,
  active = false,
  onClick,
}: {
  icon: string;
  label: string;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col items-center gap-1 ${
        active ? "text-red-500" : "text-white"
      }`}
    >
      <span className="text-3xl leading-none">{icon}</span>

      {label && (
        <span className="text-xs font-semibold">{label}</span>
      )}
    </button>
  );
}