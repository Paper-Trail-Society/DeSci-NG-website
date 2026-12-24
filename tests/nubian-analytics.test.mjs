import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../public/nubian-analytics.js", import.meta.url), "utf8");
const origin = "https://nubianresearch.com";

// Exercise the exact file served to browsers without downloading or sending anything.
function load(host = origin, getItem = () => null) {
  const window = { location: { origin: host }, localStorage: { getItem } };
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
  runInNewContext(source, { window, document, URL });
  return scripts;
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
