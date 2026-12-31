import { paperUrl, siteOrigin } from "@/domains/paper/metadata";
import { getPublishedPaperSlugs } from "@/domains/paper/server/get-published-paper-slugs";
import { API_URL } from "@/lib/constants";
import type { MetadataRoute } from "next";
import { unstable_cache } from "next/cache";
import { pressEntries } from "./press/press-entries";

export const dynamic = "force-dynamic";

const publicPaths = [
  "/",
  "/about-us",
  "/search",
  "/how-to-upload-a-paper",
  "/login",
  "/donate",
  "/programs/dialogues",
  "/programs/project-showcase",
  "/programs/research-jam",
  "/press",
  ...pressEntries.map(({ slug }) => `/press/${encodeURIComponent(slug)}`),
];

const publishedSlugs = unstable_cache(getPublishedPaperSlugs, ["paper-slugs"], {
  revalidate: 3600,
});

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!API_URL) throw new Error("Missing API URL");
  const urls = new Set(publicPaths.map((path) => siteOrigin + path));
  for (const slug of await publishedSlugs(API_URL)) {
    const url = paperUrl(slug);
    if (url) urls.add(url);
  }
  if (urls.size > 50_000) throw new Error("Sitemap exceeds the URL limit");
  return Array.from(urls, (url) => ({ url }));
}
