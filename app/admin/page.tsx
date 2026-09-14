"use client";

import { useEffect, useMemo, useState } from "react";

type UserProfile = {
  uid: string;
  username: string;
  name: string;
  bio: string;
  school: string;
  age?: number;
  avatarUrl?: string;
  backgroundUrl?: string;
  verified?: boolean;
  privateAccount?: boolean;
  suspended?: boolean;
  suspensionReason?: string;
  suspendedAt?: string | null;
  suspendedUntil?: string | null;

  // Vibe+
  vibePlusActive?: boolean;
  vibePlusSince?: string | null;
};

type Post = {
  id: string;
  authorId: string;
  username: string;
  name: string;
  school?: string;
  caption: string;
  imageUrl?: string;
  videoUrl?: string;
  createdAt: string;
  likes: number;
  comments: number;
  reposts: number;
  originalPostId?: string;
};

type Community = {
  id: string;
  name: string;
  description: string;
  members: number;
  private: boolean;
  avatarUrl?: string;
};

type Report = {
  id: string;
  postId?: string;
  userId?: string;
  targetType?: "post" | "comment";
  targetId?: string;
  reason: string;
  status: "open" | "resolved";
  createdAt: string;
};

type EasterEggSettings = {
  vibeOG: boolean;
  secretLogoAnimation: boolean;
  futureEgg3: boolean;
};

type SiteSettings = {
  allowSignups: boolean;
  allowPosts: boolean;
  allowStories: boolean;
  allowShorts: boolean;
  allowCommunities: boolean;
  allowLive: boolean;
};

type AdminSection =
  | "Dashboard"
  | "Users"
  | "Reports"
  | "Verification"
  | "Vibe+"
  | "Communities"
  | "Schools"
  | "Live"
  | "Easter Eggs"
  | "Site Settings"
  | "Moderation History";

const DEFAULT_EASTER_EGGS: EasterEggSettings = {
  vibeOG: true,
  secretLogoAnimation: true,
  futureEgg3: false,
};

const DEFAULT_SITE_SETTINGS: SiteSettings = {
  allowSignups: true,
  allowPosts: true,
  allowStories: true,
  allowShorts: true,
  allowCommunities: true,
  allowLive: true,
};

function readStored<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") {
    return fallback;
  }

  try {
    const value = window.localStorage.getItem(key);

    if (!value) {
      return fallback;
    }

    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function writeStored<T>(key: string, value: T) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore local storage failures.
  }
}

function firestoreDateToString(value: unknown) {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object" && value !== null && "toDate" in value) {
    const toDate = (value as { toDate?: () => Date }).toDate;
    if (typeof toDate === "function") {
      const date = toDate();
      return date instanceof Date ? date.toISOString() : "";
    }
  }
  return "";
}

