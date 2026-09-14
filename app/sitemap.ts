import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://vibe-social-platform.vercel.app";

  return [
    { url: baseUrl },
    { url: `${baseUrl}/explore` },
    { url: `${baseUrl}/communities` },
  ];
}