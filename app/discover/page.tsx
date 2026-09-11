"use client";

import { useMemo, useState } from "react";

type Community = {
  name: string;
  emoji: string;
  members: number;
  description: string;
};

const starterCommunities: Community[] = [
  {
    name: "Music",
    emoji: "🎧",
    members: 12400,
    description: "Share songs, playlists, artists and music recommendations.",
  },
  {
    name: "Gaming",
    emoji: "🎮",
    members: 18700,
    description: "Games, clips, teams, updates and gaming chat.",
  },
  {
    name: "School Life",
    emoji: "🎓",
    members: 9800,
    description: "School, studying, events and everyday life.",
  },
  {
    name: "Creative",
    emoji: "🎨",
    members: 7200,
    description: "Art, photography, edits, design and creative projects.",
  },
];

const people = [
  {
    username: "ava",
    name: "Ava",
    school: "Central Academy",
    verified: true,
    interests: "Music · Photography",
  },
  {
    username: "noah",
    name: "Noah",
    school: "Central High",
    verified: false,
    interests: "Football · Gaming",
  },
  {
    username: "mia",
    name: "Mia",
    school: "Northside School",
    verified: true,
    interests: "Design · Tech",
  },
  {
    username: "liam",
    name: "Liam",
    school: "Riverside College",
    verified: false,
    interests: "Video · Music",
  },
];

