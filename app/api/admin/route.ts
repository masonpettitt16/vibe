import { NextRequest, NextResponse } from "next/server";
import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";

export const runtime = "nodejs";

function assertLocal(request: NextRequest) {
  const host = request.headers.get("host")?.split(":")[0] ?? "";
  if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
    throw new Error("Admin API is only available from localhost.");
  }
}

function getAdminDb() {
  const app = getApps()[0] ?? initializeApp({
    credential: applicationDefault(),
  });
  return getFirestore(app);
}

function serialize(value: unknown): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object" && value !== null && "toDate" in value) {
    const date = (value as { toDate?: () => Date }).toDate?.();
    return date instanceof Date ? date.toISOString() : "";
  }
  return "";
}

function userFromDoc(id: string, data: FirebaseFirestore.DocumentData) {
  return {
    uid: id,
    username: typeof data.username === "string" ? data.username : id,
    name: typeof data.displayName === "string" ? data.displayName : typeof data.name === "string" ? data.name : "Vibe user",
    bio: typeof data.bio === "string" ? data.bio : "",
    school: typeof data.school === "string" ? data.school : "",
    avatarUrl: typeof data.avatarUrl === "string" ? data.avatarUrl : undefined,
    backgroundUrl: typeof data.backgroundUrl === "string" ? data.backgroundUrl : undefined,
    verified: data.verified === true,
    privateAccount: data.privateAccount === true,
    suspended: data.suspended === true,
    suspensionReason: typeof data.suspensionReason === "string" ? data.suspensionReason : undefined,
    suspendedAt: serialize(data.suspendedAt) || null,
    suspendedUntil: serialize(data.suspendedUntil) || null,
    vibePlusActive: data.vibePlusActive === true,
    vibePlusSince: serialize(data.vibePlusSince) || null,
  };
}

