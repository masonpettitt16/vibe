"use client";

import { FormEvent, useState } from "react";
import {
  loginUser,
  registerUser,
  resetPassword,
} from "../../lib/auth";

type AuthMode = "login" | "signup" | "forgot";

function friendlyAuthError(error: unknown) {
  const code =
    error && typeof error === "object" && "code" in error
      ? String(error.code)
      : "";

  const messages: Record<string, string> = {
    "auth/email-already-in-use": "An account already exists for that email.",
    "auth/invalid-credential": "That email or password is incorrect.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/weak-password": "Use a password with at least 6 characters.",
    "auth/user-not-found": "That email or password is incorrect.",
    "auth/too-many-requests":
      "Too many attempts. Please try again later.",
  };

  return (
    messages[code] ??
    (error instanceof Error
      ? error.message
      : "Something went wrong. Please try again.")
  );
}

export default function AuthScreen() {
  const [mode, setMode] = useState<AuthMode>("login");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setMessage("");
    setError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setMessage("");
    setError("");

    const trimmedEmail = email.trim();
    const trimmedUsername = username.trim();
    const trimmedDisplayName = displayName.trim();

    if (!trimmedEmail) {
      setError("Enter your email address.");
      return;
    }

    if (mode === "forgot") {
      setLoading(true);

      try {
        await resetPassword(trimmedEmail);
        setMessage("Password reset instructions are on their way.");
      } catch (submitError) {
        setError(friendlyAuthError(submitError));
      } finally {
        setLoading(false);
      }

      return;
    }

    if (mode === "signup") {
      if (!trimmedDisplayName) {
        setError("Enter your display name.");
        return;
      }

      if (!trimmedUsername) {
        setError("Choose a username.");
        return;
      }

      if (!/^[a-zA-Z0-9._-]{3,30}$/.test(trimmedUsername)) {
        setError(
          "Username must be 3–30 characters and use only letters, numbers, dots, underscores, or hyphens.",
        );
        return;
      }

      if (password.length < 6) {
        setError("Use a password with at least 6 characters.");
        return;
      }

      setLoading(true);

      try {
        await registerUser({
          email: trimmedEmail,
          password,
          username: trimmedUsername,
          displayName: trimmedDisplayName,
        });
      } catch (submitError) {
        setError(friendlyAuthError(submitError));
      } finally {
        setLoading(false);
      }

      return;
    }

    if (!password) {
      setError("Enter your password.");
      return;
    }

    setLoading(true);

    try {
      await loginUser(trimmedEmail, password);
    } catch (submitError) {
      setError(friendlyAuthError(submitError));
    } finally {
      setLoading(false);
    }
  }

  const isSignup = mode === "signup";
  const isForgot = mode === "forgot";

  return (
    <main className="flex min-h-screen items-center justify-center bg-neutral-950 px-4 py-10 text-black">
      <section className="w-full max-w-md rounded-[28px] bg-white p-6 shadow-2xl sm:p-8">
        <div className="mb-8">
          <div className="text-4xl font-black tracking-[-.06em]">
            vibe
          </div>

          <p className="mt-2 text-sm text-neutral-500">
            Your people. Your world.
          </p>
        </div>

        {!isForgot && (
          <div className="mb-6 flex rounded-full bg-neutral-100 p-1 text-sm font-semibold">
            <button
              type="button"
              onClick={() => switchMode("login")}
              className={`flex-1 rounded-full px-4 py-2.5 ${
                mode === "login"
                  ? "bg-white shadow-sm"
                  : "text-neutral-500"
              }`}
            >
              Sign In
            </button>

            <button
              type="button"
              onClick={() => switchMode("signup")}
              className={`flex-1 rounded-full px-4 py-2.5 ${
                mode === "signup"
                  ? "bg-white shadow-sm"
                  : "text-neutral-500"
              }`}
            >
              Sign Up
            </button>
          </div>
        )}

        <h1 className="text-2xl font-bold">
          {isForgot
            ? "Reset your password"
            : isSignup
              ? "Create your Vibe account"
              : "Welcome back to Vibe"}
        </h1>

        <p className="mt-1 text-sm text-neutral-500">
          {isForgot
            ? "Enter your email and we will send a reset link."
            : isSignup
              ? "Create your account to join Vibe."
              : "Use your Vibe account to continue."}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {isSignup && (
            <>
              <label className="block text-sm font-semibold">
                Display name

                <input
                  type="text"
                  value={displayName}
                  onChange={(event) =>
                    setDisplayName(event.target.value)
                  }
                  className="mt-1.5 w-full rounded-xl bg-neutral-100 px-4 py-3 font-normal outline-none ring-blue-500 focus:ring-2"
                  placeholder="Your name"
                  autoComplete="name"
                />
              </label>

              <label className="block text-sm font-semibold">
                Username

                <div className="mt-1.5 flex items-center rounded-xl bg-neutral-100 px-4 ring-blue-500 focus-within:ring-2">
                  <span className="text-neutral-400">@</span>

                  <input
                    type="text"
                    value={username}
                    onChange={(event) =>
                      setUsername(event.target.value)
                    }
                    className="w-full bg-transparent px-2 py-3 font-normal outline-none"
                    placeholder="username"
                    autoComplete="username"
                  />
                </div>
              </label>
            </>
          )}

          <label className="block text-sm font-semibold">
            Email

            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1.5 w-full rounded-xl bg-neutral-100 px-4 py-3 font-normal outline-none ring-blue-500 focus:ring-2"
              placeholder="you@example.com"
              autoComplete="email"
            />
          </label>

          {!isForgot && (
            <label className="block text-sm font-semibold">
              Password

              <input
                type="password"
                value={password}
                onChange={(event) =>
                  setPassword(event.target.value)
                }
                className="mt-1.5 w-full rounded-xl bg-neutral-100 px-4 py-3 font-normal outline-none ring-blue-500 focus:ring-2"
                placeholder={
                  isSignup
                    ? "At least 6 characters"
                    : "Your password"
                }
                autoComplete={
                  isSignup ? "new-password" : "current-password"
                }
              />
            </label>
          )}

          {error && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          {message && (
            <p className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-700">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-black py-3.5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading
              ? "Please wait..."
              : isForgot
                ? "Send reset email"
                : isSignup
                  ? "Create account"
                  : "Sign In"}
          </button>
        </form>

        <div className="mt-5 text-center text-sm">
          {isForgot ? (
            <button
              type="button"
              onClick={() => switchMode("login")}
              className="font-semibold text-blue-600"
            >
              Back to Sign In
            </button>
          ) : (
            <button
              type="button"
              onClick={() => switchMode("forgot")}
              className="text-neutral-500 hover:text-black"
            >
              Forgot password?
            </button>
          )}
        </div>
      </section>
    </main>
  );
}