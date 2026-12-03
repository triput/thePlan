import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CoveringRefreshResponse } from "../src/api.ts";
import {
  COVERING_WINDOW_MAX_DAYS,
  buildGoogleCoveringRequest,
  classifyCoveringError,
  classifyCoveringResponse,
  enabledSubscriptionIds,
  googleCoveringWindow,
} from "../src/googleCoveringRefresh.ts";

const NOW = new Date("2026-12-02T18:00:00.000Z");
const DAY = 86_400_000;

function response(overrides: Partial<CoveringRefreshResponse> = {}): CoveringRefreshResponse {
  return {
    window_requested: { start: "a", end: "b" },
    window_effective: { start: "a", end: "b" },
    window_widened: false,
    window_widen_reason: "none",
    overall_outcome: "success",
    action_summary: { requested: 1, preflight_rejected: 0, import_attempted: 1, import_ok: 1, import_failed: 0 },
    results: [
      {
        subscription_id: "sub-1",
        phase: "import",
        status: "ok",
        preflight_code: null,
        preflight_effects: [],
        cause: null,
        upserted: 2,
      },
    ],
    coverage_action: { window: { start: "a", end: "b" }, all_requested_covering_ok: true, freshness_requested: {} },
    scheduling_readiness: {
      evaluated_at: NOW.toISOString(),
      scheduling_revision: 4,
      horizon: null,
      horizon_label: null,
      scheduling_ready: true,
      blocking_summary: [],
      assessment_error: null,
    },
    scheduling_revision_at_start: 1,
    scheduling_revision_at_end: 4,
    scheduling_revision_bumped: true,
    ...overrides,
  };
}

describe("googleCoveringWindow", () => {
  it("defaults to the former connect span (−7d/+21d), covering pad and horizon", () => {
    const w = googleCoveringWindow(NOW);
    assert.equal(w.window_start, new Date(NOW.getTime() - 7 * DAY).toISOString());
    assert.equal(w.window_end, new Date(NOW.getTime() + 21 * DAY).toISOString());
  });

  it("extends the end past horizon + pad for long horizons", () => {
    const w = googleCoveringWindow(NOW, { upcoming_horizon_days: 30, inter_block_buffer_minutes: 5 });
    const end = Date.parse(w.window_end);
    assert.ok(end >= NOW.getTime() + 30 * DAY + DAY, "end covers horizon + 24h pad");
    assert.ok(end - Date.parse(w.window_start) <= COVERING_WINDOW_MAX_DAYS * DAY);
    assert.ok(Date.parse(w.window_start) <= NOW.getTime() - DAY, "start covers the 24h pad");
  });

  it("never exceeds the 42-day server cap", () => {
    const w = googleCoveringWindow(NOW, { upcoming_horizon_days: 60 });
    assert.equal(Date.parse(w.window_end) - Date.parse(w.window_start), COVERING_WINDOW_MAX_DAYS * DAY);
  });
});

describe("request building", () => {
  it("sends only enabled subscription ids, capped at 20", () => {
    const ids = enabledSubscriptionIds([
      { id: "a", is_enabled: true },
      { id: "b", is_enabled: false },
      { id: "c", is_enabled: true },
    ]);
    assert.deepEqual(ids, ["a", "c"]);
    const many = Array.from({ length: 25 }, (_, i) => `s${i}`);
    assert.equal(buildGoogleCoveringRequest(many, NOW).subscription_ids.length, 20);
    assert.deepEqual(Object.keys(buildGoogleCoveringRequest(ids, NOW)).sort(), [
      "subscription_ids",
      "window_end",
      "window_start",
    ]);
  });
});

describe("classifyCoveringResponse", () => {
  it("is success only for success + scheduling_ready true", () => {
    const o = classifyCoveringResponse(response(), NOW);
    assert.equal(o.kind, "ready");
    assert.equal(o.success, true);
    assert.equal(o.upserted, 2);
  });

  it("success without readiness is not success", () => {
    const o = classifyCoveringResponse(
      response({
        scheduling_readiness: {
          evaluated_at: null,
          scheduling_revision: null,
          horizon: null,
          horizon_label: null,
          scheduling_ready: false,
          blocking_summary: ["coverage stale"],
          assessment_error: null,
        },
      }),
      NOW,
    );
    assert.equal(o.kind, "not_ready");
    assert.equal(o.success, false);
    assert.match(o.message, /coverage stale/);
  });

  it("a disconnected preflight row wins, even inside no_op", () => {
    const o = classifyCoveringResponse(
      response({
        overall_outcome: "no_op",
        results: [
          {
            subscription_id: "sub-1",
            phase: "preflight",
            status: "preflight_rejected",
            preflight_code: "CALENDAR_ACCOUNT_DISCONNECTED",
            preflight_effects: [],
            cause: null,
            upserted: 0,
          },
        ],
      }),
      NOW,
    );
    assert.equal(o.kind, "disconnected");
    assert.equal(o.success, false);
    assert.match(o.message, /reconnect the same account/);
  });

  it("partial and failed are never success", () => {
    assert.equal(classifyCoveringResponse(response({ overall_outcome: "partial" }), NOW).success, false);
    const failed = classifyCoveringResponse(response({ overall_outcome: "failed" }), NOW);
    assert.equal(failed.kind, "failed");
    assert.equal(failed.success, false);
  });
});

describe("classifyCoveringError", () => {
  it("503 OUTCOME_UNKNOWN is uncertain and forbids automatic retry", () => {
    const o = classifyCoveringError({ status: 503, code: "CALENDAR_REFRESH_OUTCOME_UNKNOWN" }, NOW);
    assert.equal(o.kind, "uncertain");
    assert.equal(o.success, false);
    assert.match(o.message, /Do not retry automatically/);
    assert.match(o.message, /2026-12-02 18:00 UTC/);
  });

  it("503 NOT_CONFIGURED is reported as unbound, not uncertain", () => {
    const o = classifyCoveringError({ status: 503, code: "CALENDAR_REFRESH_NOT_CONFIGURED" }, NOW);
    assert.equal(o.kind, "not_configured");
    assert.equal(o.success, false);
  });

  it("504 and unknown errors are failures", () => {
    assert.equal(classifyCoveringError({ status: 504, code: "CALENDAR_REFRESH_DEADLINE_EXCEEDED" }, NOW).kind, "failed");
    assert.equal(classifyCoveringError(new Error("network"), NOW).kind, "failed");
    assert.equal(classifyCoveringError(undefined, NOW).success, false);
  });
});
