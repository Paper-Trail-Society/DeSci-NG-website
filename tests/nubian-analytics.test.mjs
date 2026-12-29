import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import {
  recordAbstractProgress, recordAuthorProfileClick, recordCommentPosted, recordFormEvent,
  recordPaperPdfClick, recordResultClick, recordSearchResults, startSearch,
} from "../lib/analytics/events.ts";

const source = readFileSync(new URL("../public/nubian-analytics.js", import.meta.url), "utf8");
const origin = "https://nubianresearch.com";

// Exercise the exact file served to browsers without downloading or sending anything.
function browser(host = origin, getItem = () => null, path = "/") {
  const storage = new Map();
  const window = Object.assign(new EventTarget(), {
    location: new URL(path, host),
    localStorage: { getItem },
    sessionStorage: {
      getItem: key => storage.get(key),
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
    },
  });
  const scripts = [];
  const document = {
    createElement: () => ({ dataset: {} }),
    head: {
      appendChild(script) {
        const send = window[script.dataset.beforeSend];
        assert.equal(typeof send, "function");
        scripts.push({ script, send });
      },
    },
  };
  runInNewContext(source, { window, document, URL, Event });
  return { window, scripts, storage };
}

function load(host, getItem) {
  return browser(host, getItem).scripts;
}

test("local builds, previews and noncanonical hosts never load Umami", () => {
  for (const host of [
    "http://localhost:3000", "http://127.0.0.1:3000", "https://deploy-preview.netlify.app",
    "https://desci.ng", "http://nubianresearch.com", "https://nubianresearch.com.example.org",
  ]) {
    assert.equal(load(host).length, 0, host);
  }
});

test("production respects the staff opt-out and fails closed if storage is blocked", () => {
  assert.equal(load(origin, key => key === "umami.disabled" ? "1" : null).length, 0);
  assert.equal(load(origin, () => { throw new Error("blocked"); }).length, 0);
});

test("preferences never load or report, including during client navigation", () => {
  for (const path of ["/analytics-preferences", "/analytics-preferences/?test=1"]) {
    const { window, scripts } = browser(origin, undefined, path);
    const navigate = path => {
      window.location = new URL(path, origin);
      window.dispatchEvent(new Event("nubian:route-change"));
    };
    window.dispatchEvent(new Event("pageshow"));
    assert.equal(scripts.length, 0);
    navigate("/");
    assert.equal(scripts.length, 1);
    const [{ send }] = scripts;
    assert.ok(send("event", { url: "/" }));
    navigate(path);
    for (const type of ["event", "performance", "error"]) {
      assert.equal(send(type, { url: path }), false);
      assert.equal(send(type, { url: "/" }), false);
    }
    navigate("/search");
    assert.equal(scripts.length, 1);
    assert.equal(send("event", { url: path }), false);
    assert.equal(send("event", { url: "/search", referrer: path }).referrer, "");
  }
});

test("open tabs follow opt-outs, storage failures and re-inclusion without duplicate scripts", () => {
  let disabled = "true";
  const { window, scripts } = browser(origin, () => disabled);
  const changed = key => window.dispatchEvent(Object.assign(new Event("storage"), { key }));
  let ready = 0;
  window.addEventListener("nubian:analytics-ready", () => ready++);
  assert.equal(scripts.length, 0);
  disabled = null;
  changed("other");
  assert.equal(scripts.length, 0);
  changed("umami.disabled");
  const [{ script, send }] = scripts;
  disabled = "1";
  for (const type of ["event", "performance", "error"]) {
    assert.equal(send(type, { url: "/" }), false);
  }
  changed("umami.disabled");
  window.umami = {};
  script.onload();
  assert.equal(ready, 0);
  disabled = null;
  changed(null);
  assert.equal(ready, 1);
  assert.equal(send("event", { url: "/" }), false);
  assert.equal(send("performance", { url: "/", duration: 9000 }), false);
  assert.ok(send("event", { url: "/", name: "search_submit" }));
  assert.equal(send("event", { url: "/search", referrer: "/" }).referrer, "");
  assert.ok(send("performance", { url: "/search", duration: 50 }));
  window.localStorage.getItem = () => { throw new Error("blocked"); };
  window.dispatchEvent(new Event("pageshow"));
  assert.equal(send("event", { url: "/" }), false);
  window.localStorage.getItem = () => null;
  window.dispatchEvent(new Event("pageshow"));
  assert.equal(ready, 2);
  assert.ok(send("event", { url: "/about-us" }));
  assert.equal(scripts.length, 1);
});