function formatDate(value?: string) {
  if (!value) {
    return "—";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminPage() {
  const [section, setSection] =
    useState<AdminSection>("Dashboard");

  const [localOnly, setLocalOnly] = useState(true);
  const [adminError, setAdminError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [firebaseUsers, setFirebaseUsers] = useState<UserProfile[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [communities, setCommunities] =
    useState<Community[]>([]);
  const [reports, setReports] = useState<Report[]>([]);

  const [easterEggs, setEasterEggs] =
    useState<EasterEggSettings>(DEFAULT_EASTER_EGGS);

  const [siteSettings, setSiteSettings] =
    useState<SiteSettings>(DEFAULT_SITE_SETTINGS);

  const [userSearch, setUserSearch] = useState("");
  const [reportFilter, setReportFilter] =
    useState<"all" | "open" | "resolved">("all");

  const [selectedPostId, setSelectedPostId] =
    useState<string | null>(null);

  useEffect(() => {
    if (!localOnly) return;

    let cancelled = false;

    async function loadAdminData() {
      try {
        const response = await fetch("/api/admin?action=bootstrap", {
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data?.error || "Could not load admin data.");
        }
        if (cancelled) return;

        setFirebaseUsers(data.users ?? []);
        setPosts(data.posts ?? []);
        setReports(data.reports ?? []);
        setCommunities(data.communities ?? []);
        setProfile(data.users?.[0] ?? null);
        setAdminError(null);
      } catch (error) {
        console.error("Admin data load failed:", error);
        if (!cancelled) {
          setAdminError(error instanceof Error ? error.message : "Could not load admin data.");
        }
      }
    }

    void loadAdminData();

    return () => {
      cancelled = true;
    };
  }, [localOnly]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const hostname = window.location.hostname;

    // The admin panel intentionally hydrates browser-only state here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLocalOnly(
      hostname === "localhost" ||
        hostname === "127.0.0.1" ||
        hostname === "::1",
    );


    setEasterEggs(
      readStored<EasterEggSettings>(
        "vibe-admin-easter-eggs",
        DEFAULT_EASTER_EGGS,
      ),
    );

    setSiteSettings(
      readStored<SiteSettings>(
        "vibe-admin-site-settings",
        DEFAULT_SITE_SETTINGS,
      ),
    );
  }, []);

  useEffect(() => {
    if (!localOnly) {
      return;
    }

    writeStored(
      "vibe-admin-easter-eggs",
      easterEggs,
    );
  }, [easterEggs, localOnly]);

  useEffect(() => {
    if (!localOnly) {
      return;
    }

    writeStored(
      "vibe-admin-site-settings",
      siteSettings,
    );
  }, [siteSettings, localOnly]);

  const uniqueUsers = useMemo(() => {
    if (firebaseUsers.length > 0) {
      return firebaseUsers.map((user) => ({
        uid: user.uid,
        username: user.username,
        name: user.name,
        school: user.school,
        verified: Boolean(user.verified),
        privateAccount: Boolean(user.privateAccount),
        suspended: Boolean(user.suspended),
        suspensionReason: user.suspensionReason,
        suspendedAt: user.suspendedAt ?? null,
        suspendedUntil: user.suspendedUntil ?? null,
        avatarUrl: user.avatarUrl,
        vibePlusActive: Boolean(user.vibePlusActive),
        vibePlusSince: user.vibePlusSince ?? null,
      }));
    }

    const users = new Map<
      string,
      { uid: string; username: string; name: string; school: string; verified: boolean; privateAccount: boolean; suspended: boolean; suspensionReason?: string; suspendedAt?: string | null; suspendedUntil?: string | null; avatarUrl?: string }
    >();

    if (profile) {
      users.set(profile.username, {
        uid: profile.uid,
        username: profile.username,
        name: profile.name,
        school: profile.school,
        verified: Boolean(profile.verified),
        privateAccount: Boolean(profile.privateAccount),
        suspended: Boolean(profile.suspended),
        suspensionReason: profile.suspensionReason,
        suspendedAt: profile.suspendedAt ?? null,
        suspendedUntil: profile.suspendedUntil ?? null,
        avatarUrl: profile.avatarUrl,
      });
    }

    return Array.from(users.values());
  }, [firebaseUsers, profile]);

  const filteredUsers = uniqueUsers.filter((user) => {
    const query = userSearch.trim().toLowerCase();

    if (!query) {
      return true;
    }

    return (
      user.username.toLowerCase().includes(query) ||
      user.name.toLowerCase().includes(query) ||
      user.school.toLowerCase().includes(query)
    );
  });

  const filteredReports = reports.filter((report) => {
    if (reportFilter === "all") {
      return true;
    }

    return report.status === reportFilter;
  });

  const openReportCount = reports.filter(
    (report) => report.status === "open",
  ).length;

  const uniqueSchools = Array.from(
    new Set(
      uniqueUsers
        .map((user) => user.school.trim())
        .filter(Boolean),
    ),
  );

  async function adminAction(action: string, payload: Record<string, unknown> = {}) {
    const response = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...payload }),
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.error || "Admin action failed.");
    }
    return data;
  }

  async function toggleVerified(username: string) {
    const target = firebaseUsers.find((item) => item.username === username);
    if (!target) {
      setAdminError("User not found.");
      return;
    }

    try {
      const data = await adminAction("setVerified", {
        userId: target.uid,
        verified: !target.verified,
      });
      setFirebaseUsers((current) =>
        current.map((user) =>
          user.uid === target.uid ? { ...user, verified: data.verified } : user,
        ),
      );
      setAdminError(null);
    } catch (error) {
      console.error("Verification update failed:", error);
      setAdminError(error instanceof Error ? error.message : "Could not update verification.");
    }
  }

  async function toggleVibePlus(userId: string, active: boolean) {
    const target = firebaseUsers.find((item) => item.uid === userId);

    if (!target) {
      setAdminError("User not found.");
      return;
    }

    try {
      const data = await adminAction("setVibePlus", {
        userId,
        active,
      });

      setFirebaseUsers((current) =>
        current.map((user) =>
          user.uid === userId
            ? {
                ...user,
                vibePlusActive: Boolean(data.vibePlusActive),
                vibePlusSince: data.vibePlusSince ?? null,
              }
            : user,
        ),
      );

      setAdminError(null);
    } catch (error) {
      console.error("Vibe+ update failed:", error);
      setAdminError(
        error instanceof Error
          ? error.message
          : "Could not update Vibe+.",
      );
    }
  }

  async function toggleSuspended(userId: string, suspended: boolean) {
    const target = firebaseUsers.find((item) => item.uid === userId);
    if (!target) {
      setAdminError("User not found.");
      return;
    }

    if (!suspended) {
      if (!window.confirm(`Unsuspend @${target.username}? They will be able to sign in again.`)) return;

      try {
        const data = await adminAction("setSuspended", {
          userId,
          suspended: false,
          reason: "Suspension lifted by admin",
        });

        setFirebaseUsers((current) =>
          current.map((user) =>
            user.uid === userId
              ? {
                  ...user,
                  suspended: false,
                  suspensionReason: data.suspensionReason,
                  suspendedAt: null,
                  suspendedUntil: null,
                }
              : user,
          ),
        );
        setAdminError(null);
      } catch (error) {
        setAdminError(error instanceof Error ? error.message : "Could not unsuspend this account.");
      }
      return;
    }

    const reason = window.prompt(
      `Why are you suspending @${target.username}?`,
      "Policy violation",
    );
    if (reason === null) return;

    const durationInput = window.prompt(
      "How long? Enter the number of days, or leave blank for permanent.",
      "7",
    );
    if (durationInput === null) return;

    const trimmed = durationInput.trim();
    const durationDays = trimmed === "" ? null : Number(trimmed);

    if (
      durationDays !== null &&
      (!Number.isFinite(durationDays) || durationDays <= 0 || durationDays > 3650)
    ) {
      setAdminError("Enter a number of days from 1 to 3650, or leave it blank for permanent.");
      return;
    }

    const durationLabel =
      durationDays === null
        ? "permanently"
        : `for ${durationDays} day${durationDays === 1 ? "" : "s"}`;

    if (!window.confirm(`Suspend @${target.username} ${durationLabel}?`)) return;

    try {
      const data = await adminAction("setSuspended", {
        userId,
        suspended: true,
        reason: reason.trim() || "Policy violation",
        durationDays,
      });

      setFirebaseUsers((current) =>
        current.map((user) =>
          user.uid === userId
            ? {
                ...user,
                suspended: true,
                suspensionReason: data.suspensionReason,
                suspendedAt: data.suspendedAt,
                suspendedUntil: data.suspendedUntil,
              }
            : user,
        ),
      );
      setAdminError(null);
    } catch (error) {
      setAdminError(error instanceof Error ? error.message : "Could not suspend this account.");
    }
  }


  async function resolveReport(reportId: string) {
    try {
      await adminAction("resolveReport", { reportId });
      setReports((current) =>
        current.map((report) => report.id === reportId ? { ...report, status: "resolved" } : report),
      );
      setAdminError(null);
    } catch (error) {
      console.error("Resolve report failed:", error);
      setAdminError(error instanceof Error ? error.message : "Could not resolve this report.");
    }
  }

  async function deleteReport(reportId: string) {
    try {
      await adminAction("deleteReport", { reportId });
      setReports((current) => current.filter((report) => report.id !== reportId));
      setAdminError(null);
    } catch (error) {
      console.error("Delete report failed:", error);
      setAdminError(error instanceof Error ? error.message : "Could not delete this report.");
    }
  }

  async function deletePost(postId: string) {
    if (!window.confirm("Delete this post from Vibe? This cannot be undone.")) return;

    try {
      await adminAction("deletePost", { postId });
      setPosts((current) => current.filter((post) => post.id !== postId));
      setSelectedPostId(null);
      setAdminError(null);
    } catch (error) {
      console.error("Delete post failed:", error);
      setAdminError(error instanceof Error ? error.message : "Could not delete this post.");
    }
  }

  async function deleteComment(commentId: string) {
    if (!window.confirm("Delete this comment from Vibe? This cannot be undone.")) return;

    try {
      await adminAction("deleteComment", { commentId });
      setAdminError(null);
    } catch (error) {
      console.error("Delete comment failed:", error);
      setAdminError(error instanceof Error ? error.message : "Could not delete this comment.");
    }
  }

  function updateEgg(
    key: keyof EasterEggSettings,
    value: boolean,
  ) {
    setEasterEggs((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function updateSiteSetting(
    key: keyof SiteSettings,
    value: boolean,
  ) {
    setSiteSettings((current) => ({
      ...current,
      [key]: value,
    }));
  }

  if (!localOnly) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-neutral-950 p-6 text-white">
        <div className="w-full max-w-md rounded-3xl border border-white/10 bg-neutral-900 p-8 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-3xl text-black">
            🔒
          </div>

          <h1 className="mt-5 text-2xl font-bold">
            Local admin only
          </h1>

          <p className="mt-2 text-sm leading-6 text-neutral-400">
            The Vibe development admin panel is only
            available from localhost.
          </p>

          <p className="mt-5 rounded-2xl bg-black p-3 font-mono text-xs text-neutral-500">
            localhost/admin
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#09090b] text-white">
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 border-r border-white/10 bg-[#0f0f12] p-4 lg:block">
          <div className="px-3 py-4">
            <div className="text-2xl font-black tracking-[-.05em]">
              vibe
            </div>

            <div className="mt-1 text-xs text-neutral-500">
              Local Admin
            </div>
          </div>

          <nav className="mt-5 space-y-1">
            {(
              [
                "Dashboard",
                "Users",
                "Reports",
        "Moderation History",
                "Verification",
                "Vibe+",
                "Communities",
                "Schools",
                "Live",
                "Easter Eggs",
                "Site Settings",
              ] as AdminSection[]
            ).map((item) => (
              <button
                key={item}
                onClick={() => setSection(item)}
                className={`w-full rounded-2xl px-4 py-3 text-left text-sm font-semibold transition ${
                  section === item
                    ? "bg-white text-black"
                    : "text-neutral-400 hover:bg-white/5 hover:text-white"
                }`}
              >
                {item}
              </button>
            ))}
          </nav>

          <div className="mt-8 rounded-2xl border border-white/10 bg-black/30 p-4">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
              Development
            </div>

            <div className="mt-2 text-xs text-neutral-400">
              Local-only admin panel
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 border-b border-white/10 bg-[#09090b]/90 px-4 py-4 backdrop-blur-xl md:px-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                  Admin
                </div>

                <h1 className="mt-1 text-xl font-bold">
                  {section}
                </h1>
              </div>

              <div className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300">
                LOCAL ONLY
              </div>
            </div>

            <div className="mt-4 flex gap-2 overflow-x-auto lg:hidden">
              {(
                [
                  "Dashboard",
                  "Users",
                  "Reports",
                  "Verification",
                  "Vibe+",
                  "Communities",
                  "Schools",
                  "Live",
                  "Easter Eggs",
                  "Site Settings",
                ] as AdminSection[]
              ).map((item) => (
                <button
                  key={item}
                  onClick={() => setSection(item)}
                  className={`whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold ${
                    section === item
                      ? "bg-white text-black"
                      : "bg-white/5 text-neutral-400"
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </header>

          <div className="mx-auto max-w-7xl p-4 md:p-6">
            {adminError && (
              <div className="mb-4 rounded-2xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                {adminError}
              </div>
            )}
            {section === "Dashboard" && (
              <Dashboard
                profile={profile}
                posts={posts}
                communities={communities}
                openReportCount={openReportCount}
                usersCount={uniqueUsers.length}
                schoolsCount={uniqueSchools.length}
                onSection={setSection}
              />
            )}

            {section === "Users" && (
              <UsersSection
                users={filteredUsers}
                search={userSearch}
                setSearch={setUserSearch}
                profile={profile}
                onToggleVerified={toggleVerified}
                onToggleSuspended={toggleSuspended}
              />
            )}

            {section === "Reports" && (
              <ReportsSection
                reports={filteredReports}
                posts={posts}
                filter={reportFilter}
                setFilter={setReportFilter}
                onResolve={resolveReport}
                onDeleteReport={deleteReport}
                onDeletePost={deletePost}
                onDeleteComment={deleteComment}
                selectedPostId={selectedPostId}
                setSelectedPostId={setSelectedPostId}
              />
            )}

            {section === "Moderation History" && (
              <ModerationHistorySection />
            )}

            {section === "Verification" && (
              <VerificationSection
                users={firebaseUsers}
                onToggleVerified={toggleVerified}
              />
            )}

            {section === "Vibe+" && (
              <VibePlusSection
                users={firebaseUsers}
                onToggleVibePlus={toggleVibePlus}
              />
            )}

            {section === "Communities" && (
              <CommunitiesSection
                communities={communities}
              />
            )}

            {section === "Schools" && (
              <SchoolsSection
                schools={uniqueSchools}
              />
            )}

            {section === "Live" && (
              <LiveSection />
            )}

            {section === "Easter Eggs" && (
              <EasterEggsSection
                settings={easterEggs}
                onToggle={updateEgg}
              />
            )}

            {section === "Site Settings" && (
              <SiteSettingsSection
                settings={siteSettings}
                onToggle={updateSiteSetting}
              />
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

function Dashboard({
  profile,
  posts,
  communities,
  openReportCount,
  usersCount,
  schoolsCount,
  onSection,
}: {
  profile: UserProfile | null;
  posts: Post[];
  communities: Community[];
  openReportCount: number;
  usersCount: number;
  schoolsCount: number;
  onSection: (section: AdminSection) => void;
}) {
  return (
    <div className="space-y-6">
      <section>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Users"
            value={usersCount}
            icon="◎"
          />

          <StatCard
            label="Posts"
            value={posts.length}
            icon="▣"
          />

          <StatCard
            label="Open reports"
            value={openReportCount}
            icon="⚑"
            alert={openReportCount > 0}
          />

          <StatCard
            label="Communities"
            value={communities.length}
            icon="◉"
          />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <section className="rounded-3xl border border-white/10 bg-[#0f0f12] p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold">
                Platform snapshot
              </h2>

              <p className="mt-1 text-sm text-neutral-500">
                Current local development data
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-3">
            <InfoRow
              label="Admin console"
              value="Local admin"
            />

            <InfoRow
              label="Verification"
              value={
                profile?.verified
                  ? "Vibe Verified"
                  : "Not verified"
              }
            />

            <InfoRow
              label="Account privacy"
              value={
                profile?.privateAccount
                  ? "Private"
                  : "Public"
              }
            />

            <InfoRow
              label="Schools"
              value={schoolsCount}
            />
          </div>
        </section>

        <section className="rounded-3xl border border-white/10 bg-[#0f0f12] p-5">
          <h2 className="font-bold">
            Quick actions
          </h2>

          <div className="mt-4 space-y-2">
            <QuickAction
              title="Review reports"
              subtitle={`${openReportCount} open`}
              onClick={() =>
                onSection("Reports")
              }
            />

            <QuickAction
              title="Manage users"
              subtitle={`${usersCount} detected locally`}
              onClick={() =>
                onSection("Users")
              }
            />

            <QuickAction
              title="Manage communities"
              subtitle={`${communities.length} communities`}
              onClick={() =>
                onSection("Communities")
              }
            />

            <QuickAction
              title="Easter eggs"
              subtitle="Control hidden features"
              onClick={() =>
                onSection("Easter Eggs")
              }
            />
          </div>
        </section>
      </div>
    </div>
  );
}

function ModerationHistorySection() {
  const [items, setItems] = useState<
    Array<{
      id: string;
      action: string;
      targetUserId: string;
      targetUsername: string;
      reason: string;
      durationDays: number | null;
      suspendedUntil: string | null;
      createdAt: string | null;
      actor: string;
    }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const response = await fetch("/api/admin");
        if (!response.ok) throw new Error("Could not load moderation history.");
        const data = await response.json();
        if (!cancelled) setItems(Array.isArray(data.moderationHistory) ? data.moderationHistory : []);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load moderation history.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <div className="text-sm text-neutral-400">Loading moderation history...</div>;
  if (error) return <div className="rounded-2xl bg-red-500/10 p-4 text-sm text-red-200">{error}</div>;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">Moderation History</h2>
        <p className="mt-1 text-sm text-neutral-500">Recent account suspension actions.</p>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-neutral-400">
          No moderation actions yet.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${
                  item.action === "suspend"
                    ? "bg-red-500/15 text-red-300"
                    : "bg-emerald-500/15 text-emerald-300"
                }`}>
                  {item.action.toUpperCase()}
                </span>
                <span className="font-semibold">@{item.targetUsername}</span>
              </div>
              <div className="mt-2 text-sm text-neutral-300">{item.reason}</div>
              <div className="mt-2 text-xs text-neutral-500">
                {item.durationDays ? `${item.durationDays} day${item.durationDays === 1 ? "" : "s"}` : "Permanent"} ·{" "}
                {item.createdAt ? new Date(item.createdAt).toLocaleString() : "Unknown time"}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function UsersSection({
  users,
  search,
  setSearch,
  profile,
  onToggleVerified,
  onToggleSuspended,
}: {
  users: Array<{
    uid: string;
    username: string;
    name: string;
    school: string;
    verified: boolean;
    privateAccount: boolean;
    suspended: boolean;
    suspensionReason?: string;
    suspendedAt?: string | null;
    suspendedUntil?: string | null;
    avatarUrl?: string;
  }>;
  search: string;
  setSearch: (value: string) => void;
  profile: UserProfile | null;
  onToggleVerified: (username: string) => void;
  onToggleSuspended: (userId: string, suspended: boolean) => void;
}) {
  return (
    <section className="space-y-5">
      <div className="rounded-3xl border border-white/10 bg-[#0f0f12] p-5">
        <input
          value={search}
          onChange={(event) =>
            setSearch(event.target.value)
          }
          placeholder="Search username, name or school..."
          className="w-full rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-sm outline-none placeholder:text-neutral-600 focus:border-white/20"
        />
      </div>

      <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#0f0f12]">
        {users.length === 0 ? (
          <EmptyAdmin
            title="No users found"
            text="Real user management will come from Firebase once the backend is connected."
          />
        ) : (
          users.map((user) => {
            return (
              <div
                key={user.username}
                className="flex flex-wrap items-center gap-3 border-b border-white/10 p-4 last:border-0"
              >
                <AdminAvatar
                  letter={
                    user.name?.[0] || "U"
                  }
                  imageUrl={
                    user.avatarUrl
                  }
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 font-semibold">
                    <span className="truncate">
                      {user.name}
                    </span>

                    {user.verified && (
                      <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-bold text-blue-300">
                        VERIFIED
                      </span>
                    )}

                    {user.privateAccount && (
                      <span className="text-xs">
                        🔒
                      </span>
                    )}

                    {user.suspended && (
                      <>
                        <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-bold text-red-300">
                          SUSPENDED
                        </span>
                        {user.suspendedUntil ? (
                          <span className="text-[10px] text-red-300/80">
                            until {new Date(user.suspendedUntil).toLocaleDateString()}
                          </span>
                        ) : (
                          <span className="text-[10px] text-red-300/80">permanent</span>
                        )}
                      </>
                    )}
                  </div>

                  <div className="truncate text-xs text-neutral-500">
                    @{user.username}
                  </div>

                  {user.school && (
                    <div className="truncate text-xs text-neutral-500">
                      {user.school}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => onToggleVerified(user.username)}
                    className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-black"
                  >
                    {user.verified ? "Remove verification" : "Verify"}
                  </button>

                  <button
                    onClick={() =>
                      onToggleSuspended(user.uid, !user.suspended)
                    }
                    className={`rounded-full px-4 py-2 text-xs font-semibold ${
                      user.suspended
                        ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        : "border border-red-500/30 bg-red-500/10 text-red-300"
                    }`}
                  >
                    {user.suspended ? "Unsuspend" : "Suspend"}
                  </button>
                {user.suspended && user.suspensionReason && (
                  <div className="mt-2 text-xs text-red-200/80">
                    Reason: {user.suspensionReason}
                  </div>
                )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

function ReportsSection({
  reports,
  posts,
  filter,
  setFilter,
  onResolve,
  onDeleteReport,
  onDeletePost,
  onDeleteComment,
  selectedPostId,
  setSelectedPostId,
}: {
  reports: Report[];
  posts: Post[];
  filter: "all" | "open" | "resolved";
  setFilter: (
    value: "all" | "open" | "resolved",
  ) => void;
  onResolve: (id: string) => void;
  onDeleteReport: (id: string) => void;
  onDeletePost: (id: string) => void;
  onDeleteComment: (id: string) => void;
  selectedPostId: string | null;
  setSelectedPostId: (
    id: string | null,
  ) => void;
}) {
  return (
    <section className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {(
          ["all", "open", "resolved"] as const
        ).map((value) => (
          <button
            key={value}
            onClick={() => setFilter(value)}
            className={`rounded-full px-4 py-2 text-xs font-semibold ${
              filter === value
                ? "bg-white text-black"
                : "bg-white/5 text-neutral-400"
            }`}
          >
            {value[0].toUpperCase() +
              value.slice(1)}
          </button>
        ))}
      </div>

      {reports.length === 0 ? (
        <EmptyAdmin
          title="No reports"
          text="Reports created by the main app will appear here once they are written to the shared reports store."
        />
      ) : (
        <div className="space-y-3">
          {reports.map((report) => {
            const post = report.postId
              ? posts.find(
                  (item) =>
                    item.id ===
                    report.postId,
                )
              : null;

            return (
              <div
                key={report.id}
                className="rounded-3xl border border-white/10 bg-[#0f0f12] p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold">
                      {report.reason}
                    </div>

                    <div className="mt-1 text-xs text-neutral-500">
                      {formatDate(
                        report.createdAt,
                      )}
                    </div>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-[10px] font-bold ${
                      report.status ===
                      "open"
                        ? "bg-red-500/15 text-red-300"
                        : "bg-emerald-500/15 text-emerald-300"
                    }`}
                  >
                    {report.status.toUpperCase()}
                  </span>
                </div>

                {post && (
                  <div className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-4">
                    <div className="text-xs text-neutral-500">
                      Reported post
                    </div>

                    <div className="mt-1 font-semibold">
                      @{post.username}
                    </div>

                    <p className="mt-2 text-sm text-neutral-300">
                      {post.caption ||
                        "Media post"}
                    </p>

                    <button
                      onClick={() =>
                        setSelectedPostId(
                          post.id,
                        )
                      }
                      className="mt-3 text-xs font-semibold text-blue-300"
                    >
                      {selectedPostId ===
                      post.id
                        ? "Selected"
                        : "Select post"}
                    </button>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  {report.status ===
                    "open" && (
                    <button
                      onClick={() =>
                        onResolve(
                          report.id,
                        )
                      }
                      className="rounded-full bg-emerald-500 px-4 py-2 text-xs font-semibold text-black"
                    >
                      Resolve
                    </button>
                  )}

                  {post && (
                    <button
                      onClick={() =>
                        onDeletePost(
                          post.id,
                        )
                      }
                      className="rounded-full bg-red-500/15 px-4 py-2 text-xs font-semibold text-red-300"
                    >
                      Delete post
                    </button>
                  )}

                  {report.targetType === "comment" && report.targetId && (
                    <button
                      onClick={() => onDeleteComment(report.targetId!)}
                      className="rounded-full bg-red-500/15 px-4 py-2 text-xs font-semibold text-red-300"
                    >
                      Delete comment
                    </button>
                  )}

                  <button
                    onClick={() =>
                      onDeleteReport(
                        report.id,
                      )
                    }
                    className="rounded-full border border-white/10 px-4 py-2 text-xs font-semibold text-neutral-400"
                  >
                    Delete report
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function VerificationSection({
  users,
  onToggleVerified,
}: {
  users: UserProfile[];
  onToggleVerified: (username: string) => void;
}) {
  if (users.length === 0) {
    return (
      <EmptyAdmin
        title="No users found"
        text="Create a Vibe account first and it will appear here."
      />
    );
  }

  return (
    <section className="space-y-3">
      {users.map((user) => (
        <div key={user.uid} className="flex flex-wrap items-center gap-4 rounded-3xl border border-white/10 bg-[#0f0f12] p-5">
          <AdminAvatar letter={user.name?.[0] || "U"} imageUrl={user.avatarUrl} large />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-lg font-bold">
              <span className="truncate">{user.name}</span>
              {user.verified && (
                <span className="rounded-full bg-blue-500/15 px-2 py-1 text-[10px] font-bold text-blue-300">
                  ✓ VIBE VERIFIED
                </span>
              )}
            </div>
            <div className="text-sm text-neutral-500">@{user.username}</div>
            <div className="mt-1 text-xs text-neutral-500">{user.school || "No school set"}</div>
          </div>
          <button onClick={() => onToggleVerified(user.username)} className="rounded-full bg-white px-5 py-3 text-sm font-semibold text-black">
            {user.verified ? "Remove Vibe Verification" : "Grant Vibe Verification"}
          </button>
        </div>
      ))}
    </section>
  );
}

function VibePlusSection({
  users,
  onToggleVibePlus,
}: {
  users: UserProfile[];
  onToggleVibePlus: (userId: string, active: boolean) => void;
}) {
  const activeCount = users.filter(
    (user) => user.vibePlusActive,
  ).length;

  return (
    <section className="space-y-5">
      <div className="rounded-3xl border border-white/10 bg-[#0f0f12] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-black">
                Vibe+
              </h2>

              <span className="rounded-full bg-white px-3 py-1 text-[10px] font-black text-black">
                VIBE+
              </span>
            </div>

            <p className="mt-2 max-w-xl text-sm leading-6 text-neutral-400">
              Manually manage Vibe+ access for users during development.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-black/30 px-5 py-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Active Vibe+
            </div>

            <div className="mt-1 text-2xl font-black">
              {activeCount}
            </div>
          </div>
        </div>
      </div>

      {users.length === 0 ? (
        <EmptyAdmin
          title="No users found"
          text="Create a Vibe account first and it will appear here."
        />
      ) : (
        <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#0f0f12]">
          {users.map((user) => (
            <div
              key={user.uid}
              className="flex flex-wrap items-center gap-4 border-b border-white/10 p-5 last:border-0"
            >
              <AdminAvatar
                letter={user.name?.[0] || "U"}
                imageUrl={user.avatarUrl}
                large
              />

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-bold">
                    {user.name}
                  </span>

                  {user.verified && (
                    <span className="rounded-full bg-blue-500/15 px-2 py-1 text-[10px] font-bold text-blue-300">
                      ✓ VERIFIED
                    </span>
                  )}

                  {user.vibePlusActive && (
                    <span className="rounded-full bg-white px-2 py-1 text-[10px] font-black text-black">
                      VIBE+
                    </span>
                  )}
                </div>

                <div className="mt-1 text-sm text-neutral-500">
                  @{user.username}
                </div>

                {user.school && (
                  <div className="mt-1 text-xs text-neutral-600">
                    {user.school}
                  </div>
                )}

                {user.vibePlusActive && user.vibePlusSince && (
                  <div className="mt-2 text-xs text-neutral-500">
                    Vibe+ since {formatDate(user.vibePlusSince)}
                  </div>
                )}
              </div>

              <button
                onClick={() =>
                  onToggleVibePlus(
                    user.uid,
                    !user.vibePlusActive,
                  )
                }
                className={`rounded-full px-5 py-3 text-xs font-bold transition ${
                  user.vibePlusActive
                    ? "border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20"
                    : "bg-white text-black hover:bg-neutral-200"
                }`}
              >
                {user.vibePlusActive
                  ? "Remove Vibe+"
                  : "Give Vibe+"}
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function CommunitiesSection({
  communities,
}: {
  communities: Community[];
}) {
  if (communities.length === 0) {
    return (
      <EmptyAdmin
        title="No communities"
        text="Create a community from the main Vibe app and it will appear here."
      />
    );
  }

  return (
    <section className="grid gap-3 md:grid-cols-2">
      {communities.map((community) => (
        <div
          key={community.id}
          className="rounded-3xl border border-white/10 bg-[#0f0f12] p-5"
        >
          <div className="flex items-center gap-3">
            <AdminAvatar
              letter={
                community.name[0] ||
                "C"
              }
              imageUrl={
                community.avatarUrl
              }
              large
            />

            <div>
              <div className="font-bold">
                {community.name}
              </div>

              <div className="text-xs text-neutral-500">
                {community.members} members
              </div>
            </div>
          </div>

          <p className="mt-4 text-sm text-neutral-400">
            {community.description ||
              "No description"}
          </p>

          <div className="mt-4 text-xs text-neutral-500">
            {community.private
              ? "🔒 Private"
              : "Public"}
          </div>
        </div>
      ))}
    </section>
  );
}

function SchoolsSection({
  schools,
}: {
  schools: string[];
}) {
  return (
    <section className="rounded-3xl border border-white/10 bg-[#0f0f12] p-5">
      <h2 className="font-bold">
        Schools detected locally
      </h2>

      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {schools.length === 0 ? (
          <div className="text-sm text-neutral-500">
            No schools recorded yet.
          </div>
        ) : (
          schools.map((school) => (
            <div
              key={school}
              className="rounded-2xl border border-white/10 bg-black/20 p-4"
            >
              <div className="font-semibold">
                {school}
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

function LiveSection() {
  return (
    <section className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Live now"
          value={0}
          icon="●"
        />

        <StatCard
          label="Scheduled"
          value={0}
          icon="◷"
        />

        <StatCard
          label="Viewers"
          value={0}
          icon="◉"
        />
      </div>

      <EmptyAdmin
        title="No live streams"
        text="Real live stream data will be connected once the live backend is implemented."
      />
    </section>
  );
}

function EasterEggsSection({
  settings,
  onToggle,
}: {
  settings: EasterEggSettings;
  onToggle: (
    key: keyof EasterEggSettings,
    value: boolean,
  ) => void;
}) {
  return (
    <section className="space-y-3">
      <div className="rounded-3xl border border-white/10 bg-[#0f0f12] p-5">
        <h2 className="font-bold">
          Easter eggs
        </h2>

        <p className="mt-1 text-sm text-neutral-500">
          Turn individual hidden features on or off
          without editing the main Vibe code.
        </p>
      </div>

      <FeatureToggle
        title="Vibe OG badge"
        description="Four clicks on the Vibe logo unlock the hidden badge."
        value={settings.vibeOG}
        onChange={(value) =>
          onToggle(
            "vibeOG",
            value,
          )
        }
      />

      <FeatureToggle
        title="Secret logo animation"
        description="Reserved for the hidden Vibe logo interaction."
        value={
          settings.secretLogoAnimation
        }
        onChange={(value) =>
          onToggle(
            "secretLogoAnimation",
            value,
          )
        }
      />

      <FeatureToggle
        title="Future Easter Egg #3"
        description="Placeholder for another hidden feature."
        value={settings.futureEgg3}
        onChange={(value) =>
          onToggle(
            "futureEgg3",
            value,
          )
        }
      />
    </section>
  );
}

function SiteSettingsSection({
  settings,
  onToggle,
}: {
  settings: SiteSettings;
  onToggle: (
    key: keyof SiteSettings,
    value: boolean,
  ) => void;
}) {
  return (
    <section className="space-y-3">
      <div className="rounded-3xl border border-white/10 bg-[#0f0f12] p-5">
        <h2 className="font-bold">
          Site settings
        </h2>

        <p className="mt-1 text-sm text-neutral-500">
          Development feature switches. The main
          app still needs to read these values before
          they control production behavior.
        </p>
      </div>

      <FeatureToggle
        title="Allow signups"
        description="Allow new accounts during development."
        value={settings.allowSignups}
        onChange={(value) =>
          onToggle(
            "allowSignups",
            value,
          )
        }
      />

      <FeatureToggle
        title="Allow posts"
        description="Allow new Vibe posts."
        value={settings.allowPosts}
        onChange={(value) =>
          onToggle(
            "allowPosts",
            value,
          )
        }
      />

      <FeatureToggle
        title="Allow stories"
        description="Allow users to create stories."
        value={settings.allowStories}
        onChange={(value) =>
          onToggle(
            "allowStories",
            value,
          )
        }
      />

      <FeatureToggle
        title="Allow Shorts"
        description="Allow short-form video creation."
        value={settings.allowShorts}
        onChange={(value) =>
          onToggle(
            "allowShorts",
            value,
          )
        }
      />

      <FeatureToggle
        title="Allow communities"
        description="Allow community creation and access."
        value={settings.allowCommunities}
        onChange={(value) =>
          onToggle(
            "allowCommunities",
            value,
          )
        }
      />

      <FeatureToggle
        title="Allow Live"
        description="Allow live entry points."
        value={settings.allowLive}
        onChange={(value) =>
          onToggle(
            "allowLive",
            value,
          )
        }
      />
    </section>
  );
}

function FeatureToggle({
  title,
  description,
  value,
  onChange,
}: {
  title: string;
  description: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-3xl border border-white/10 bg-[#0f0f12] p-5">
      <div>
        <div className="font-semibold">
          {title}
        </div>

        <div className="mt-1 text-sm text-neutral-500">
          {description}
        </div>
      </div>

      <button
        onClick={() => onChange(!value)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition ${
          value
            ? "bg-white"
            : "bg-neutral-700"
        }`}
        aria-label={title}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full transition ${
            value
              ? "left-6 bg-black"
              : "left-1 bg-white"
          }`}
        />
      </button>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
  alert = false,
}: {
  label: string;
  value: number;
  icon: string;
  alert?: boolean;
}) {
  return (
    <div
      className={`rounded-3xl border p-5 ${
        alert
          ? "border-red-500/30 bg-red-500/5"
          : "border-white/10 bg-[#0f0f12]"
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm text-neutral-500">
          {label}
        </span>

        <span className="text-xl">
          {icon}
        </span>
      </div>

      <div className="mt-3 text-3xl font-black">
        {value.toLocaleString()}
      </div>
    </div>
  );
}

function InfoRow({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl bg-black/20 px-4 py-3">
      <span className="text-sm text-neutral-500">
        {label}
      </span>

      <span className="text-right text-sm font-semibold">
        {value}
      </span>
    </div>
  );
}

function QuickAction({
  title,
  subtitle,
  onClick,
}: {
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-left hover:bg-white/5"
    >
      <div>
        <div className="text-sm font-semibold">
          {title}
        </div>

        <div className="mt-1 text-xs text-neutral-500">
          {subtitle}
        </div>
      </div>

      <span className="text-neutral-500">
        →
      </span>
    </button>
  );
}

function AdminAvatar({
  letter,
  imageUrl,
  large = false,
}: {
  letter: string;
  imageUrl?: string;
  large?: boolean;
}) {
  const size = large
    ? "h-14 w-14 text-lg"
    : "h-10 w-10 text-sm";

  if (imageUrl) {
    return (
      <div
        className={`overflow-hidden rounded-full ${size}`}
      >
        <img
          src={imageUrl}
          alt=""
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 via-purple-500 to-blue-500 font-bold text-white ${size}`}
    >
      {letter?.toUpperCase() || "U"}
    </div>
  );
}

function EmptyAdmin({
  title,
  text,
}: {
  title: string;
  text: string;
}) {
  return (
    <div className="rounded-3xl border border-white/10 bg-[#0f0f12] p-10 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/5 text-xl">
        ✦
      </div>

      <h2 className="mt-4 font-bold">
        {title}
      </h2>

      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-neutral-500">
        {text}
      </p>
    </div>
  );
}
