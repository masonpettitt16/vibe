"use client";

import { useMemo, useState } from "react";

export type StoryItem = {
  id: string;
  userId: string;
  username: string;
  name: string;
  avatarUrl?: string;
  mediaUrl?: string;
  text?: string;
  createdAt: string;
  expiresAt: string;
};

export type StatusItem = {
  id: string;
  userId: string;
  username: string;
  text: string;
  createdAt: string;
  color?: string;
};

export const defaultStories: StoryItem[] = [
  {
    id: "story-1",
    userId: "u1",
    username: "mason",
    name: "mason",
    avatarUrl:
      "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80",
    mediaUrl:
      "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=80",
    text: "golden hour",
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "story-2",
    userId: "u2",
    username: "ava",
    name: "ava",
    avatarUrl:
      "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=200&q=80",
    mediaUrl:
      "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1200&q=80",
    text: "campus vibes",
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  },
];

export const defaultStatuses: StatusItem[] = [
  {
    id: "status-1",
    userId: "u1",
    username: "mason",
    text: "studying for finals",
    createdAt: new Date().toISOString(),
    color: "from-violet-500 to-blue-500",
  },
  {
    id: "status-2",
    userId: "u2",
    username: "ava",
    text: "on my way to the studio",
    createdAt: new Date().toISOString(),
    color: "from-pink-500 to-orange-400",
  },
];

export function formatTimeAgo(value: string) {
  const diffMs = Date.now() - new Date(value).getTime();
  const diffMinutes = Math.max(1, Math.round(diffMs / 60000));

  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.round(diffHours / 24);
  return `${diffDays}d ago`;
}

export function isStoryExpired(story: StoryItem) {
  return new Date(story.expiresAt).getTime() <= Date.now();
}

export async function createStory(payload: Partial<StoryItem>) {
  return payload;
}

export function getVisibleStories(stories: StoryItem[] = defaultStories) {
  return stories.filter((story) => !isStoryExpired(story));
}

export default function StoriesDemo() {
  const [stories] = useState(defaultStories);
  useMemo(() => stories[0], [stories]);

  return null;
}
