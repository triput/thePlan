/**
 * Synthetic DOM receipt for the Google private beta covering-refresh wiring.
 * Real api.ts request building; global fetch is a synthetic stub (no network,
 * no provider, no credentials). Mutations default to retry: 3 here so the
 * component's own retry: false is what prevents replay.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CalendarAccountsSections } from "../src/components/settings/CalendarAccountsSections";

const emitToast = vi.fn();
vi.mock("../src/components/ToastHost", () => ({
  emitToast: (...args: unknown[]) => emitToast(...args),
}));

type Call = { method: string; path: string; body: unknown };
let calls: Call[] = [];
let coveringReply: () => Response;

const GOOGLE = {
  id: "acct-google",
  provider: "google",
  account_email: "beta-user@example.test",
  is_enabled: true,
  mirror_blocks: false,
  sync_cursor: null,
  last_synced_at: null,
  token_expires_at: null,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
};
const MICROSOFT = { ...GOOGLE, id: "acct-ms", provider: "microsoft", account_email: "ms@example.test" };

const SUBS = [
  { id: "sub-primary", calendar_account_id: GOOGLE.id, external_calendar_id: "primary", summary: "Primary", role: "primary", is_enabled: true, sync_cursor: null },
  { id: "sub-off", calendar_account_id: GOOGLE.id, external_calendar_id: "off@example.test", summary: "Off", role: "informational", is_enabled: false, sync_cursor: null },
];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function page(items: unknown[]) {
  return { items, total: items.length, limit: 50, offset: 0 };
}

function coveringSuccess(ready = true) {
  return json({
    window_requested: { start: "s", end: "e" },
    window_effective: { start: "s", end: "e" },
    window_widened: false,
    window_widen_reason: "none",
    overall_outcome: "success",
    action_summary: { requested: 1, preflight_rejected: 0, import_attempted: 1, import_ok: 1, import_failed: 0 },
    results: [{ subscription_id: "sub-primary", phase: "import", status: "ok", preflight_code: null, preflight_effects: [], cause: null, upserted: 2 }],
    coverage_action: { window: { start: "s", end: "e" }, all_requested_covering_ok: true, freshness_requested: {} },
    scheduling_readiness: { evaluated_at: "t", scheduling_revision: 4, horizon: null, horizon_label: null, scheduling_ready: ready, blocking_summary: ready ? [] : ["stale"], assessment_error: null },
    scheduling_revision_at_start: 1,
    scheduling_revision_at_end: 4,
    scheduling_revision_bumped: true,
  });
}

function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input), "http://127.0.0.1");
  const method = (init?.method ?? "GET").toUpperCase();
  const body = typeof init?.body === "string" && init.body ? JSON.parse(init.body) : undefined;
  calls.push({ method, path: url.pathname, body });
  const p = url.pathname;
  if (p === "/api/v1/settings") return Promise.resolve(json({ upcoming_horizon_days: 7, inter_block_buffer_minutes: 5 }));
  if (p === "/api/v1/calendar/accounts" && method === "GET") return Promise.resolve(json(page([GOOGLE, MICROSOFT])));
  if (p === "/api/v1/calendar/calendars") return Promise.resolve(json(page([{ id: "primary", summary: "Primary", primary: true }])));
  if (p.endsWith("/subscriptions") && method === "GET") return Promise.resolve(json(page(SUBS)));
  if (p.endsWith("/subscriptions") && method === "PUT") return Promise.resolve(json(page([SUBS[0]])));
  if (p === "/api/v1/calendar/covering-refresh") return Promise.resolve(coveringReply());
  if (p.endsWith("/sync")) return Promise.resolve(json({ account_id: "x", upserted: 1 }));
  return Promise.resolve(json({ detail: "unexpected" }, 404));
}

const covering = () => calls.filter((c) => c.path === "/api/v1/calendar/covering-refresh");
const legacySync = () => calls.filter((c) => c.path.endsWith("/sync"));

function renderSections() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: 3, retryDelay: 1 } },
  });
  render(
    <QueryClientProvider client={client}>
      <CalendarAccountsSections enabled />
    </QueryClientProvider>,
  );
}

async function googleRow() {
  const email = await screen.findByText(GOOGLE.account_email);
  return email.closest("li") as HTMLElement;
}

beforeEach(() => {
  calls = [];
  emitToast.mockReset();
  coveringReply = () => coveringSuccess();
  vi.stubGlobal("fetch", vi.fn(fakeFetch));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Google Refresh uses covering-refresh", () => {
  it("manual Refresh posts once to covering-refresh with enabled subscriptions and never calls legacy sync", async () => {
    renderSections();
    const row = await googleRow();
    await userEvent.click(within(row).getByRole("button", { name: "Refresh" }));
    await screen.findByText(/Scheduling ready/);
    expect(covering()).toHaveLength(1);
    const body = covering()[0].body as Record<string, unknown>;
    expect(covering()[0].method).toBe("POST");
    expect(body.subscription_ids).toEqual(["sub-primary"]);
    expect(Object.keys(body).sort()).toEqual(["subscription_ids", "window_end", "window_start"]);
    expect(legacySync()).toHaveLength(0);
  });

  it("success without readiness is shown as not ready, not success", async () => {
    coveringReply = () => coveringSuccess(false);
    renderSections();
    const row = await googleRow();
    await userEvent.click(within(row).getByRole("button", { name: "Refresh" }));
    const notice = await screen.findByText(/scheduling is not ready/);
    expect(notice.getAttribute("data-refresh-kind")).toBe("not_ready");
    expect(screen.queryByText(/Scheduling ready/)).toBeNull();
  });

  it("503 OUTCOME_UNKNOWN shows an uncertain alert and is not replayed", async () => {
    coveringReply = () =>
      json({ detail: "Calendar refresh outcome is unknown. Do not retry automatically.", code: "CALENDAR_REFRESH_OUTCOME_UNKNOWN" }, 503);
    renderSections();
    const row = await googleRow();
    await userEvent.click(within(row).getByRole("button", { name: "Refresh" }));
    const alert = await within(row).findByRole("alert");
    expect(alert.getAttribute("data-refresh-kind")).toBe("uncertain");
    expect(alert.textContent).toMatch(/Do not retry automatically/);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(covering()).toHaveLength(1);
    expect(legacySync()).toHaveLength(0);
    expect(emitToast.mock.calls.flat().join(" ")).not.toMatch(/Scheduling ready|refreshed:/);
  });

  it("disconnected account tells the operator to reconnect the same account", async () => {
    coveringReply = () =>
      json({
        window_requested: { start: "s", end: "e" },
        window_effective: { start: "s", end: "e" },
        window_widened: false,
        window_widen_reason: "none",
        overall_outcome: "no_op",
        action_summary: { requested: 1, preflight_rejected: 1, import_attempted: 0, import_ok: 0, import_failed: 0 },
        results: [{ subscription_id: "sub-primary", phase: "preflight", status: "preflight_rejected", preflight_code: "CALENDAR_ACCOUNT_DISCONNECTED", preflight_effects: [], cause: null, upserted: 0 }],
        coverage_action: { window: { start: "s", end: "e" }, all_requested_covering_ok: false, freshness_requested: {} },
        scheduling_readiness: null,
        scheduling_revision_at_start: 1,
        scheduling_revision_at_end: null,
        scheduling_revision_bumped: false,
      });
    renderSections();
    const row = await googleRow();
    await userEvent.click(within(row).getByRole("button", { name: "Refresh" }));
    const alert = await within(row).findByRole("alert");
    expect(alert.getAttribute("data-refresh-kind")).toBe("disconnected");
    expect(alert.textContent).toMatch(/reconnect the same account/);
    expect(covering()).toHaveLength(1);
  });

  it("unbound route (503 NOT_CONFIGURED) is reported, not retried, not success", async () => {
    coveringReply = () => json({ detail: "Calendar refresh is not configured.", code: "CALENDAR_REFRESH_NOT_CONFIGURED" }, 503);
    renderSections();
    const row = await googleRow();
    await userEvent.click(within(row).getByRole("button", { name: "Refresh" }));
    const status = await within(row).findByText(/not configured on this server/);
    expect(status.getAttribute("data-refresh-kind")).toBe("not_configured");
    expect(covering()).toHaveLength(1);
    expect(legacySync()).toHaveLength(0);
  });

  it("subscription save with Refresh after save uses covering-refresh with the saved ids", async () => {
    renderSections();
    const row = await googleRow();
    expect(await within(row).findByText("Refresh after save")).toBeTruthy();
    await userEvent.click(await within(row).findByRole("button", { name: "Save calendars" }));
    await screen.findByText(/Scheduling ready/);
    const put = calls.filter((c) => c.method === "PUT");
    expect(put).toHaveLength(1);
    expect(covering()).toHaveLength(1);
    expect((covering()[0].body as Record<string, unknown>).subscription_ids).toEqual(["sub-primary"]);
    expect(legacySync()).toHaveLength(0);
    expect(emitToast).toHaveBeenCalledWith("Calendars saved");
  });

  it("subscription save whose refresh is uncertain still reports the save, and the refresh as uncertain", async () => {
    coveringReply = () =>
      json({ detail: "unknown", code: "CALENDAR_REFRESH_OUTCOME_UNKNOWN" }, 503);
    renderSections();
    const row = await googleRow();
    await userEvent.click(await within(row).findByRole("button", { name: "Save calendars" }));
    const alert = await within(row).findByRole("alert");
    expect(alert.getAttribute("data-refresh-kind")).toBe("uncertain");
    expect(emitToast).toHaveBeenCalledWith("Calendars saved");
    expect(emitToast).not.toHaveBeenCalledWith("Couldn't save calendar subscriptions");
    expect(covering()).toHaveLength(1);
  });
});

describe("Microsoft is unchanged", () => {
  it("Microsoft Sync now still uses the legacy sync route", async () => {
    renderSections();
    const email = await screen.findByText(MICROSOFT.account_email);
    const row = email.closest("li") as HTMLElement;
    await userEvent.click(within(row).getByRole("button", { name: "Sync now" }));
    await waitFor(() => expect(legacySync()).toHaveLength(1));
    expect(legacySync()[0].path).toBe(`/api/v1/calendar/accounts/${MICROSOFT.id}/sync`);
    expect(covering()).toHaveLength(0);
  });
});