test("production registers the hook before loading one tracker with monitoring enabled", () => {
  const scripts = load();
  assert.equal(scripts.length, 1);
  const { script } = scripts[0];
  assert.equal(script.src, "https://cloud.umami.is/script.js");
  assert.equal(script.dataset.websiteId, "4b54eb0f-a700-48c1-b293-cbd68bb9689f");
  assert.equal(script.dataset.domains, "nubianresearch.com");
  assert.equal(script.dataset.performance, "true");
  assert.equal(script.dataset.errors, "true");
});

test("keep search intent, filters and campaign codes, not free text or previous query", () => {
  const [{ send }] = load();
  const clean = send("event", {
    url: origin + "/search?q=private&fieldId=9&categoryId=42&page=2&token=private&utm_source=ig&utm_campaign=paper_1&utm_content=me%40example.org#private",
    title: "private", referrer: "/search?q=private", id: "private",
  });
  assert.equal(clean.url, origin + "/search?mode=keyword&fieldId=9&categoryId=42&page=2&utm_source=ig&utm_campaign=paper_1");
  assert.equal(clean.referrer, "/search");
  assert.doesNotMatch(JSON.stringify(clean), /private|example.org/);
  assert.equal(send("event", { url: "/search?fieldId=4&categoryId=&page=no" }).url,
    origin + "/search?fieldId=4");
});

test("preserve paper paths, reduce external referrers to origin and group profiles", () => {
  const [{ send }] = load();
  const page = send("event", {
    url: "/paper/paper-123?email=private",
    referrer: "https://example.org/profile/private?token=private",
  });
  assert.equal(page.url, origin + "/paper/paper-123");
  assert.equal(page.referrer, "https://example.org");
  const profile = send("event", { url: "/profile/private", referrer: "/verify-email?token=private" });
  assert.equal(profile.url, origin + "/profile");
  assert.equal(profile.referrer, "");
});

test("block private routes, unknown pages and unreviewed payloads", () => {
  const [{ send }] = load();
  for (const url of ["/verify-email?token=private", "/reset-password/", "/forgot-password",
    "/dashboard/profile", "/paper/abc/edit", "/api/ipfs/abc", "/other", "https://example.com/",
    "http://[", undefined]) {
    for (const type of ["event", "error", "performance"]) {
      assert.equal(send(type, { url }), false);
    }
  }
  assert.equal(send("identify", { url: "/" }), false);
  assert.equal(send("event", { url: "/", name: "unreviewed", data: { value: "private" } }), false);
});

test("restrict monitoring to numeric vitals and redacted error categories", () => {
  const [{ send }] = load();
  const sample = {
    url: "/search?q=private", name: "TypeError", message: "private", stack: "private",
    tags: { value: "private" }, fingerprint: ["private"], eventId: "example-id",
    lcp: 330, inp: "private", cls: 0, duration: 600,
  };
  const performance = send("performance", sample);
  assert.equal(performance.lcp, 330);
  assert.equal(performance.cls, 0);
  assert.equal(performance.duration, 600);
  const error = send("error", sample);
  assert.equal(error.eventId, sample.eventId);
  assert.equal(error.message, "TypeError");
  assert.equal(error.url, "/search");
  assert.equal(send("error", { ...sample, name: "private" }).name, "Error");
  assert.doesNotMatch(JSON.stringify([performance, error]), /private/);
});

function analyticsBrowser(t) {
  const { window, scripts: [{ send }], storage } = browser();
  const events = [];
  const tracker = {
    async track(name, data) {
      const event = send("event", { name, data, url: window.location.href });
      if (event) events.push(event);
    },
  };
  window.umami = tracker;
  globalThis.window = window;
  t.after(() => { delete globalThis.window; });
  return { events, storage, tracker };
}

