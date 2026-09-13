"use client";

import { useMemo, useState } from "react";
import type { User } from "firebase/auth";
import { completeOnboarding } from "../../lib/auth";
import { schoolOptions, type SchoolOption } from "../../lib/schools";

const interestOptions = ["Music", "Gaming", "School Life", "Creative", "Sports", "Tech"];

export default function OnboardingScreen({
  user,
  initialUsername = "",
  initialDisplayName = "",
  onComplete,
}: {
  user: User;
  initialUsername?: string;
  initialDisplayName?: string;
  onComplete: () => void;
}) {
  const [username, setUsername] = useState(initialUsername);
  const [displayName, setDisplayName] = useState(initialDisplayName || user.displayName || "");
  const [age, setAge] = useState("");
  const [school, setSchool] = useState<SchoolOption | null>(null);
  const [schoolSearch, setSchoolSearch] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const filteredSchools = useMemo(() => {
    const query = schoolSearch.trim().toLowerCase();
    return query
      ? schoolOptions.filter((option) => option.name.toLowerCase().includes(query))
      : schoolOptions;
  }, [schoolSearch]);

  function toggleInterest(interest: string) {
    setInterests((current) =>
      current.includes(interest)
        ? current.filter((item) => item !== interest)
        : [...current, interest],
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const numericAge = Number(age);

    if (!displayName.trim() || !username.trim()) {
      setError("Add a display name and username to continue.");
      return;
    }

    if (!Number.isInteger(numericAge) || numericAge < 13 || numericAge > 120) {
      setError("Enter a whole-number age between 13 and 120.");
      return;
    }

    setLoading(true);
    try {
      await completeOnboarding({
        uid: user.uid,
        email: user.email,
        username,
        displayName,
        age: numericAge,
        school,
        interests,
      });
      onComplete();
   } catch (submitError) {
  console.error("Onboarding failed:", submitError);

  const code =
    submitError &&
    typeof submitError === "object" &&
    "code" in submitError
      ? String(submitError.code)
      : "";

  const message =
    submitError instanceof Error
      ? submitError.message
      : String(submitError);

  setError(`Could not save: ${code || message}`);
} finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-neutral-950 px-4 py-10 text-black">
      <section className="w-full max-w-xl rounded-[28px] bg-white p-6 shadow-2xl sm:p-8">
        <div className="text-4xl font-black tracking-[-.06em]">vibe</div>
        <p className="mt-2 text-sm text-neutral-500">A few details to make Vibe feel like yours.</p>
        <h1 className="mt-8 text-2xl font-bold">Finish your profile</h1>
        <p className="mt-1 text-sm text-neutral-500">Your age stays private. School is completely optional.</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold">
              Display name
              <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} className="mt-1.5 w-full rounded-xl bg-neutral-100 px-4 py-3 font-normal outline-none ring-blue-500 focus:ring-2" />
            </label>
            <label className="block text-sm font-semibold">
              Username
              <input value={username} onChange={(event) => setUsername(event.target.value.replace(/[^a-zA-Z0-9_.]/g, ""))} className="mt-1.5 w-full rounded-xl bg-neutral-100 px-4 py-3 font-normal outline-none ring-blue-500 focus:ring-2" />
            </label>
          </div>

          <label className="block text-sm font-semibold">
            Age
            <input type="number" min="13" max="120" value={age} onChange={(event) => setAge(event.target.value)} placeholder="13+" className="mt-1.5 w-full rounded-xl bg-neutral-100 px-4 py-3 font-normal outline-none ring-blue-500 focus:ring-2" />
            <span className="mt-1 block text-xs font-normal text-neutral-500">Only you can access this private profile detail.</span>
          </label>

          <div>
            <label className="block text-sm font-semibold">School <span className="font-normal text-neutral-400">(optional)</span></label>
            {school ? (
              <div className="mt-1.5 flex items-center justify-between rounded-xl bg-neutral-100 px-4 py-3 text-sm">
                <span>{school.name}{school.badge && <span className="ml-2 rounded bg-white px-1.5 py-0.5 text-xs font-semibold text-neutral-600">{school.badge}</span>}</span>
                <button type="button" onClick={() => setSchool(null)} className="font-semibold text-blue-600">Change</button>
              </div>
            ) : (
              <>
                <input value={schoolSearch} onChange={(event) => setSchoolSearch(event.target.value)} placeholder="Search schools" className="mt-1.5 w-full rounded-xl bg-neutral-100 px-4 py-3 font-normal outline-none ring-blue-500 focus:ring-2" />
                <div className="mt-2 max-h-36 overflow-y-auto rounded-xl border">
                  {filteredSchools.map((option) => (
                    <button key={option.id} type="button" onClick={() => { setSchool(option); setSchoolSearch(""); }} className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-neutral-50">
                      {option.name}
                      {option.badge && <span className="text-xs font-semibold text-neutral-500">{option.badge}</span>}
                    </button>
                  ))}
                  {filteredSchools.length === 0 && <p className="p-3 text-sm text-neutral-500">No prototype schools found.</p>}
                </div>
                <button type="button" onClick={() => { setSchool(null); setSchoolSearch(""); }} className="mt-2 text-xs font-semibold text-neutral-500">Skip school</button>
              </>
            )}
          </div>

          <fieldset>
            <legend className="text-sm font-semibold">Interests <span className="font-normal text-neutral-400">(optional)</span></legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {interestOptions.map((interest) => (
                <button key={interest} type="button" onClick={() => toggleInterest(interest)} className={`rounded-full px-3 py-2 text-sm font-semibold ${interests.includes(interest) ? "bg-black text-white" : "bg-neutral-100 text-neutral-600"}`}>
                  {interest}
                </button>
              ))}
            </div>
          </fieldset>

          {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button type="submit" disabled={loading} className="w-full rounded-full bg-black py-3.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60">
            {loading ? "Saving..." : "Continue to Vibe"}
          </button>
        </form>
      </section>
    </main>
  );
}
