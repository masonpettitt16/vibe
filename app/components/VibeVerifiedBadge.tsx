export default function VibeVerifiedBadge() {
  return (
    <span
      aria-label="Vibe Verified"
      className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-blue-500 text-white"
      title="Vibe Verified"
    >
      <svg aria-hidden="true" className="h-3 w-3" viewBox="0 0 16 16" fill="none">
        <path
          d="m3.5 8.2 2.7 2.7 6.3-6.1"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2.2"
        />
      </svg>
    </span>
  );
}
