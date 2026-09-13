import {
  createUserWithEmailAndPassword,
  deleteUser,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import { auth, db } from "./firebase";

export async function isUsernameAvailable(
  username: string,
  currentUid?: string,
) {
  const usernameQuery = query(
    collection(db, "users"),
    where("username", "==", username.toLowerCase()),
    limit(1),
  );

  const snapshot = await getDocs(usernameQuery);

  return (
    snapshot.empty ||
    snapshot.docs.every((item) => item.id === currentUid)
  );
}

export async function registerUser({
  email,
  password,
  username,
  displayName,
}: {
  email: string;
  password: string;
  username: string;
  displayName: string;
}) {
  const normalizedUsername = username.trim().toLowerCase();

  // Create the Firebase Auth account first so the new user
  // is signed in before we check Firestore.
  const credential = await createUserWithEmailAndPassword(
    auth,
    email.trim(),
    password,
  );

  try {
    const available = await isUsernameAvailable(
      normalizedUsername,
      credential.user.uid,
    );

    if (!available) {
      await deleteUser(credential.user);
      throw new Error("That username is already taken.");
    }

    await updateProfile(credential.user, {
      displayName: displayName.trim(),
    });

    await setDoc(doc(db, "users", credential.user.uid), {
      uid: credential.user.uid,
      email: credential.user.email,
      username: normalizedUsername,
      displayName: displayName.trim(),
      createdAt: serverTimestamp(),
      vibeVerified: false,
      schoolVerified: false,
      schoolBadge: null,
      onboardingComplete: false,
    });

    return credential.user;
  } catch (error) {
    // If something goes wrong before the profile is created,
    // remove the newly-created Auth account so we don't leave
    // an unusable account behind.
    if (auth.currentUser?.uid === credential.user.uid) {
      try {
        await deleteUser(credential.user);
      } catch {
        // Keep the original error.
      }
    }

    throw error;
  }
}

export async function getUserProfile(uid: string) {
  const snapshot = await getDoc(doc(db, "users", uid));
  return snapshot.exists() ? snapshot.data() : null;
}

export async function completeOnboarding({
  uid,
  email,
  username,
  displayName,
  age,
  school,
  interests,
}: {
  uid: string;
  email: string | null;
  username: string;
  displayName: string;
  age: number;
  school: {
    id: string;
    name: string;
    badge: string | null;
  } | null;
  interests: string[];
}) {
  const normalizedUsername = username.trim().toLowerCase();
  const available = await isUsernameAvailable(
    normalizedUsername,
    uid,
  );

  if (!available) {
    throw new Error("That username is already taken.");
  }

  await setDoc(
    doc(db, "users", uid),
    {
      email,
      username: normalizedUsername,
      displayName: displayName.trim(),
      privateProfile: {
        age,
        ageVisible: false,
      },
      school: school
        ? {
            id: school.id,
            name: school.name,
            badge: school.badge,
            verification: {
              status: "unverified",
              verifiedAt: null,
            },
            administrators: [],
            moderators: [],
            privacy: {
              directoryVisibility: "private",
              allowMemberContact: false,
            },
          }
        : null,
      interests,
      onboardingComplete: true,
    },
    { merge: true },
  );
}

export function loginUser(email: string, password: string) {
  return signInWithEmailAndPassword(
    auth,
    email.trim(),
    password,
  );
}

export function resetPassword(email: string) {
  return sendPasswordResetEmail(auth, email.trim());
}

export function logoutUser() {
  return signOut(auth);
}