export async function GET(request: NextRequest) {
  try {
    assertLocal(request);
    if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      return NextResponse.json({ error: "GOOGLE_APPLICATION_CREDENTIALS is not configured in .env.local." }, { status: 500 });
    }

    const db = getAdminDb();
    const [usersSnap, postsSnap, reportsSnap, communitiesSnap, historySnap] = await Promise.all([
      db.collection("users").get(),
      db.collection("posts").orderBy("createdAt", "desc").limit(200).get(),
      db.collection("reports").orderBy("createdAt", "desc").limit(200).get(),
      db.collection("communities").limit(200).get(),
      db.collection("moderationHistory").orderBy("createdAt", "desc").limit(100).get(),
    ]);

    return NextResponse.json({
      users: usersSnap.docs.map((doc) => userFromDoc(doc.id, doc.data())),
      posts: postsSnap.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          authorId: typeof data.authorId === "string" ? data.authorId : "",
          username: typeof data.authorUsername === "string" ? data.authorUsername : "user",
          name: typeof data.authorName === "string" ? data.authorName : "Vibe user",
          school: typeof data.school === "string" ? data.school : "",
          caption: typeof data.caption === "string" ? data.caption : "",
          imageUrl: typeof data.imageUrl === "string" ? data.imageUrl : undefined,
          videoUrl: typeof data.videoUrl === "string" ? data.videoUrl : undefined,
          createdAt: serialize(data.createdAt),
          likes: typeof data.likeCount === "number" ? data.likeCount : 0,
          comments: typeof data.commentCount === "number" ? data.commentCount : 0,
          reposts: 0,
        };
      }),
      reports: reportsSnap.docs.map((doc) => {
        const data = doc.data();
        const targetType = data.targetType === "comment" ? "comment" : "post";
        const targetId = typeof data.targetId === "string" ? data.targetId : undefined;
        return {
          id: doc.id,
          postId: targetType === "post" ? targetId : undefined,
          userId: typeof data.userId === "string" ? data.userId : undefined,
          targetType,
          targetId,
          reason: typeof data.reason === "string" && data.reason ? data.reason : "No reason provided",
          status: data.status === "resolved" ? "resolved" : "open",
          createdAt: serialize(data.createdAt),
        };
      }),
      communities: communitiesSnap.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          name: typeof data.name === "string" ? data.name : "Community",
          description: typeof data.description === "string" ? data.description : "",
          members: typeof data.memberCount === "number" ? data.memberCount : 0,
          private: data.privacy === "private",
          avatarUrl: typeof data.avatarUrl === "string" ? data.avatarUrl : undefined,
        };
      }),
      moderationHistory: historySnap.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          action: typeof data.action === "string" ? data.action : "",
          targetUserId: typeof data.targetUserId === "string" ? data.targetUserId : "",
          targetUsername: typeof data.targetUsername === "string" ? data.targetUsername : "",
          reason: typeof data.reason === "string" ? data.reason : "",
          durationDays: typeof data.durationDays === "number" ? data.durationDays : null,
          suspendedUntil: serialize(data.suspendedUntil) || null,
          createdAt: serialize(data.createdAt) || null,
          actor: typeof data.actor === "string" ? data.actor : "localhost-admin",
        };
      }),
    });
  } catch (error) {
    console.error("Admin bootstrap failed", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Admin request failed." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    assertLocal(request);
    if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      return NextResponse.json({ error: "GOOGLE_APPLICATION_CREDENTIALS is not configured in .env.local." }, { status: 500 });
    }

    const body = await request.json();
    const db = getAdminDb();

    switch (body.action) {
      case "setVerified": {
        if (typeof body.userId !== "string" || typeof body.verified !== "boolean") {
          return NextResponse.json({ error: "Invalid verification request." }, { status: 400 });
        }
        await db.collection("users").doc(body.userId).update({ verified: body.verified, updatedAt: new Date() });
        return NextResponse.json({ ok: true, verified: body.verified });
      }
      case "setSuspended": {
        if (typeof body.userId !== "string" || typeof body.suspended !== "boolean") {
          return NextResponse.json({ error: "Invalid suspension request." }, { status: 400 });
        }

        const auth = getAuth(getApps()[0] ?? initializeApp({
          credential: applicationDefault(),
        }));

        const target = await auth.getUser(body.userId);

        // Do not allow the local moderation control to disable an already
        // privileged admin account by accident.
        if (target.customClaims?.admin === true) {
          return NextResponse.json(
            { error: "Admin accounts cannot be suspended from this panel." },
            { status: 403 },
          );
        }

        const now = new Date();
        const reason =
          typeof body.reason === "string" && body.reason.trim()
            ? body.reason.trim().slice(0, 500)
            : body.suspended
              ? "Policy violation"
              : "Suspension lifted";

        const durationDays =
          typeof body.durationDays === "number" && Number.isFinite(body.durationDays)
            ? body.durationDays
            : null;

        const suspendedUntil =
          body.suspended && durationDays && durationDays > 0
            ? new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000)
            : null;

        await auth.updateUser(body.userId, { disabled: body.suspended });

        await db.collection("users").doc(body.userId).set(
          {
            suspended: body.suspended,
            suspensionReason: reason,
            suspendedAt: body.suspended ? now : null,
            suspendedUntil,
            updatedAt: now,
          },
          { merge: true },
        );

        await db.collection("moderationHistory").add({
          action: body.suspended ? "suspend" : "unsuspend",
          targetUserId: body.userId,
          targetUsername: target.displayName ?? target.email ?? body.userId,
          reason,
          durationDays: body.suspended ? durationDays : null,
          suspendedUntil,
          createdAt: now,
          actor: "localhost-admin",
        });

        return NextResponse.json({
          ok: true,
          suspended: body.suspended,
          suspensionReason: reason,
          suspendedAt: body.suspended ? now.toISOString() : null,
          suspendedUntil: suspendedUntil ? suspendedUntil.toISOString() : null,
        });
      }
      case "setVibePlus": {
        if (typeof body.userId !== "string" || typeof body.active !== "boolean") {
          return NextResponse.json({ error: "Invalid Vibe+ request." }, { status: 400 });
        }

        const now = new Date();
        await db.collection("users").doc(body.userId).set(
          {
            vibePlusActive: body.active,
            vibePlusSince: body.active ? now : null,
            updatedAt: now,
          },
          { merge: true },
        );

        return NextResponse.json({
          ok: true,
          vibePlusActive: body.active,
          vibePlusSince: body.active ? now.toISOString() : null,
        });
      }
      case "resolveReport": {
        if (typeof body.reportId !== "string") return NextResponse.json({ error: "Invalid report ID." }, { status: 400 });
        await db.collection("reports").doc(body.reportId).update({ status: "resolved", resolvedAt: new Date() });
        return NextResponse.json({ ok: true });
      }
      case "deleteReport": {
        if (typeof body.reportId !== "string") return NextResponse.json({ error: "Invalid report ID." }, { status: 400 });
        await db.collection("reports").doc(body.reportId).delete();
        return NextResponse.json({ ok: true });
      }
      case "deletePost": {
        if (typeof body.postId !== "string") return NextResponse.json({ error: "Invalid post ID." }, { status: 400 });
        await db.collection("posts").doc(body.postId).delete();
        return NextResponse.json({ ok: true });
      }
      case "deleteComment": {
        if (typeof body.commentId !== "string") return NextResponse.json({ error: "Invalid comment ID." }, { status: 400 });
        await db.collection("comments").doc(body.commentId).delete();
        return NextResponse.json({ ok: true });
      }
      default:
        return NextResponse.json({ error: "Unknown admin action." }, { status: 400 });
    }
  } catch (error) {
    console.error("Admin action failed", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Admin action failed." }, { status: 500 });
  }
}
