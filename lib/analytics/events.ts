import type { Paper } from "@/domains/paper/types";
import type { AbstractProgress } from "./abstract";

type FormEventName = "signup_completed" | "upload_started" | "upload_completed" | "upload_failed";

type AnalyticsEvent =
  | FormEventName
  | "comment_posted"
  | "search_submit"
  | "search_filter"
  | "search_results"
  | "search_no_results"
  | "search_result_click"
  | "paper_pdf_click"
  | "abstract_depth"
  | "abstract_engaged"
  | "author_profile_click";

type ResultTarget = "paper" | "pdf";
type EventData = Record<string, number | ResultTarget>;

declare global {
  interface Window {
    nubianCanTrack?: () => boolean;
    nubianBeforeSend?: (type: string, payload: unknown) => unknown;
    umami?: { track: (name: AnalyticsEvent, data: EventData) => Promise<unknown> };
  }
}

const pendingKey = "nubian.pendingSearch";
const pendingLifetime = 60_000;

function track(name: AnalyticsEvent, data: EventData) {
  try {
    if (window.nubianBeforeSend && window.nubianCanTrack?.()) {
      void window.umami?.track(name, data).catch(() => {});
    }
  } catch {
    // A blocked tracker must never interrupt the user's action.
  }
}

export function recordFormEvent(name: FormEventName) {
  track(name, {});
}

export function recordCommentPosted({ id, status }: Pick<Paper, "id" | "status">) {
  if (status === "published") track("comment_posted", { paperId: id });
}

// The form reloads the document; category links navigate in place. Only carry
// the action type and numeric filter IDs across that boundary, never the query.
export function startSearch(filter?: { fieldId: number; categoryId: number | null }) {
  if (!window.nubianBeforeSend || !window.umami || !window.nubianCanTrack?.()) return;
  const data: EventData = {};
  if (filter) {
    data.fieldId = filter.fieldId;
    if (filter.categoryId !== null) data.categoryId = filter.categoryId;
  }
  try {
    window.sessionStorage.setItem(pendingKey, JSON.stringify({ ...data, at: Date.now() }));
  } catch {
    // Without tab storage we can count the action, but not attribute an outcome.
  }
  track(filter ? "search_filter" : "search_submit", data);
}

export function recordSearchResults(total: number) {
  if (!window.nubianBeforeSend || !window.umami || !window.nubianCanTrack?.()) return;
  const { pathname, search } = window.location;
  if (pathname !== "/search") return;
  const params = new URLSearchParams(search);
  try {
    const value = window.sessionStorage.getItem(pendingKey);
    if (!value) return;
    window.sessionStorage.removeItem(pendingKey);
    const pending = JSON.parse(value);
    const age = Date.now() - pending.at;
    if (!Number.isFinite(age) || age < 0 || age > pendingLifetime) return;
    if (params.get("page") && params.get("page") !== "1") return;
    if ((params.get("fieldId") || "") !== String(pending.fieldId ?? "")) return;
    if ((params.get("categoryId") || "") !== String(pending.categoryId ?? "")) return;
    if (Boolean(params.get("q")?.trim()) !== (pending.fieldId === undefined)) return;
  } catch {
    return;
  }
  if (!Number.isSafeInteger(total) || total < 0) return;
  track(total === 0 ? "search_no_results" : "search_results", { total });
}

export function recordResultClick(paperId: number, target: ResultTarget) {
  track("search_result_click", { paperId, target });
}

export function recordPaperPdfClick({ id, status }: Pick<Paper, "id" | "status">) {
  if (status === "published") track("paper_pdf_click", { paperId: id });
}

export function recordAbstractProgress(
  { id, status }: Pick<Paper, "id" | "status">,
  progress: AbstractProgress,
) {
  if (status !== "published") return;
  if (progress === "engaged") {
    track("abstract_engaged", { paperId: id });
  } else {
    track("abstract_depth", { paperId: id, depth: progress });
  }
}

export function recordAuthorProfileClick({ id, status }: Pick<Paper, "id" | "status">) {
  if (status === "published") track("author_profile_click", { paperId: id });
}
