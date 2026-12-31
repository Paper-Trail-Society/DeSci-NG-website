import assert from "node:assert/strict";
import { test } from "node:test";
import { paperMetadata, paperUrl } from "../domains/paper/metadata.ts";
import { getPublishedPaperSlugs } from "../domains/paper/server/get-published-paper-slugs.ts";

const api = "https://example.org";
const paper = (id) => ({ id, status: "published", slug: `sample-${id}` });

function mockPages(t, pages) {
  return t.mock.method(globalThis, "fetch", async (url, options) => {
    const page = Number(new URL(url).searchParams.get("page"));
    assert.equal(url, `${api}/papers?status=published&size=100&page=${page}`);
    assert.equal(options.headers, undefined);
    assert.equal(options.cache, "no-store");
    const data = pages[page - 1];
    return data ? Response.json(data) : new Response(null, { status: 503 });
  });
}

test("sitemap URLs match published page metadata and encode special characters", () => {
  const slug = "science & society";
  const canonical = paperMetadata({ ...paper(1), slug }).alternates.canonical;
  assert.equal(paperUrl(slug), canonical);
  assert.equal(canonical, "https://nubianresearch.com/paper/science%20%26%20society");
  assert.equal(paperUrl("../other"), undefined);
});

test("only published slugs are returned across all catalogue pages", async (t) => {
  const fetch = mockPages(t, [
    { total: 5, size: 2, data: [paper(1), { ...paper(2), status: "pending" }] },
    { total: 5, size: 2, data: [{ ...paper(3), status: "rejected" }, paper(4)] },
    { total: 5, size: 2, data: [paper(5)] },
  ]);
  assert.deepEqual(await getPublishedPaperSlugs(api), ["sample-1", "sample-4", "sample-5"]);
  assert.equal(fetch.mock.callCount(), 3);
});

test("an empty catalogue is valid and needs only one request", async (t) => {
  const fetch = mockPages(t, [{ total: 0, size: 100, data: [] }]);
  assert.deepEqual(await getPublishedPaperSlugs(api), []);
  assert.equal(fetch.mock.callCount(), 1);
});

test("a failed page cannot replace a complete list with partial results", async (t) => {
  mockPages(t, [{ total: 2, size: 1, data: [paper(1)] }]);
  await assert.rejects(getPublishedPaperSlugs(api), /Unable to fetch/);
});

test("invalid or inconsistent pages stop the refresh", async (t) => {
  for (const second of [
    { total: 2, size: 1, data: [] },
    { total: 2, size: 1, data: [paper(1)] },
    { total: 3, size: 1, data: [paper(2)] },
    { total: 2, size: 0, data: [paper(2)] },
    { total: 2, size: 1, data: null },
  ]) {
    const fetch = mockPages(t, [{ total: 2, size: 1, data: [paper(1)] }, second]);
    await assert.rejects(getPublishedPaperSlugs(api), /Invalid/);
    fetch.mock.restore();
  }
});
