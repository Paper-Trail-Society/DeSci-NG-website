// Install the privacy hook before loading Umami. If this file fails, nothing tracks.
(() => {
  const origin = "https://nubianresearch.com";
  if (window.location.origin !== origin) return;

  const optOutKey = "umami.disabled";

  function canTrack() {
    try {
      return !!publicPath(window.location.pathname) && !window.localStorage.getItem(optOutKey);
    } catch {
      return false;
    }
  }

  const publicPages = new Set([
    "/", "/about-us", "/donate", "/how-to-upload-a-paper", "/login",
    "/press", "/privacy-policy", "/programs", "/programs/dialogues",
    "/programs/project-showcase", "/programs/project-showcase/submissions",
    "/programs/research-jam", "/search", "/signup", "/terms-of-use", "/upload-paper",
  ]);

  function publicPath(pathname) {
    const path = pathname.replace(/\/$/, "") || "/";
    if (publicPages.has(path) || /^\/(paper|press)\/[a-z0-9-]+$/.test(path)) return path;
    if (/^\/profile\/[^/]+$/.test(path)) return "/profile";
    return null;
  }

  function pageUrl(raw) {
    const page = new URL(raw, origin);
    const path = publicPath(page.pathname);
    if (page.origin !== origin || !path) return null;

    const clean = new URL(path, origin);
    const params = page.searchParams;
    if (path === "/search") {
      if (params.get("q")?.trim()) clean.searchParams.set("mode", "keyword");
      for (const key of ["fieldId", "categoryId", "page"]) {
        const value = params.get(key);
        if (/^[1-9]\d{0,5}$/.test(value)) clean.searchParams.set(key, value);
      }
    }
    for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content"]) {
      const value = params.get(key);
      if (/^[a-z0-9_-]{1,64}$/i.test(value ?? "")) clean.searchParams.set(key, value);
    }
    return clean;
  }

  function referrerUrl(raw) {
    if (!raw) return "";
    try {
      const url = new URL(raw, origin);
      if (url.origin === origin) return publicPath(url.pathname) ?? "";
      return /^https?:$/.test(url.protocol) ? url.origin : "";
    } catch {
      return "";
    }
  }

  const validFilter = value => Number.isInteger(value) && value > 0 && value <= 999999;

  // Construct event data from permitted values only. Never pass the original
  // form, API response or tracker payload through to Umami.
  function eventData(name, data, page) {
    const { pathname, searchParams } = page;
    if (name === "signup_completed") return pathname === "/signup" ? {} : false;
    if (name === "upload_started" || name === "upload_completed" || name === "upload_failed") {
      return pathname === "/upload-paper" ? {} : false;
    }
    if (name === "paper_pdf_click" || name === "author_profile_click" || name === "comment_posted" ||
        name === "abstract_depth" || name === "abstract_engaged") {
      if (!pathname.startsWith("/paper/")) return false;
      if (!Number.isSafeInteger(data?.paperId) || data.paperId < 1) return false;
      if (name === "abstract_depth") {
        if (![25, 50, 75, 90].includes(data.depth)) return false;
        return { paperId: data.paperId, depth: data.depth };
      }
      return { paperId: data.paperId };
    }
    if (name === "search_submit") {
      if (pathname === "/") return { source: "home" };
      if (pathname === "/search") return { source: "search" };
      if (pathname.startsWith("/paper/")) return { source: "paper" };
      return false;
    }
    if (name === "search_filter") {
      if (pathname !== "/" || !validFilter(data?.fieldId)) return false;
      const filters = { fieldId: data.fieldId };
      if (data.categoryId !== undefined) {
        if (!validFilter(data.categoryId)) return false;
        filters.categoryId = data.categoryId;
      }
      return filters;
    }
    if (pathname !== "/search") return false;
    const keyword = searchParams.has("mode");
    const fieldId = Number(searchParams.get("fieldId"));
    const categoryId = Number(searchParams.get("categoryId"));
    if (!keyword && !fieldId && !categoryId) return false;

    const context = { mode: keyword ? "keyword" : "filter" };
    if (fieldId) context.fieldId = fieldId;
    if (categoryId) context.categoryId = categoryId;
    const pageNumber = Number(searchParams.get("page") || "1");
    if (name === "search_result_click") {
      if (!Number.isSafeInteger(data?.paperId) || data.paperId < 1) return false;
      if (data.target !== "paper" && data.target !== "pdf") return false;
      return { ...context, page: pageNumber, paperId: data.paperId, target: data.target };
    }
    if (pageNumber !== 1) return false;
    if (name === "search_no_results" && data?.total === 0) return { ...context, total: 0 };
    if (name === "search_results" && Number.isSafeInteger(data?.total) && data.total > 0) {
      return { ...context, total: data.total };
    }
    return false;
  }

  let requested = false;
  let active;
  let resumedOn;
  let skipTiming = false;

  window.nubianCanTrack = canTrack;
  window.nubianBeforeSend = (type, payload) => {
    if (!payload?.url || !canTrack()) return false;
    let page;
    try {
      page = pageUrl(payload.url);
    } catch {
      return false;
    }
    if (!page) return false;

    const { website, screen, language } = payload;
    if (type === "error") {
      const { version, eventId, timestamp, handled } = payload;
      const name = ["TypeError", "ReferenceError", "SyntaxError", "RangeError"]
        .includes(payload.name) ? payload.name : "Error";
      return {
        website, screen, language, version, eventId, timestamp, handled,
        url: page.pathname, name, message: name, stack: "", tags: {},
        environment: "production", release: "",
      };
    }

    if (type !== "performance" && type !== "event") return false;
    // Umami flushes the previous page's timings on navigation, before the new view.
    if (type === "performance" && skipTiming) return false;
    const clean = {
      website, screen, language, hostname: page.hostname, url: page.href,
      referrer: skipTiming ? "" : referrerUrl(payload.referrer),
    };
    if (type === "event" && (payload.name || payload.data)) {
      const data = eventData(payload.name, payload.data, page);
      if (!data) return false;
      return { ...clean, name: payload.name, data };
    }
    if (type === "event") {
      const initialView = resumedOn === page.href;
      resumedOn = undefined;
      if (initialView) return false;
      skipTiming = false;
    } else {
      for (const key of ["lcp", "cls", "inp", "fcp", "ttfb", "duration"]) {
        if (Number.isFinite(payload[key])) clean[key] = payload[key];
      }
    }
    return clean;
  };

  function syncTracking(event) {
    const allowed = canTrack();
    if (allowed === active) return;
    // A tab that was already open on opt-in isn't a new visit.
    resumedOn = allowed && active === false && event?.type !== "nubian:route-change"
      ? pageUrl(window.location.href)?.href
      : undefined;
    active = allowed;
    if (!allowed) {
      skipTiming = true;
      try {
        window.sessionStorage.removeItem("nubian.pendingSearch");
      } catch {
        // Tab storage may be unavailable too.
      }
      window.dispatchEvent(new Event("nubian:analytics-paused"));
      return;
    }

    // Resume existing tabs without reloading the document or installing Umami twice.
    const ready = () => {
      if (canTrack()) window.dispatchEvent(new Event("nubian:analytics-ready"));
    };
    if (requested) {
      if (window.umami) ready();
      return;
    }
    requested = true;
    const script = document.createElement("script");
    script.src = "https://cloud.umami.is/script.js";
    script.referrerPolicy = "no-referrer";
    script.dataset.websiteId = "4b54eb0f-a700-48c1-b293-cbd68bb9689f";
    script.dataset.domains = "nubianresearch.com";
    script.dataset.beforeSend = "nubianBeforeSend";
    script.dataset.excludeHash = "true";
    script.dataset.performance = "true";
    script.dataset.errors = "true";
    script.onload = ready;
    document.head.appendChild(script);
  }

  window.addEventListener("storage", event => {
    if (event.key === optOutKey || event.key === null) syncTracking(event);
  });
  window.addEventListener("pageshow", syncTracking);
  window.addEventListener("nubian:route-change", syncTracking);
  syncTracking();
})();
