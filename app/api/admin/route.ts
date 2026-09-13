import { NextRequest, NextResponse } from "next/server";
import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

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
  };
}

export async function GET(request: NextRequest) {
  try {
    assertLocal(request);
    if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      return NextResponse.json({ error: "GOOGLE_APPLICATION_CREDENTIALS is not configured in .env.local." }, { status: 500 });
    }

    const db = getAdminDb();
    const [usersSnap, postsSnap, reportsSnap, communitiesSnap] = await Promise.all([
      db.collection("users").get(),
      db.collection("posts").orderBy("createdAt", "desc").limit(200).get(),
      db.collection("reports").orderBy("createdAt", "desc").limit(200).get(),
      db.collection("communities").limit(200).get(),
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
