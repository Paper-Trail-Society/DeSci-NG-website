import type { Metadata } from "next";
import type { Paper } from "./types";

export const siteOrigin = "https://nubianresearch.com";

export function paperUrl(value: Paper["slug"]) {
  const slug = value?.trim();
  if (!slug || slug === "." || slug === ".." || /[/\\?#]/.test(slug)) {
    return undefined;
  }
  return `${siteOrigin}/paper/${encodeURIComponent(slug)}`;
}

export function paperMetadata(
  paper: Pick<Paper, "title" | "abstract" | "slug" | "status">,
): Metadata {
  if (paper.status !== "published") {
    return { title: "Paper | Nubian Research", robots: { index: false } };
  }

  const metadata: Metadata = { title: paper.title, description: paper.abstract };
  const canonical = paperUrl(paper.slug);
  if (canonical) metadata.alternates = { canonical };
  return metadata;
}

export function catalogueMetadata({
  search,
  fieldId,
  categoryId,
  page,
}: {
  search: string;
  fieldId: string;
  categoryId: string;
  page: number;
}): Metadata {
  if (search) return { robots: { index: false } };

  const url = new URL("/search", siteOrigin);
  if (fieldId) url.searchParams.set("fieldId", fieldId);
  if (categoryId) url.searchParams.set("categoryId", categoryId);
  if (page > 1) url.searchParams.set("page", String(page));
  return { alternates: { canonical: url.href } };
}