test("excluded activity cannot create or replay search and paper events", t => {
  const { events, storage } = analyticsBrowser(t);
  startSearch();
  assert.equal(storage.size, 1);
  window.localStorage.getItem = () => "1";
  window.dispatchEvent(Object.assign(new Event("storage"), { key: "umami.disabled" }));
  assert.equal(storage.size, 0);
  startSearch();
  assert.equal(storage.size, 0);
  window.location = new URL("/paper/example", origin);
  recordPaperPdfClick({ id: 2, status: "published" });
  recordAbstractProgress({ id: 2, status: "published" }, 50);
  window.localStorage.getItem = () => null;
  window.dispatchEvent(Object.assign(new Event("storage"), { key: "umami.disabled" }));
  recordPaperPdfClick({ id: 2, status: "published" });
  window.location = new URL("/search?q=test", origin);
  recordSearchResults(5);
  assert.deepEqual(events.map(event => event.name), ["search_submit", "paper_pdf_click"]);
});

test("signup and upload attempts report only event names without storing form data", t => {
  const { events, storage } = analyticsBrowser(t);
  window.location = new URL("/signup?email=secret", origin);
  recordFormEvent("signup_completed");
  window.location = new URL("/upload-paper?title=secret", origin);
  recordFormEvent("upload_started");
  recordFormEvent("upload_failed");
  recordFormEvent("upload_started");
  recordFormEvent("upload_completed");
  assert.deepEqual(events.map(e => e.name), [
    "signup_completed", "upload_started", "upload_failed", "upload_started", "upload_completed",
  ]);
  for (const event of events) assert.deepEqual({ ...event.data }, {});
  assert.doesNotMatch(JSON.stringify(events), /secret/);
  assert.equal(storage.size, 0);
});

test("form events discard unexpected properties and only pass on their own route", () => {
  const [{ send }] = load();
  for (const name of ["signup_completed", "upload_started", "upload_completed", "upload_failed"]) {
    const route = name === "signup_completed" ? "/signup" : "/upload-paper";
    const input = {
      name, title: "secret", id: "secret", referrer: "/login?token=secret",
      data: { email: "secret", file: "secret", error: "secret", paperId: 12, userId: "secret" },
    };
    const event = send("event", { ...input, url: route + "?token=secret" });
    assert.equal(event.url, origin + route);
    assert.deepEqual({ ...event.data }, {});
    assert.doesNotMatch(JSON.stringify(event), /secret/);
    for (const url of ["/", "/signup", "/login", "/upload-paper", "/paper/12", "/search?q=test"]) {
      if (url !== route) assert.equal(send("event", { ...input, url }), false);
    }
  }
});

test("comment events only identify published papers", t => {
  const { events, storage } = analyticsBrowser(t);
  window.location = new URL("/paper/example-23", origin);
  recordCommentPosted({ id: 23, status: "pending" });
  recordCommentPosted({ id: 23, status: "rejected" });
  recordCommentPosted({ id: 23, status: "published", body: "secret", authorId: "secret" });
  assert.deepEqual(events.map(e => [e.name, { ...e.data }]), [
    ["comment_posted", { paperId: 23 }],
  ]);
  assert.doesNotMatch(JSON.stringify(events), /secret/);
  assert.equal(storage.size, 0);
});

test("keyword result is counted once after hydration without storing or sending the query", t => {
  const { events, storage, tracker } = analyticsBrowser(t);
  window.location = new URL("/search?q=previous", origin);
  startSearch();
  assert.doesNotMatch(JSON.stringify([...storage]), /previous/);
  window.location = new URL("/search?q=test%40example.org", origin);
  window.umami = undefined;
  recordSearchResults(0);
  assert.equal(storage.size, 1);
  window.umami = tracker;
  recordSearchResults(0);
  recordSearchResults(0);
  recordSearchResults(12);
  assert.equal(storage.size, 0);
  assert.deepEqual(events.map(e => e.name), ["search_submit", "search_no_results"]);
  assert.equal(events[0].data.source, "search");
  assert.equal(events[1].data.mode, "keyword");
  assert.equal(events[1].data.total, 0);
  assert.doesNotMatch(JSON.stringify(events), /previous|example.org/);
});

