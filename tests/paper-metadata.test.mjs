import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogueMetadata, paperMetadata } from "../domains/paper/metadata.ts";

const paper = {
  status: "published",
  title: "Example paper",
  abstract: "Example abstract",
  slug: "example-paper-123",
};

test("a published paper uses its stored slug, independent of title and file", () => {
  const canonical = "https://nubianresearch.com/paper/example-paper-123";
  assert.deepEqual(paperMetadata(paper), {
    title: paper.title,
    description: paper.abstract,
    alternates: { canonical },
  });
  const updated = { ...paper, title: "Revised title", ipfsCid: "replacement" };
  assert.equal(paperMetadata(updated).alternates.canonical, canonical);
});

test("unpublished papers have no canonical or paper-specific metadata", () => {
  for (const status of ["pending", "rejected", undefined]) {
    const metadata = paperMetadata({ ...paper, status });
    assert.equal(metadata.robots.index, false);
    assert.equal(metadata.alternates, undefined);
    assert.notEqual(metadata.title, paper.title);
    assert.equal(metadata.description, undefined);
  }
});

test("a missing or invalid slug cannot produce a different route", () => {
  for (const slug of ["", null, ".", "..", "../other", "a?b", "a#b", "a\\b"]) {
    assert.equal(paperMetadata({ ...paper, slug }).alternates, undefined);
  }
});

const browse = { search: "", fieldId: "", categoryId: "", page: 1 };

test("catalogue pages keep meaningful filters and page numbers", () => {
  const root = "https://nubianresearch.com/search";
  assert.equal(catalogueMetadata(browse).alternates.canonical, root);
  assert.equal(catalogueMetadata({ ...browse, page: 2 }).alternates.canonical, root + "?page=2");
  const filtered = { ...browse, fieldId: "1", categoryId: "2", page: 3 };
  assert.equal(
    catalogueMetadata(filtered).alternates.canonical,
    root + "?fieldId=1&categoryId=2&page=3",
  );
});

test("free-text results stay out of the index, including later pages", () => {
  const results = { ...browse, search: "example", fieldId: "1", page: 2 };
  assert.deepEqual(catalogueMetadata(results), { robots: { index: false } });
});
