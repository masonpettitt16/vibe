import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://vibe-eibgliaz9-nova-labs7.vercel.app";

  return [
    {
      url: baseUrl,
    },
    {
      url: `${baseUrl}/explore`,
    },
    {
      url: `${baseUrl}/communities`,
    },
  ];
}
