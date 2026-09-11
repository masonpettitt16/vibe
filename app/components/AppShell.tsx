import type { Dispatch, ReactNode, SetStateAction } from "react";

type NavItem = {
  key: string;
  label: string;
  icon: string;
};

type UserLike = {
  uid?: string;
  username?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
};

type StoryItem = {
  id: string;
  uid?: string;
  username?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
};

type CommunityItem = {
  id: string;
  name?: string;
  description?: string;
  privacy?: string;
};

type AppShellProps<T extends string = string> = {
  children: ReactNode;
  navItems: readonly NavItem[];
  screen: T;
  search: string;
  setScreen: Dispatch<SetStateAction<T>>;
  setSearch: (next: string) => void;
  user: { uid?: string; displayName?: string | null; email?: string | null } | null;
  profile: UserLike | null;
  profiles: Record<string, UserLike>;
  communities: CommunityItem[];
  trendingTags: Array<{ tag: string; count: number }>;
  followError?: string | null;
  onCreate: () => void;
};

function avatarStyle(url: string | null | undefined, fallback: string) {
  return url ? { backgroundImage: `url(${url})` } : { background: fallback };
}

function Sidebar<T extends string>({
  navItems,
  screen,
  setScreen,
  user,
  profile,
}: {
  navItems: readonly NavItem[];
  screen: T;
  setScreen: Dispatch<SetStateAction<T>>;
  user: { uid?: string; displayName?: string | null; email?: string | null } | null;
  profile: UserLike | null;
}) {
  const currentUserName = profile?.displayName || user?.displayName || "Student";
  const currentUserHandle = profile?.username || user?.email?.split("@")[0] || "student";

  return (
    <aside className="hidden lg:block">
      <div className="sticky top-4 flex h-[calc(100vh-2rem)] flex-col rounded-[30px] border border-white/10 bg-[#101319]/95 p-4 shadow-[0_24px_80px_rgba(0,0,0,0.38)] backdrop-blur-sm">
        <div className="flex items-center gap-2 px-2 py-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#7c5cff] text-sm font-black text-white shadow-[0_0_20px_rgba(124,92,255,0.55)]">
            V
          </div>
          <div className="text-[2rem] font-black tracking-[-0.09em] text-white">vibe</div>
        </div>

        <nav className="mt-6 space-y-1.5">
          {navItems.map((item) => {
            const active = screen === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setScreen(item.key as T)}
                className={[
                  "flex w-full items-center gap-3 rounded-full px-3 py-2.5 text-left text-sm font-medium transition",
                  active
                    ? "bg-[#7c5cff] text-white shadow-[0_10px_24px_rgba(124,92,255,0.35)]"
                    : "text-[#d6d9e0] hover:bg-white/5 hover:text-white",
                ].join(" ")}
              >
                <span className="flex h-6 w-6 items-center justify-center text-base">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto rounded-[22px] border border-white/10 bg-white/3 p-3">
          <div className="flex items-center gap-3">
            <div
              className="h-11 w-11 rounded-full bg-cover bg-center ring-2 ring-white/10"
              style={avatarStyle(profile?.avatarUrl ?? null, "linear-gradient(135deg,#d1d5db,#7c5cff)")}
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-white">{currentUserName}</div>
              <div className="truncate text-[11px] text-[#a8afbd]">@{currentUserHandle}</div>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}

export function TopBar<T extends string>({
  search,
  setScreen,
  setSearch,
  onCreate,
}: {
  search: string;
  setScreen: Dispatch<SetStateAction<T>>;
  setSearch: (next: string) => void;
  onCreate: () => void;
}) {
  return (
    <header className="rounded-[28px] border border-white/10 bg-[#101319]/80 p-3 shadow-[0_18px_50px_rgba(0,0,0,0.22)] backdrop-blur-sm md:p-4">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 lg:hidden">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#7c5cff] text-sm font-black text-white">V</div>
          <div className="text-xl font-black tracking-[-0.08em] text-white">vibe</div>
        </div>

        <div className="hidden flex-1 justify-center md:flex lg:block">
          <div className="relative w-full max-w-[520px]">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search people, schools, posts..."
              className="w-full rounded-full border border-white/10 bg-[#171b23] px-4 py-2.5 text-sm text-white placeholder:text-[#8e95a6] outline-none transition focus:border-[#7c5cff]/70 focus:ring-2 focus:ring-[#7c5cff]/20"
            />
          </div>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={onCreate}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#7c5cff]/40 bg-[#7c5cff]/15 text-lg font-semibold text-[#e7e2ff] transition hover:bg-[#7c5cff]/25"
            aria-label="Create a post"
          >
            +
          </button>
          <button
            onClick={() => setScreen("notifications" as T)}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/5 text-sm text-[#dfe4ef] transition hover:bg-white/8"
            aria-label="Notifications"
          >
            ◔
          </button>
        </div>
      </div>

      <div className="mt-3 md:hidden">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search..."
          className="w-full rounded-full border border-white/10 bg-[#171b23] px-4 py-2.5 text-sm text-white placeholder:text-[#8e95a6] outline-none"
        />
      </div>
    </header>
  );
}

export function StoriesRow({
  items,
}: {
  items: StoryItem[];
}) {
  if (!items.length) {
    return null;
  }

  return (
    <div className="rounded-[26px] border border-white/10 bg-[#101319] p-3 shadow-[0_14px_40px_rgba(0,0,0,0.18)]">
      <div className="mb-2 flex items-center justify-between px-1">
        <div className="text-sm font-semibold text-white">Stories</div>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        {items.map((item) => (
          <div key={item.id} className="min-w-[72px] text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border-2 border-[#7c5cff] bg-[#1b2030] p-[2px] shadow-[0_0_18px_rgba(124,92,255,0.3)]">
              <div
                className="h-full w-full rounded-full bg-cover bg-center"
                style={avatarStyle(item.avatarUrl ?? null, "linear-gradient(135deg,#d1d5db,#7c5cff)")}
              />
            </div>
            <div className="mt-2 truncate text-[11px] text-[#c9ced9]">
              {item.displayName || item.username || "Student"}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function RightSidebar<T extends string>({
  communities,
  profiles,
  trendingTags,
  onCreate,
  setScreen,
}: {
  communities: CommunityItem[];
  profiles: Record<string, UserLike>;
  trendingTags: Array<{ tag: string; count: number }>;
  onCreate: () => void;
  setScreen: Dispatch<SetStateAction<T>>;
}) {
  const suggested = Object.values(profiles)
    .filter((person) => person.username && person.displayName)
    .slice(0, 4);

  return (
    <aside className="hidden xl:block">
      <div className="sticky top-4 h-[calc(100vh-2rem)] overflow-y-auto pr-1">
        <div className="space-y-4">
          <div className="rounded-[26px] border border-white/10 bg-[#101319] p-4 shadow-[0_16px_38px_rgba(0,0,0,0.2)]">
            <div className="text-sm font-semibold text-white">Create</div>
            <button
              onClick={onCreate}
              className="mt-3 w-full rounded-full border border-[#7c5cff]/50 bg-[#7c5cff]/12 px-4 py-2.5 text-left text-sm font-medium text-[#f5f1ff] transition hover:bg-[#7c5cff]/18"
            >
              What&apos;s on your mind?
            </button>
          </div>

          <div className="rounded-[26px] border border-white/10 bg-[#101319] p-4 shadow-[0_16px_38px_rgba(0,0,0,0.2)]">
            <div className="mb-3 text-sm font-semibold text-white">Trending</div>
            {trendingTags.length === 0 ? (
              <div className="text-sm text-[#9fa8b8]">No trending topics yet.</div>
            ) : (
              <div className="space-y-3">
                {trendingTags.slice(0, 5).map(({ tag, count }) => (
                  <div key={tag} className="flex items-center justify-between gap-3 rounded-2xl bg-white/3 px-3 py-2">
                    <div>
                      <div className="text-sm font-medium text-white">#{tag}</div>
                      <div className="text-[11px] text-[#9fa8b8]">{count} posts</div>
                    </div>
                    <div className="text-lg text-[#7c5cff]">↗</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-[26px] border border-white/10 bg-[#101319] p-4 shadow-[0_16px_38px_rgba(0,0,0,0.2)]">
            <div className="mb-3 text-sm font-semibold text-white">Suggested for you</div>
            {suggested.length === 0 ? (
              <div className="text-sm text-[#9fa8b8]">No suggestions right now.</div>
            ) : (
              <div className="space-y-3">
                {suggested.map((person) => (
                  <div key={person.username ?? person.displayName} className="flex items-center gap-3 rounded-2xl bg-white/3 p-2">
                    <div
                      className="h-10 w-10 rounded-full bg-cover bg-center"
                      style={avatarStyle(person.avatarUrl ?? null, "linear-gradient(135deg,#d1d5db,#7c5cff)")}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-white">{person.displayName || "Student"}</div>
                      <div className="truncate text-[11px] text-[#a9b1c0]">@{person.username || "student"}</div>
                    </div>
                    <button
                      onClick={() => setScreen("explore" as T)}
                      className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-[#eff2ff] transition hover:bg-white/10"
                    >
                      View
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-[26px] border border-white/10 bg-[#101319] p-4 shadow-[0_16px_38px_rgba(0,0,0,0.2)]">
            <div className="mb-3 text-sm font-semibold text-white">Your communities</div>
            {communities.length === 0 ? (
              <div className="text-sm text-[#9fa8b8]">No communities joined yet.</div>
            ) : (
              <div className="space-y-3">
                {communities.slice(0, 4).map((community) => (
                  <div key={community.id} className="rounded-2xl bg-white/3 p-3">
                    <div className="text-sm font-medium text-white">{community.name || "Community"}</div>
                    <div className="mt-1 text-[11px] text-[#a4adbd]">{community.description || "Community details coming soon."}</div>
                    <div className="mt-2 text-[10px] uppercase tracking-[0.12em] text-[#7c5cff]">{community.privacy || "public"}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}

export function MobileNav<T extends string>({
  navItems,
  screen,
  setScreen,
}: {
  navItems: readonly NavItem[];
  screen: T;
  setScreen: Dispatch<SetStateAction<T>>;
}) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#101319]/90 p-2 backdrop-blur-md lg:hidden">
      <div className="mx-auto grid max-w-md grid-cols-5 gap-2">
        {navItems.map((item) => (
          <button
            key={item.key}
            onClick={() => setScreen(item.key as T)}
            className={[
              "rounded-full px-2 py-2 text-center text-[11px] font-medium transition",
              screen === item.key ? "bg-[#7c5cff] text-white" : "bg-white/4 text-[#dfe6f7]",
            ].join(" ")}
          >
            <div className="text-base leading-none">{item.icon}</div>
            <div className="mt-1">{item.label}</div>
          </button>
        ))}
      </div>
    </nav>
  );
}

export default function AppShell<T extends string>({
  children,
  navItems,
  screen,
  search,
  setScreen,
  setSearch,
  user,
  profile,
  profiles,
  communities,
  trendingTags,
  followError,
  onCreate,
}: AppShellProps<T>) {
  return (
    <main className="min-h-screen bg-[#0b0d12] text-white">
      <div className="mx-auto max-w-[1600px] px-3 py-3 md:px-5 lg:px-6">
        {followError && (
          <div className="mb-4 rounded-full border border-red-400/30 bg-red-500/10 px-4 py-2 text-sm text-red-200">
            {followError}
          </div>
        )}

        <div className="hidden min-h-[calc(100vh-1.5rem)] lg:grid lg:grid-cols-[260px_minmax(0,1fr)_320px] lg:gap-4">
          <Sidebar navItems={navItems} screen={screen} setScreen={setScreen} user={user} profile={profile} />

          <div className="flex min-h-0 flex-col overflow-hidden">
            <TopBar
              search={search}
              setScreen={setScreen}
              setSearch={setSearch}
              onCreate={onCreate}
            />
            <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1 pb-4">
              {children}
            </div>
          </div>

          <RightSidebar
            communities={communities}
            profiles={profiles}
            trendingTags={trendingTags}
            onCreate={onCreate}
            setScreen={setScreen}
          />
        </div>

        <div className="lg:hidden">
          <TopBar
            search={search}
            setScreen={setScreen}
            setSearch={setSearch}
            onCreate={onCreate}
          />
          <div className="pb-24">{children}</div>
        </div>
      </div>

      <MobileNav navItems={navItems} screen={screen} setScreen={setScreen} />
    </main>
  );
}
