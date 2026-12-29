const milestones = [25, 50, 75, 90] as const;
const sampleMs = 1000;
const engagementMs = 10_000;
export type AbstractProgress = (typeof milestones)[number] | "engaged";

// Sample only while the abstract is on screen, not on every scroll event.
export function observeAbstract(
  element: HTMLElement,
  report: (progress: AbstractProgress) => void,
) {
  if (typeof IntersectionObserver === "undefined") return;

  const path = window.location.pathname;
  const nav = document.querySelector("nav");
  const seen = new Set<number>();
  let next = 0;
  let activeMs = 0;
  let inView = false;
  let stopped = false;
  let watching = false;
  let timer: number | undefined;

  function visibleRange() {
    const { top, height } = element.getBoundingClientRect();
    const header = Math.max(0, nav?.getBoundingClientRect().bottom ?? 0);
    const bottom = window.innerHeight;
    if (height <= 0 || bottom <= header) return;
    const start = Math.max(0, header - top);
    const end = Math.min(height, bottom - top);
    // A quarter of the smaller of the abstract and the usable viewport.
    if (end - start < Math.min(height, bottom - header) / 4) return;
    return {
      from: Math.round((100 * start) / height),
      to: Math.round((100 * end) / height),
    };
  }

  let previous: ReturnType<typeof visibleRange>;
  let lastTime = 0;

  function sample() {
    if (stopped || timer === undefined) return;
    if (window.location.pathname !== path || !element.isConnected) return stop();
    if (document.hidden || !document.hasFocus()) return pause();
    const now = performance.now();
    const current = visibleRange();
    const elapsed = now - lastTime;
    // Count only the overlap of consecutive samples. Skipped text, repeat
    // visits to the same lines and long timer stalls must not inflate depth.
    if (previous && current && elapsed <= 2 * sampleMs) {
      const from = Math.max(previous.from, current.from);
      const to = Math.min(previous.to, current.to);
      for (let i = from; i < to; i++) seen.add(i);
      while (next < milestones.length && seen.size >= milestones[next]) {
        report(milestones[next++]);
      }
      if (to > from && activeMs < engagementMs) {
        activeMs += elapsed;
        if (activeMs >= engagementMs) report("engaged");
      }
      if (next === milestones.length && activeMs >= engagementMs) return stop();
    }
    previous = current;
    lastTime = now;
  }

  function pause() {
    window.clearInterval(timer);
    timer = undefined;
    previous = undefined;
  }

  function update() {
    if (stopped || !watching) return;
    if (!inView || document.hidden || !document.hasFocus()) return pause();
    if (timer !== undefined) return;
    timer = window.setInterval(sample, sampleMs);
    sample();
  }

  const observer = new IntersectionObserver(entries => {
    inView = entries[entries.length - 1].isIntersecting;
    update();
  });

  function suspend() {
    watching = false;
    inView = false;
    pause();
    observer.disconnect();
    document.removeEventListener("visibilitychange", update);
    window.removeEventListener("focus", update);
    window.removeEventListener("blur", pause);
  }

  function stop() {
    stopped = true;
    suspend();
    window.removeEventListener("nubian:analytics-ready", start);
    window.removeEventListener("nubian:analytics-paused", suspend);
  }

  function start() {
    if (stopped || watching || !window.nubianBeforeSend || !window.umami || !window.nubianCanTrack?.()) return;
    watching = true;
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    window.addEventListener("blur", pause);
    observer.observe(element);
  }

  window.addEventListener("nubian:analytics-paused", suspend);
  window.addEventListener("nubian:analytics-ready", start);
  start();
  return stop;
}