test("filter selections keep numeric context; page two and returning don't repeat results", t => {
  const { events } = analyticsBrowser(t);
  startSearch({ fieldId: 11, categoryId: 42 });
  window.location = new URL("/search?fieldId=11&categoryId=42", origin);
  recordSearchResults(30);
  window.location.searchParams.set("page", "2");
  recordSearchResults(0);
  recordResultClick(23, "paper");
  recordResultClick(23, "pdf");
  window.location.searchParams.delete("page");
  recordSearchResults(30);
  assert.deepEqual(events.map(e => e.name), [
    "search_filter", "search_results", "search_result_click", "search_result_click",
  ]);
  assert.equal(events[1].data.total, 30);
  assert.equal(events[1].data.mode, "filter");
  assert.equal(events[2].data.page, 2);
  assert.equal(events[2].data.target, "paper");
  assert.equal(events[3].data.target, "pdf");
  assert.equal(events[3].data.paperId, 23);
  for (const event of events) {
    assert.equal(event.data.fieldId, 11);
    assert.equal(event.data.categoryId, 42);
  }
});

test("browse, direct entry, mismatched filters and expired markers don't create outcomes", t => {
  const { events, storage } = analyticsBrowser(t);
  window.location = new URL("/search", origin);
  recordSearchResults(0);
  recordResultClick(23, "paper");
  window.location.search = "?q=test";
  recordSearchResults(8);
  window.location = new URL(origin);
  startSearch({ fieldId: 9, categoryId: null });
  window.location = new URL("/search?fieldId=7&categoryId=", origin);
  recordSearchResults(0);
  startSearch();
  for (const key of storage.keys()) storage.set(key, JSON.stringify({ at: Date.now() - 120000 }));
  window.location.search = "?q=new";
  recordSearchResults(0);
  assert.deepEqual(events.map(e => e.name), ["search_filter", "search_submit"]);
});

test("paper PDF clicks are distinct from search links and limited to published papers", t => {
  const { events, storage } = analyticsBrowser(t);
  window.location = new URL("/search?q=secret", origin);
  recordResultClick(23, "pdf");
  window.location = new URL("/paper/example-23", origin);
  recordPaperPdfClick({ id: 23, status: "pending" });
  recordPaperPdfClick({ id: 23, status: "rejected" });
  assert.equal(events.length, 1);
  recordPaperPdfClick({ id: 23, status: "published", ipfsCid: "secret" });
  assert.deepEqual(events.map(e => e.name), ["search_result_click", "paper_pdf_click"]);
  assert.equal(events[0].data.target, "pdf");
  assert.equal(events[1].data.paperId, 23);
  assert.equal(storage.size, 0);
  assert.doesNotMatch(JSON.stringify(events), /secret/);
});

test("byline clicks only report the published paper, not the linked profile", t => {
  const { events, storage } = analyticsBrowser(t);
  window.location = new URL("/paper/example-23", origin);
  recordAuthorProfileClick({ id: 23, status: "pending" });
  recordAuthorProfileClick({ id: 23, status: "rejected" });
  assert.equal(events.length, 0);
  recordAuthorProfileClick({
    id: 23, status: "published",
    user: { id: "secret", name: "secret", email: "secret@example.org" },
  });
  assert.deepEqual(events.map(e => e.name), ["author_profile_click"]);
  assert.deepEqual({ ...events[0].data }, { paperId: 23 });
  assert.doesNotMatch(JSON.stringify(events), /secret/);
  assert.equal(storage.size, 0);
});

for (const name of ["paper_pdf_click", "author_profile_click", "comment_posted", "abstract_engaged", "abstract_depth"]) {
  test(`${name} only allows a numeric paper ID on a paper page`, () => {
    const [{ send }] = load();
    const input = {
      name, url: "/paper/example-23?q=secret", title: "secret",
      referrer: "/profile/secret", data: { paperId: 23, depth: 50, userId: "secret", ipfsCid: "secret" },
    };
    const event = send("event", input);
    const expected = name === "abstract_depth" ? { paperId: 23, depth: 50 } : { paperId: 23 };
    assert.deepEqual({ ...event.data }, expected);
    assert.doesNotMatch(JSON.stringify(event), /secret/);
    for (const url of ["/", "/profile/abc", "/search?q=test", "/paper/23/edit", "/api/ipfs/abc"]) {
      assert.equal(send("event", { ...input, url }), false);
    }
    for (const paperId of [0, -1, 1.5, "23", null, undefined, Number.MAX_SAFE_INTEGER + 1]) {
      assert.equal(send("event", { ...input, data: { ...input.data, paperId } }), false);
    }
  });
}

