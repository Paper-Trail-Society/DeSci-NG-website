import assert from "node:assert/strict";
import { test } from "node:test";
import { pageHref } from "../lib/utils/page-href.ts";

test("the first page uses the base path without a trailing question mark", () => {
  for (const path of ["/search", "/profile/example"]) {
    assert.equal(pageHref(path, new URLSearchParams("page=2"), 1), path);
    assert.equal(pageHref(path, new URLSearchParams(), 2), path + "?page=2");
  }
});

test("changing pages preserves search terms, filters and repeated parameters", () => {
  const query = "q=A%26B+%2B+C&fieldId=9&categoryId=&tag=x&tag=y";
  const params = new URLSearchParams(query + "&page=3");
  assert.equal(pageHref("/search", params, 4), "/search?" + query + "&page=4");
  assert.equal(pageHref("/search", params, 1), "/search?" + query);
  assert.equal(params.toString(), query + "&page=3");
});

test("the destination has at most one page parameter", () => {
  const params = new URLSearchParams("page=2&page=3");
  assert.equal(pageHref("/search", params, 5), "/search?page=5");
  assert.equal(pageHref("/search", params, 1), "/search");
});
