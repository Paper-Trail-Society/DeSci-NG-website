// Install the privacy hook before loading Umami. If this file fails, nothing tracks.
(() => {
  const origin = "https://nubianresearch.com";
  if (window.location.origin !== origin) return;

  try {
    if (window.localStorage.getItem("umami.disabled")) return;
  } catch {
    // If we cannot check the browser's opt-out, don't count the visit.
    return;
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

  window.nubianBeforeSend = (type, payload) => {
    if (!payload?.url) return false;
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

    // Page views only. Approve custom event fields explicitly as they're introduced.
    if (type !== "performance" && (type !== "event" || payload.name || payload.data)) {
      return false;
    }
    const clean = {
      website, screen, language, hostname: page.hostname, url: page.href,
      referrer: referrerUrl(payload.referrer),
    };
    if (type === "performance") {
      for (const key of ["lcp", "cls", "inp", "fcp", "ttfb", "duration"]) {
        if (Number.isFinite(payload[key])) clean[key] = payload[key];
      }
    }
    return clean;
  };

  const script = document.createElement("script");
  script.src = "https://cloud.umami.is/script.js";
  script.referrerPolicy = "no-referrer";
  script.dataset.websiteId = "4b54eb0f-a700-48c1-b293-cbd68bb9689f";
  script.dataset.domains = "nubianresearch.com";
  script.dataset.beforeSend = "nubianBeforeSend";
  script.dataset.excludeHash = "true";
  script.dataset.performance = "true";
  script.dataset.errors = "true";
  document.head.appendChild(script);
})();
