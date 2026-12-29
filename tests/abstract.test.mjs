import assert from "node:assert/strict";
import { test } from "node:test";
import { observeAbstract } from "../lib/analytics/abstract.ts";

function viewport(t) {
  let now = 0;
  let timer;
  let observer;
  let focused = true;
  const rect = { top: 60, height: 1000 };
  const paragraph = { isConnected: true, getBoundingClientRect: () => rect };
  const progress = [];
  t.mock.method(performance, "now", () => now);
  globalThis.window = Object.assign(new EventTarget(), {
    location: new URL("https://nubianresearch.com/paper/example"),
    innerHeight: 560,
    nubianBeforeSend: () => {},
    nubianCanTrack: () => true,
    umami: {},
    setInterval(fn, ms) {
      assert.equal(ms, 1000);
      assert.equal(timer, undefined);
      timer = fn;
      return 1;
    },
    clearInterval() { timer = undefined; },
  });
  globalThis.document = Object.assign(new EventTarget(), {
    hidden: false,
    hasFocus: () => focused,
    querySelector: () => ({ getBoundingClientRect: () => ({ bottom: 60 }) }),
  });
  globalThis.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; }
    observe() { observer = this.callback; }
    disconnect() { observer = undefined; }
  };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.IntersectionObserver;
  });
  return {
    rect, progress,
    start: () => observeAbstract(paragraph, value => progress.push(value)),
    enter: () => observer([{ isIntersecting: true }]),
    leave: () => observer([{ isIntersecting: false }]),
    active: () => Boolean(timer),
    watching: () => Boolean(observer),
    focus(value) {
      focused = value;
      window.dispatchEvent(new Event(value ? "focus" : "blur"));
    },
    hidden(value) {
      document.hidden = value;
      document.dispatchEvent(new Event("visibilitychange"));
    },
    tick(seconds = 1, interval = 1000) {
      for (let i = 0; i < seconds; i++) {
        now += interval;
        timer?.();
      }
    },
  };
}

test("a short abstract can be fully visible before it is engaged", t => {
  const v = viewport(t);
  v.rect.height = 200;
  v.start();
  v.enter();
  assert.deepEqual(v.progress, []);
  v.tick(9);
  assert.deepEqual(v.progress, [25, 50, 75, 90]);
  v.tick();
  assert.deepEqual(v.progress, [25, 50, 75, 90, "engaged"]);
  assert.equal(v.active(), false);
  assert.equal(v.watching(), false);
});

test("depth counts distinct portions, excluding the sticky nav and skipped text", t => {
  const v = viewport(t);
  v.start();
  v.enter();
  v.tick();
  assert.deepEqual(v.progress, [25, 50]);
  v.rect.top = -440;
  v.tick();
  assert.deepEqual(v.progress, [25, 50]);
  v.rect.top = 60;
  v.tick(2);
  assert.deepEqual(v.progress, [25, 50]);
  v.rect.top = -190;
  v.tick(2);
  assert.deepEqual(v.progress, [25, 50, 75]);
  v.rect.top = -340;
  v.tick(2);
  assert.deepEqual(v.progress, [25, 50, 75, 90]);
});

test("a quick pass, a sliver of text or a suspended timer earns no credit", t => {
  const v = viewport(t);
  v.start();
  v.enter();
  v.leave();
  v.tick(20);
  v.rect.top = -900;
  v.enter();
  v.tick(20);
  v.rect.top = 60;
  v.tick();
  v.tick(1, 60_000);
  assert.deepEqual(v.progress, []);
  v.tick(10);
  assert.deepEqual(v.progress, [25, 50, "engaged"]);
});

test("only focused, visible time counts across interruptions", t => {
  const v = viewport(t);
  v.start();
  v.enter();
  v.tick(4);
  v.hidden(true);
  v.tick(60);
  v.hidden(false);
  v.tick(2);
  v.focus(false);
  v.tick(30);
  v.focus(true);
  v.tick(2);
  v.leave();
  v.tick(10);
  v.enter();
  v.tick();
  assert.deepEqual(v.progress, [25, 50]);
  v.tick(12);
  assert.deepEqual(v.progress, [25, 50, "engaged"]);
});

test("reading stops while excluded and resumes without credit for excluded time", t => {
  const v = viewport(t);
  const stop = v.start();
  v.enter();
  v.tick(2);
  window.dispatchEvent(new Event("nubian:analytics-paused"));
  assert.equal(v.watching(), false);
  v.tick(12);
  window.dispatchEvent(new Event("nubian:analytics-ready"));
  v.enter();
  v.tick(7);
  assert.deepEqual(v.progress, [25, 50]);
  v.tick();
  assert.deepEqual(v.progress, [25, 50, "engaged"]);
  stop();
  window.dispatchEvent(new Event("nubian:analytics-ready"));
  assert.equal(v.watching(), false);
});

test("delayed tracker startup, cleanup and navigation cannot leak across views", t => {
  const v = viewport(t);
  window.umami = undefined;
  const cancel = v.start();
  cancel();
  window.umami = {};
  window.dispatchEvent(new Event("nubian:analytics-ready"));
  assert.equal(v.watching(), false);
  window.umami = undefined;
  v.start();
  assert.equal(v.watching(), false);
  window.umami = {};
  window.dispatchEvent(new Event("nubian:analytics-ready"));
  v.enter();
  v.tick();
  window.location.pathname = "/paper/another";
  v.tick(15);
  assert.equal(v.active(), false);
  assert.equal(v.watching(), false);
  const stop = v.start();
  v.enter();
  v.tick();
  stop();
  v.focus(true);
  v.tick(15);
  assert.deepEqual(v.progress, [25, 50, 25, 50]);
});

test("a missing privacy hook or observer does not start measurement", t => {
  const v = viewport(t);
  window.nubianBeforeSend = undefined;
  v.start();
  assert.equal(v.watching(), false);
  delete globalThis.IntersectionObserver;
  assert.equal(v.start(), undefined);
});