export default function DiscoverPage() {
  const [search, setSearch] = useState("");
  const [communities, setCommunities] = useState(starterCommunities);
  const [joined, setJoined] = useState<string[]>([]);
  const [following, setFollowing] = useState<string[]>([]);
  const [selectedCommunity, setSelectedCommunity] = useState<Community | null>(
    null,
  );
  const [showCreateCommunity, setShowCreateCommunity] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmoji, setNewEmoji] = useState("✨");
  const [newDescription, setNewDescription] = useState("");

  const filteredPeople = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return people;

    return people.filter((person) =>
      [person.username, person.name, person.school, person.interests]
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
  }, [search]);

  const filteredCommunities = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return communities;

    return communities.filter((community) =>
      [community.name, community.description]
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
  }, [search, communities]);

  const toggleJoin = (name: string) => {
    setJoined((current) =>
      current.includes(name)
        ? current.filter((item) => item !== name)
        : [...current, name],
    );
  };

  const createCommunity = () => {
    const name = newName.trim();

    if (!name) return;

    const community: Community = {
      name,
      emoji: newEmoji.trim() || "✨",
      members: 1,
      description:
        newDescription.trim() || "A new Vibe community created by you.",
    };

    setCommunities((current) => [community, ...current]);
    setJoined((current) => [...current, name]);
    setSelectedCommunity(community);
    setShowCreateCommunity(false);
    setNewName("");
    setNewEmoji("✨");
    setNewDescription("");
  };

  return (
    <main className="min-h-screen bg-neutral-50 pb-24 text-black">
      <header className="sticky top-0 z-40 border-b border-black/[.06] bg-white/90 px-4 py-4 backdrop-blur-xl">
        <div className="mx-auto max-w-5xl">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold">Discover</h1>
              <p className="mt-1 text-sm text-neutral-500">
                Find people, communities and things you’re into.
              </p>
            </div>

            <button
              onClick={() => setShowCreateCommunity(true)}
              className="shrink-0 rounded-full bg-black px-4 py-2.5 text-sm font-semibold text-white transition hover:scale-[1.02]"
            >
              + Create community
            </button>
          </div>

          <div className="mt-4 flex items-center gap-2 rounded-full bg-neutral-100 px-4 py-3">
            <span className="text-neutral-500">⌕</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search people, schools, interests, communities..."
              className="w-full bg-transparent text-sm outline-none"
            />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-8 p-4">
        {/* Communities */}
        <section>
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold">Communities</h2>
              <p className="mt-1 text-sm text-neutral-500">
                Join conversations around your interests.
              </p>
            </div>

            <div className="text-xs text-neutral-400">
              {communities.length} communities
            </div>
          </div>

          {filteredCommunities.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-black/10 bg-white p-8 text-center text-sm text-neutral-500">
              No communities found.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {filteredCommunities.map((community) => {
                const isJoined = joined.includes(community.name);

                return (
                  <div
                    key={community.name}
                    className="rounded-2xl border border-black/[.06] bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <button
                      onClick={() => setSelectedCommunity(community)}
                      className="w-full text-left"
                    >
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-neutral-100 text-2xl">
                        {community.emoji}
                      </div>

                      <h3 className="mt-4 font-semibold">{community.name}</h3>

                      <p className="mt-1 text-xs text-neutral-500">
                        {community.members.toLocaleString()} members
                      </p>

                      <p className="mt-2 line-clamp-2 text-xs leading-5 text-neutral-400">
                        {community.description}
                      </p>
                    </button>

                    <button
                      onClick={() => toggleJoin(community.name)}
                      className={`mt-4 w-full rounded-full py-2.5 text-xs font-semibold transition ${
                        isJoined
                          ? "border border-black/10 bg-white text-black"
                          : "bg-black text-white"
                      }`}
                    >
                      {isJoined ? "Joined ✓" : "Join community"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* People */}
        <section>
          <div className="mb-4">
            <h2 className="text-xl font-bold">People you may know</h2>
            <p className="mt-1 text-sm text-neutral-500">
              People from your school, other schools and wider Vibe.
            </p>
          </div>

          <div className="overflow-hidden rounded-2xl border border-black/[.06] bg-white">
            {filteredPeople.length === 0 ? (
              <div className="p-8 text-center text-sm text-neutral-500">
                No people found.
              </div>
            ) : (
              filteredPeople.map((person) => {
                const isFollowing = following.includes(person.username);

                return (
                  <div
                    key={person.username}
                    className="flex items-center gap-3 border-b border-black/[.06] p-4 last:border-b-0"
                  >
                    <button className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 via-purple-500 to-blue-500 font-bold text-white">
                      {person.name[0]}
                    </button>

                    <button className="min-w-0 flex-1 text-left">
                      <div className="flex items-center gap-1 text-sm font-semibold">
                        @{person.username}
                        {person.verified && (
                          <span className="text-blue-500">✓</span>
                        )}
                      </div>
                      <div className="text-xs text-neutral-500">
                        {person.name} · {person.school}
                      </div>
                      <div className="mt-1 text-xs text-neutral-400">
                        {person.interests}
                      </div>
                    </button>

                    <button
                      onClick={() =>
                        setFollowing((current) =>
                          isFollowing
                            ? current.filter(
                                (username) => username !== person.username,
                              )
                            : [...current, person.username],
                        )
                      }
                      className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                        isFollowing
                          ? "border border-black/10 bg-white text-black"
                          : "bg-black text-white"
                      }`}
                    >
                      {isFollowing ? "Following" : "Follow"}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Explore */}
        <section>
          <h2 className="mb-4 text-xl font-bold">Explore</h2>

          <div className="grid grid-cols-3 gap-1 overflow-hidden rounded-2xl">
            {Array.from({ length: 18 }).map((_, index) => (
              <div
                key={index}
                className={`aspect-square bg-gradient-to-br ${
                  index % 3 === 0
                    ? "from-blue-500 to-purple-500"
                    : index % 3 === 1
                      ? "from-pink-500 to-orange-400"
                      : "from-teal-400 to-blue-500"
                }`}
              />
            ))}
          </div>
        </section>
      </div>

      {/* Community details */}
      {selectedCommunity && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm"
          onClick={() => setSelectedCommunity(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-neutral-100 text-3xl">
                  {selectedCommunity.emoji}
                </div>

                <div>
                  <h2 className="text-2xl font-bold">
                    {selectedCommunity.name}
                  </h2>
                  <p className="text-sm text-neutral-500">
                    {selectedCommunity.members.toLocaleString()} members
                  </p>
                </div>
              </div>

              <button
                onClick={() => setSelectedCommunity(null)}
                className="text-lg text-neutral-400"
              >
                ✕
              </button>
            </div>

            <p className="mt-5 text-sm leading-6 text-neutral-600">
              {selectedCommunity.description}
            </p>

            <button
              onClick={() => toggleJoin(selectedCommunity.name)}
              className={`mt-6 w-full rounded-full py-3 text-sm font-semibold ${
                joined.includes(selectedCommunity.name)
                  ? "border border-black/10 bg-white text-black"
                  : "bg-black text-white"
              }`}
            >
              {joined.includes(selectedCommunity.name)
                ? "Joined ✓"
                : "Join community"}
            </button>

            {joined.includes(selectedCommunity.name) && (
              <p className="mt-3 text-center text-xs text-neutral-500">
                You’re in. This community will be part of your Vibe feed.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Create community */}
      {showCreateCommunity && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm"
          onClick={() => setShowCreateCommunity(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">Create a community</h2>
                <p className="mt-1 text-sm text-neutral-500">
                  Start a space for a shared interest.
                </p>
              </div>

              <button
                onClick={() => setShowCreateCommunity(false)}
                className="text-lg text-neutral-400"
              >
                ✕
              </button>
            </div>

            <div className="mt-5 space-y-3">
              <input
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                placeholder="Community name"
                className="w-full rounded-2xl bg-neutral-100 px-4 py-3 text-sm outline-none"
              />

              <input
                value={newEmoji}
                onChange={(event) => setNewEmoji(event.target.value)}
                placeholder="Emoji"
                maxLength={2}
                className="w-full rounded-2xl bg-neutral-100 px-4 py-3 text-sm outline-none"
              />

              <textarea
                value={newDescription}
                onChange={(event) => setNewDescription(event.target.value)}
                placeholder="What is this community about?"
                rows={4}
                className="w-full resize-none rounded-2xl bg-neutral-100 px-4 py-3 text-sm outline-none"
              />

              <button
                onClick={createCommunity}
                disabled={!newName.trim()}
                className="w-full rounded-full bg-black py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-30"
              >
                Create community
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
