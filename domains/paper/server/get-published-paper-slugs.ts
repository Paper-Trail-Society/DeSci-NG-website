import type { PaginatedPapersResponse } from "../types";

export async function getPublishedPaperSlugs(apiUrl: string) {
  const signal = AbortSignal.timeout(10_000);
  const slugs: string[] = [];
  const seen = new Set<number>();
  let total: number | undefined;
  let size: number | undefined;

  for (let page = 1; ; page++) {
    const response = await fetch(
      `${apiUrl}/papers?status=published&size=100&page=${page}`,
      { cache: "no-store", signal },
    );
    if (!response.ok) throw new Error("Unable to fetch published papers");

    const result: PaginatedPapersResponse = await response.json();
    total ??= result.total;
    size ??= result.size;
    // Do not cache a partial catalogue if pagination changes during a refresh.
    if (
      !Number.isSafeInteger(total) || total < 0 || total > 50_000 ||
      !Number.isSafeInteger(size) || size < 1 ||
      result.total !== total || result.size !== size ||
      !Array.isArray(result.data) ||
      result.data.length !== Math.min(size, total - seen.size)
    ) {
      throw new Error("Invalid paper pagination");
    }

    for (const paper of result.data) {
      if (!Number.isSafeInteger(paper.id) || seen.has(paper.id)) {
        throw new Error("Invalid or repeated paper ID");
      }
      seen.add(paper.id);
      if (paper.status === "published" && typeof paper.slug === "string") {
        slugs.push(paper.slug);
      }
    }
    if (seen.size === total) return slugs;
  }
}
