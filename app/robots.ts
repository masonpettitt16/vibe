import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = "https://vibe-eibgliaz9-nova-labs7.vercel.app";

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/api/",
        "/settings",
        "/messages",
        "/notifications",
      ],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}