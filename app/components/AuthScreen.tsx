"use client";

import { FormEvent, useState } from "react";
import {
  loginUser,
  resetPassword,
} from "../../lib/auth";

type AuthMode = "login" | "forgot";

function friendlyAuthError(error: unknown) {
  const code = error && typeof error === "object" && "code" in error
    ? String(error.code)
    : "";

  const messages: Record<string, string> = {
    "auth/email-already-in-use": "An account already exists for that email.",
    "auth/invalid-credential": "That email or password is incorrect.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/weak-password": "Use a password with at least 6 characters.",
    "auth/user-not-found": "That email or password is incorrect.",
    "auth/too-many-requests": "Too many attempts. Please try again later.",
  };

  return messages[code] ?? (error instanceof Error ? error.message : "Something went wrong. Please try again.");
}

export default function AuthScreen() {
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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

    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }

    if (mode === "forgot") {
      setLoading(true);
      try {
        await resetPassword(email);
        setMessage("Password reset instructions are on their way.");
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
      await loginUser(email, password);
    } catch (submitError) {
      setError(friendlyAuthError(submitError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-neutral-950 px-4 py-10 text-black">
      <section className="w-full max-w-md rounded-[28px] bg-white p-6 shadow-2xl sm:p-8">
        <div className="mb-8">
          <div className="text-4xl font-black tracking-[-.06em]">vibe</div>
          <p className="mt-2 text-sm text-neutral-500">
            Your people. Your world.
          </p>
        </div>

        <div className="mb-6 flex rounded-full bg-neutral-100 p-1 text-sm font-semibold">
          <button
            onClick={() => switchMode("login")}
            className={`flex-1 rounded-full px-4 py-2.5 ${mode === "login" ? "bg-white shadow-sm" : "text-neutral-500"}`}
          >
            Sign In
          </button>
          <div className="flex-1 rounded-full px-4 py-2.5 text-center text-neutral-400">
            Sign Up
          </div>
        </div>

        <h1 className="text-2xl font-bold">
          {mode === "forgot" ? "Reset your password" : "Welcome back to Vibe"}
        </h1>
        <p className="mt-1 text-sm text-neutral-500">
          {mode === "forgot" ? "Enter your email and we will send a reset link." : "Use your Vibe account to continue."}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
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

          {mode !== "forgot" && (
            <label className="block text-sm font-semibold">
              Password
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-1.5 w-full rounded-xl bg-neutral-100 px-4 py-3 font-normal outline-none ring-blue-500 focus:ring-2"
                placeholder="At least 6 characters"
                autoComplete="current-password"
              />
            </label>
          )}

          {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          {message && <p className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-700">{message}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-black py-3.5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Please wait..." : mode === "forgot" ? "Send reset email" : "Sign In"}
          </button>
        </form>

        <div className="mt-5 text-center text-sm">
          {mode === "forgot" ? (
            <button onClick={() => switchMode("login")} className="font-semibold text-blue-600">Back to Sign In</button>
          ) : (
            <button onClick={() => switchMode("forgot")} className="text-neutral-500 hover:text-black">Forgot password?</button>
          )}
        </div>
      </section>
    </main>
  );
}

