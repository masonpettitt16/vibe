import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  getDoc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "./firebase";

const idFor = (...parts: string[]) =>
  parts
    .map((part) => encodeURIComponent(part))
    .join("__");

const CLOUDINARY_CLOUD_NAME =
  process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

const CLOUDINARY_UPLOAD_PRESET =
  process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;

async function uploadToCloudinary(
  file: File,
  folder: string,
): Promise<string> {
  if (
    !CLOUDINARY_CLOUD_NAME ||
    !CLOUDINARY_UPLOAD_PRESET
  ) {
    throw new Error(
      "Cloudinary is not configured. Check .env.local.",
    );
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append(
    "upload_preset",
    CLOUDINARY_UPLOAD_PRESET,
  );
  formData.append("folder", folder);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/auto/upload`,
    {
      method: "POST",
      body: formData,
    },
  );

  if (!response.ok) {
    const errorText = await response.text();

    throw new Error(
      `Cloudinary upload failed: ${errorText}`,
    );
  }

  const data = (await response.json()) as {
    secure_url?: string;
  };

  if (!data.secure_url) {
    throw new Error(
      "Cloudinary upload succeeded but no media URL was returned.",
    );
  }

  return data.secure_url;
}

export type CommentRecord = {
  id: string;
  postId: string;
  authorId: string;
  authorUsername: string;
  text: string;
  parentCommentId?: string | null;
  createdAt?: {
    seconds: number;
  };
};

export type MessageRecord = {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  mediaUrl?: string;
  mediaType?: "image" | "video";
  replyTo?: {
    messageId: string;
    text: string;
    senderId: string;
  } | null;
  reactions?: Record<string, string>;
  createdAt?: {
    seconds: number;
  };
};

export async function toggleLike(
  userId: string,
  postId: string,
  liked: boolean,
) {
  const likeRef = doc(
    db,
    "likes",
    idFor(userId, postId),
  );

  if (liked) {
    await deleteDoc(likeRef);
  } else {
    await setDoc(likeRef, {
      userId,
      postId,
      createdAt: serverTimestamp(),
    });
  }
}

export async function toggleSave(
  userId: string,
  postId: string,
  saved: boolean,
) {
  const saveRef = doc(
    db,
    "saves",
    idFor(userId, postId),
  );

  if (saved) {
    await deleteDoc(saveRef);
  } else {
    await setDoc(saveRef, {
      userId,
      postId,
      createdAt: serverTimestamp(),
    });
  }
}

export async function getUserPostIds(
  collectionName: "likes" | "saves",
  userId: string,
) {
  const snapshot = await getDocs(
    query(
      collection(db, collectionName),
      where("userId", "==", userId),
    ),
  );

  return snapshot.docs.map((item) =>
    String(item.data().postId),
  );
}

export async function toggleFollow(
  followerId: string,
  followingId: string,
  following: boolean,
) {
  const followRef = doc(
    db,
    "follows",
    idFor(followerId, followingId),
  );

  if (following) {
    await deleteDoc(followRef);
  } else {
    await setDoc(followRef, {
      followerId,
      followingId,
      createdAt: serverTimestamp(),
    });
  }
}

export async function getFollowingIds(
  followerId: string,
) {
  const snapshot = await getDocs(
    query(
      collection(db, "follows"),
      where(
        "followerId",
        "==",
        followerId,
      ),
    ),
  );

  return snapshot.docs.map((item) =>
    String(item.data().followingId),
  );
}

export async function createComment({
  postId,
  authorId,
  authorUsername,
  text,
  parentCommentId = null,
}: Omit<
  CommentRecord,
  "id" | "createdAt"
>) {
  return addDoc(
    collection(db, "comments"),
    {
      postId,
      authorId,
      authorUsername,
      text,
      parentCommentId,
      createdAt: serverTimestamp(),
    },
  );
}

export type CreatePostInput = {
  authorId: string;
  caption: string;
  imageUrl?: string;
  videoUrl?: string;
  mediaType?: "image" | "video";
  visibility?: "public" | "school" | "friends";
};

export async function createPost({
  authorId,
  caption,
  imageUrl,
  videoUrl,
  mediaType,
  visibility = "public",
}: CreatePostInput) {
  return addDoc(collection(db, "posts"), {
    authorId,
    caption,
    imageUrl:
      imageUrl ?? null,
    videoUrl:
      videoUrl ?? null,
    mediaType:
      mediaType ?? null,
    likeCount: 0,
    commentCount: 0,
    createdAt: serverTimestamp(),
    visibility,
  });
}

export async function uploadPostMedia(
  userId: string,
  file: File,
): Promise<{
  url: string;
  mediaType: "image" | "video";
}> {
  const isVideo =
    file.type.startsWith("video/");

  const url =
    await uploadToCloudinary(
      file,
      `vibe/users/${userId}/posts`,
    );

  return {
    url,
    mediaType: isVideo
      ? "video"
      : "image",
  };
}

export async function uploadStoryMedia(
  userId: string,
  file: File,
): Promise<{
  url: string;
  mediaType: "image" | "video";
}> {
  const isVideo = file.type.startsWith("video/");

  const url = await uploadToCloudinary(
    file,
    `vibe/users/${userId}/stories`,
  );

  return {
    url,
    mediaType: isVideo ? "video" : "image",
  };
}

export async function uploadCommunityMedia(
  userId: string,
  communityId: string,
  file: File,
): Promise<{
  url: string;
  mediaType: "image" | "video";
}> {
  const isVideo =
    file.type.startsWith("video/");

  const url =
    await uploadToCloudinary(
      file,
      `vibe/users/${userId}/communities/${communityId}`,
    );

  return {
    url,
    mediaType: isVideo
      ? "video"
      : "image",
  };
}

export async function uploadChatBackground(
  userId: string,
  conversationId: string,
  file: File,
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Chat backgrounds must be images.");
  }

  return uploadToCloudinary(
    file,
    `vibe/users/${userId}/chat-backgrounds/${conversationId}`,
  );
}

export async function uploadMessageMedia(
  userId: string,
  conversationId: string,
  file: File,
): Promise<{
  url: string;
  mediaType: "image" | "video";
}> {
  const isVideo =
    file.type.startsWith("video/");

  const url =
    await uploadToCloudinary(
      file,
      `vibe/users/${userId}/messages/${conversationId}`,
    );

  return {
    url,
    mediaType: isVideo
      ? "video"
      : "image",
  };
}

export function subscribeToComments(
  postId: string,
  onChange: (
    comments: CommentRecord[],
  ) => void,
): Unsubscribe {
  return onSnapshot(
    query(
      collection(db, "comments"),
      where(
        "postId",
        "==",
        postId,
      ),
      orderBy(
        "createdAt",
        "asc",
      ),
    ),
    (snapshot) =>
      onChange(
        snapshot.docs.map(
          (item) => ({
            id: item.id,
            ...item.data(),
          }) as CommentRecord,
        ),
      ),
  );
}

export async function createModerationRecord({
  type,
  userId,
  targetUserId,
  postId,
  reason,
}: {
  type:
    | "block"
    | "hide"
    | "report";
  userId: string;
  targetUserId?: string;
  postId?: string;
  reason?: string;
}) {
  const collectionName =
    type === "block"
      ? "blocks"
      : type === "hide"
        ? "hiddenPosts"
        : "reports";

  return addDoc(
    collection(db, collectionName),
    {
      userId,
      targetUserId:
        targetUserId ?? null,
      postId:
        postId ?? null,
      reason:
        reason ?? "User action",
      status:
        type === "report"
          ? "open"
          : "active",
      createdAt:
        serverTimestamp(),
    },
  );
}

export async function getUserModerationIds(
  userId: string,
  collectionName:
    | "blocks"
    | "hiddenPosts",
) {
  const snapshot = await getDocs(
    query(
      collection(
        db,
        collectionName,
      ),
      where(
        "userId",
        "==",
        userId,
      ),
    ),
  );

  return snapshot.docs.map(
    (item) =>
      String(
        item.data()
          .postId ??
          item.data()
            .targetUserId,
      ),
  );
}

export async function getUserProfileState(
  userId: string,
) {
  const snapshot = await getDocs(
    query(
      collection(db, "users"),
      where(
        "uid",
        "==",
        userId,
      ),
      limit(1),
    ),
  );

  return snapshot.empty
    ? null
    : snapshot.docs[0].data();
}

export async function saveProfileState(
  userId: string,
  profile: Record<string, unknown>,
) {
  await setDoc(
    doc(db, "users", userId),
    {
      ...profile,
      updatedAt:
        serverTimestamp(),
    },
    { merge: true },
  );
}

export async function saveUserSettings(
  userId: string,
  settings: Record<string, unknown>,
) {
  await setDoc(
    doc(
      db,
      "settings",
      userId,
    ),
    {
      ...settings,
      updatedAt:
        serverTimestamp(),
    },
    { merge: true },
  );
}

export async function uploadProfileImage(
  userId: string,
  file: File,
  kind:
    | "avatar"
    | "background",
) {
  const url =
    await uploadToCloudinary(
      file,
      `vibe/users/${userId}/profile`,
    );

  return url;
}

/*
 * Unsigned Cloudinary uploads don't give the browser
 * permission to delete a previously uploaded asset.
 *
 * For now, profile images are replaced by saving the
 * newest URL in Firestore. Real deletion can be added
 * later through a protected server-side endpoint that
 * keeps the Cloudinary API secret private.
 */
export async function removeProfileImage(
  _userId: string,
  _kind:
    | "avatar"
    | "background",
) {
  return;
}

export async function getOrCreateConversation(
  userId: string,
  otherUserId: string,
) {
  const conversationId = [
    userId,
    otherUserId,
  ]
    .sort()
    .join("__");

  await setDoc(
    doc(
      db,
      "conversations",
      conversationId,
    ),
    {
      participantIds: [
        userId,
        otherUserId,
      ],
      updatedAt:
        serverTimestamp(),
      unreadCounts: {},
    },
    { merge: true },
  );

  return conversationId;
}

export async function sendMessage(
  conversationId: string,
  senderId: string,
  text: string,
  mediaUrl?: string,
  mediaType?:
    | "image"
    | "video",
  replyTo?: {
    messageId: string;
    text: string;
    senderId: string;
  },
) {
  await addDoc(
    collection(
      db,
      "conversations",
      conversationId,
      "messages",
    ),
    {
      senderId,
      text,
      type:
        mediaType ??
        "text",
      mediaUrl:
        mediaUrl ?? null,
      mediaType:
        mediaType ?? null,
      createdAt:
        serverTimestamp(),
      reactions: {},
      replyTo: replyTo ?? null,
    },
  );

  try {
    const conversationSnapshot = await getDoc(
      doc(db, "conversations", conversationId),
    );
    const participantIds =
      (conversationSnapshot.data()?.participantIds as string[] | undefined) ?? [];

    const conversationUpdates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
      lastMessage:
        mediaType === "image"
          ? "📷 Photo"
          : mediaType === "video"
            ? "🎥 Video"
            : text,
    };

    participantIds.forEach((participantId) => {
      if (participantId !== senderId) {
        conversationUpdates[`unreadCounts.${participantId}`] = increment(1);
      }
    });

    await updateDoc(
      doc(db, "conversations", conversationId),
      conversationUpdates,
    );

    await Promise.all(
      participantIds
        .filter((participantId) => participantId !== senderId)
        .map((participantId) =>
          createNotification(participantId, "message", senderId, conversationId),
        ),
    );
  } catch (error) {
    // The message itself has already been written successfully.
    // Keep sending functional even if metadata or notifications fail.
    console.warn("Could not update conversation metadata:", error);
  }
}

export function subscribeToMessages(
  conversationId: string,
  onChange: (
    messages: MessageRecord[],
  ) => void,
): Unsubscribe {
  return onSnapshot(
    query(
      collection(
        db,
        "conversations",
        conversationId,
        "messages",
      ),
      orderBy(
        "createdAt",
        "asc",
      ),
    ),
    (snapshot) =>
      onChange(
        snapshot.docs.map(
          (item) =>
            ({
              id: item.id,
              conversationId,
              ...item.data(),
            }) as MessageRecord,
        ),
      ),
  );
}

export async function createCommunity({
  name,
  description,
  ownerId,
  privacy = "public",
}: {
  name: string;
  description: string;
  ownerId: string;
  privacy?:
    | "public"
    | "private";
}) {
  const community =
    await addDoc(
      collection(
        db,
        "communities",
      ),
      {
        name,
        description,
        ownerId,
        moderatorIds: [
          ownerId,
        ],
        memberCount: 1,
        rules: [],
        privacy,
        reportIds: [],
        createdAt:
          serverTimestamp(),
      },
    );

  await setDoc(
    doc(
      db,
      "communityMembers",
      idFor(
        community.id,
        ownerId,
      ),
    ),
    {
      communityId:
        community.id,
      userId:
        ownerId,
      role: "owner",
      createdAt:
        serverTimestamp(),
    },
  );

  return community.id;
}

export async function deleteCommunity(communityId: string, ownerId: string) {
  await deleteDoc(doc(db, "communityMembers", idFor(communityId, ownerId)));
  await deleteDoc(doc(db, "communities", communityId));
}

export async function updateCommunity(
  communityId: string,
  updates: {
    name?: string;
    description?: string;
    privacy?: "public" | "private";
  },
) {
  await updateDoc(doc(db, "communities", communityId), {
    ...updates,
    updatedAt: serverTimestamp(),
  });
}

export async function toggleCommunityMembership(
  communityId: string,
  userId: string,
  joined: boolean,
) {
  const membershipRef =
    doc(
      db,
      "communityMembers",
      idFor(
        communityId,
        userId,
      ),
    );

  if (joined) {
    await deleteDoc(
      membershipRef,
    );
  } else {
    await setDoc(
      membershipRef,
      {
        communityId,
        userId,
        role: "member",
        createdAt:
          serverTimestamp(),
      },
    );
  }
}

export async function createNotification(
  userId: string,
  type: string,
  actorId: string,
  targetId?: string,
) {
  return addDoc(
    collection(
      db,
      "notifications",
    ),
    {
      userId,
      actorId,
      type,
      targetId:
        targetId ?? null,
      read: false,
      createdAt:
        serverTimestamp(),
    },
  );
}

export type NotificationRecord = {
  id: string;
  type: string;
  actorId: string;
  targetId?: string | null;
  read: boolean;
  createdAt?: {
    seconds: number;
  };
};

export function subscribeToNotifications(
  userId: string,
  onChange: (
    items: NotificationRecord[],
  ) => void,
): Unsubscribe {
  return onSnapshot(
    query(
      collection(
        db,
        "notifications",
      ),
      where(
        "userId",
        "==",
        userId,
      ),
      orderBy(
        "createdAt",
        "desc",
      ),
      limit(50),
    ),
    (snapshot) =>
      onChange(
        snapshot.docs.map(
          (item) =>
            ({
              id: item.id,
              ...item.data(),
            }) as NotificationRecord,
        ),
      ),
  );
}

export type PostRecord = {
  id: string;
  authorId: string;
  authorUsername: string;
  authorName: string;
  school?: string;
  caption: string;
  likeCount: number;
  commentCount: number;
  visibility:
    | "public"
    | "school"
    | "friends";
  imageUrl?: string | null;
  videoUrl?: string | null;
  mediaType?:
    | "image"
    | "video"
    | null;
  createdAt?: {
    seconds: number;
  };
};

export function subscribeToPosts(
  onChange: (
    posts: PostRecord[],
  ) => void,
  onError?: (
    error: Error,
  ) => void,
): Unsubscribe {
  const postsQuery = query(
    collection(db, "posts"),
    orderBy(
      "createdAt",
      "desc",
    ),
  );

  return onSnapshot(
    postsQuery,
    (snapshot) => {
      onChange(
        snapshot.docs.map(
          (item) => ({
            id: item.id,
            ...item.data(),
          }) as PostRecord,
        ),
      );
    },
    (error) => {
      onError?.(error);
    },
  );
}