test("abstract events require a published paper and only allow fixed milestones", t => {
  const { events, storage } = analyticsBrowser(t);
  window.location = new URL("/paper/23?token=secret", origin);
  const paper = { id: 23, status: "published", abstract: "secret" };
  for (const status of ["pending", "rejected"]) {
    recordAbstractProgress({ ...paper, status }, 25);
    recordAbstractProgress({ ...paper, status }, "engaged");
  }
  for (const depth of [undefined, null, "50", 0, -1, 100, 12.5, NaN, "secret"]) {
    recordAbstractProgress(paper, depth);
  }
  assert.equal(events.length, 0);
  recordAbstractProgress(paper, 90);
  recordAbstractProgress(paper, "engaged");
  assert.deepEqual(events.map(e => [e.name, { ...e.data }]), [
    ["abstract_depth", { paperId: 23, depth: 90 }],
    ["abstract_engaged", { paperId: 23 }],
  ]);
  assert.doesNotMatch(JSON.stringify(events), /secret/);
  assert.equal(storage.size, 0);
});

test("blocked tracking or storage never prevents the action", t => {
  const { events, storage, tracker } = analyticsBrowser(t);
  const paper = { id: 1, status: "published" };
  window.location = new URL("/paper/example", origin);
  window.nubianBeforeSend = undefined;
  recordCommentPosted(paper);
  recordFormEvent("signup_completed");
  startSearch();
  recordResultClick(1, "pdf");
  recordPaperPdfClick(paper);
  recordAuthorProfileClick(paper);
  assert.equal(storage.size, 0);
  assert.equal(events.length, 0);
  window.nubianBeforeSend = load()[0].send;
  window.umami = undefined;
  recordCommentPosted(paper);
  recordFormEvent("upload_started");
  recordPaperPdfClick(paper);
  recordAuthorProfileClick(paper);
  startSearch();
  assert.equal(storage.size, 0);
  window.umami = { track() { throw new Error("blocked"); } };
  recordCommentPosted(paper);
  recordFormEvent("upload_failed");
  recordFormEvent("upload_completed");
  recordPaperPdfClick(paper);
  recordAuthorProfileClick(paper);
  window.location = new URL(origin);
  window.umami = tracker;
  Object.defineProperty(window, "sessionStorage", { get() { throw new Error("blocked"); } });
  startSearch();
  window.location = new URL("/search?q=test", origin);
  recordSearchResults(0);
  assert.deepEqual(events.map(e => e.name), ["search_submit"]);
});

test("only approved search properties survive and only on the relevant routes", () => {
  const [{ send }] = load();
  const url = "/search?q=secret&fieldId=9&token=secret";
  const input = { name: "search_result_click", url, title: "secret", id: "secret",
    data: { paperId: 7, target: "paper", query: "secret", slug: "secret", fieldId: "secret" } };
  const event = send("event", input);
  assert.doesNotMatch(JSON.stringify(event), /secret/);
  assert.equal(event.data.fieldId, 9);
  for (const path of ["/", "/search", "/profile/test", "/dashboard/profile"]) {
    assert.equal(send("event", { ...input, url: path }), false);
  }
  for (const data of [{ paperId: "secret", target: "pdf" }, { paperId: 7, target: "secret" }]) {
    assert.equal(send("event", { ...input, data }), false);
  }
  for (const total of [-1, "0", null, NaN, Infinity, 0.1]) {
    for (const name of ["search_results", "search_no_results"]) {
      assert.equal(send("event", { name, data: { total }, url }), false);
    }
  }
  assert.equal(send("event", { name: "search_results", data: { total: 1 }, url: url + "&page=2" }), false);
  assert.equal(send("event", { name: "search_filter", data: { fieldId: "secret" }, url: "/" }), false);
  assert.equal(send("event", { name: "search_submit", url: "/paper/abc" }).data.source, "paper");
});
