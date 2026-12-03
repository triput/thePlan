/**
 * Google private beta: explicit covering-refresh request building and outcome
 * classification. Pure (no fetch, no import.meta) so node:test can cover it.
 *
 * Rules:
 * - Only a 2xx covering response can be success; errors never are.
 * - 503 CALENDAR_REFRESH_OUTCOME_UNKNOWN is "uncertain": availability may be
 *   stale and the caller must not replay automatically.
 * - 503 CALENDAR_REFRESH_NOT_CONFIGURED means the route is unbound; nothing ran.
 * - A CALENDAR_ACCOUNT_DISCONNECTED preflight row means reconnect the same account.
 */
import type {
  CalendarSubscription,
  CoveringRefreshRequest,
  CoveringRefreshResponse,
} from "./api";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** Server cap (covering_refresh_window.COVERING_PULL_WINDOW_MAX). */
export const COVERING_WINDOW_MAX_DAYS = 42;
/** Server cap (CoveringRefreshRequest.subscription_ids max_length). */
export const COVERING_MAX_SUBSCRIPTIONS = 20;
/** Past days pulled for display, matching the former connect import (−7 days). */
export const COVERING_LOOKBACK_DAYS = 7;
/** Minimum forward pull, matching the former connect import (+21 days). */
export const COVERING_MIN_FORWARD_DAYS = 21;
/** Mirrors calendar_freshness.MIN_COVERAGE_PAD (24 h). */
const MIN_COVERAGE_PAD_MS = DAY_MS;
/** Mirrors COVERAGE_SYNC_FETCH_HEADROOM (15 min), plus slack for clock skew. */
const FORWARD_HEADROOM_MS = 60 * MINUTE_MS;

export interface CoveringWindowSettings {
  upcoming_horizon_days?: number | null;
  inter_block_buffer_minutes?: number | null;
}

/**
 * Pull window that covers the server's required window
 * [now − pad, now + horizon + pad] with headroom. The server does not widen
 * the window, so the client must ask for enough; the span is capped at 42 days.
 */
export function googleCoveringWindow(
  now: Date,
  settings?: CoveringWindowSettings | null,
): { window_start: string; window_end: string } {
  const horizonDays = Math.max(1, Number(settings?.upcoming_horizon_days ?? 7) || 7);
  const bufferMs = Math.max(0, Number(settings?.inter_block_buffer_minutes ?? 0) || 0) * MINUTE_MS;
  const padMs = Math.max(MIN_COVERAGE_PAD_MS, bufferMs);
  const nowMs = now.getTime();
  const endMs = nowMs + Math.max(COVERING_MIN_FORWARD_DAYS * DAY_MS, horizonDays * DAY_MS + padMs + FORWARD_HEADROOM_MS);
  let startMs = nowMs - Math.max(COVERING_LOOKBACK_DAYS * DAY_MS, padMs + FORWARD_HEADROOM_MS);
  if (endMs - startMs > COVERING_WINDOW_MAX_DAYS * DAY_MS) {
    startMs = endMs - COVERING_WINDOW_MAX_DAYS * DAY_MS;
  }
  return {
    window_start: new Date(startMs).toISOString(),
    window_end: new Date(endMs).toISOString(),
  };
}

/** Enabled subscription IDs for one account, in server order. */
export function enabledSubscriptionIds(
  subscriptions: Pick<CalendarSubscription, "id" | "is_enabled">[],
): string[] {
  return subscriptions.filter((s) => s.is_enabled).map((s) => s.id);
}

export function buildGoogleCoveringRequest(
  subscriptionIds: string[],
  now: Date,
  settings?: CoveringWindowSettings | null,
): CoveringRefreshRequest {
  return {
    subscription_ids: subscriptionIds.slice(0, COVERING_MAX_SUBSCRIPTIONS),
    ...googleCoveringWindow(now, settings),
  };
}

export type GoogleRefreshKind =
  | "ready"
  | "not_ready"
  | "disconnected"
  | "uncertain"
  | "not_configured"
  | "no_calendars"
  | "failed";

export interface GoogleRefreshOutcome {
  kind: GoogleRefreshKind;
  /** True only for a complete import with scheduling_ready === true. */
  success: boolean;
  message: string;
  upserted: number;
  /** ISO time the outcome was observed (for the operator's record). */
  at: string;
}

const DISCONNECTED_CODES = new Set(["CALENDAR_ACCOUNT_DISCONNECTED"]);

function timeLabel(at: Date): string {
  return at.toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

export function noCalendarsOutcome(at: Date): GoogleRefreshOutcome {
  return {
    kind: "no_calendars",
    success: false,
    message: "No enabled Google calendars. Choose calendars and save, then refresh.",
    upserted: 0,
    at: at.toISOString(),
  };
}

export function classifyCoveringResponse(
  response: CoveringRefreshResponse,
  at: Date,
): GoogleRefreshOutcome {
  const upserted = response.results.reduce((sum, row) => sum + (row.upserted || 0), 0);
  const base = { upserted, at: at.toISOString() };
  const codes = response.results
    .map((row) => row.preflight_code ?? row.cause)
    .filter((code): code is string => Boolean(code));
  if (response.results.some((row) => row.preflight_code && DISCONNECTED_CODES.has(row.preflight_code))) {
    return {
      ...base,
      kind: "disconnected",
      success: false,
      message:
        "Google account disconnected. Stop scheduling and reconnect the same account in Settings, then refresh once.",
    };
  }
  const readiness = response.scheduling_readiness;
  if (response.overall_outcome === "success") {
    if (readiness?.scheduling_ready === true) {
      return {
        ...base,
        kind: "ready",
        success: true,
        message: `Google Calendar refreshed: ${upserted} event${upserted === 1 ? "" : "s"}. Scheduling ready.`,
      };
    }
    const why =
      readiness?.blocking_summary?.[0] ?? readiness?.assessment_error ?? "readiness was not confirmed";
    return {
      ...base,
      kind: "not_ready",
      success: false,
      message: `Google Calendar refreshed, but scheduling is not ready (${why}).`,
    };
  }
  if (response.overall_outcome === "partial") {
    return {
      ...base,
      kind: "not_ready",
      success: false,
      message: `Google Calendar refresh was partial${codes.length ? ` (${codes.join(", ")})` : ""}. Availability may be incomplete.`,
    };
  }
  return {
    ...base,
    kind: "failed",
    success: false,
    message: `Google Calendar refresh did not import${codes.length ? ` (${codes.join(", ")})` : ""}.`,
  };
}

/** Duck-typed so it accepts api.ApiError without importing runtime code. */
export interface ErrorLike {
  status?: number;
  code?: string;
  message?: string;
}

export function classifyCoveringError(error: unknown, at: Date): GoogleRefreshOutcome {
  const err = (error ?? {}) as ErrorLike;
  const base = { success: false, upserted: 0, at: at.toISOString() } as const;
  if (err.status === 503 && err.code === "CALENDAR_REFRESH_OUTCOME_UNKNOWN") {
    return {
      ...base,
      kind: "uncertain",
      message:
        `Refresh outcome uncertain (${timeLabel(at)}). Treat availability as possibly stale. ` +
        "Do not retry automatically: after this finishes, refresh at most once. If it is uncertain again, stop and report.",
    };
  }
  if (err.status === 503 && err.code === "CALENDAR_REFRESH_NOT_CONFIGURED") {
    return {
      ...base,
      kind: "not_configured",
      message: "Calendar refresh is not configured on this server. Nothing was imported.",
    };
  }
  if (err.status === 504) {
    return {
      ...base,
      kind: "failed",
      message: `Google Calendar refresh timed out (${timeLabel(at)}). Stop and report before refreshing again.`,
    };
  }
  const code = err.code ? ` (${err.code})` : err.status ? ` (HTTP ${err.status})` : "";
  return { ...base, kind: "failed", message: `Couldn't refresh Google Calendar${code}.` };
}
