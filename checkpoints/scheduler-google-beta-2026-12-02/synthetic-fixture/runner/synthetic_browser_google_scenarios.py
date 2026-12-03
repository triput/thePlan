"""Browser-specific inventory using the frozen Google synthetic peer scripts."""
from dataclasses import dataclass
from datetime import timedelta, timezone


@dataclass(frozen=True)
class Scenario:
    scripts: tuple
    expected_status: int
    expected_marker: str


def google_browser_scenario(case, body, *, calendar_id, expected_subscription_id, token_expired):
    """Use the browser's actual requested window to pin the exact provider query."""
    from app.schemas.calendar import CoveringRefreshRequest
    from np_provider_transcript import (
        google_busy_event, google_calendar_list_page_script, google_events_one_page_script,
        google_offsetless_event, google_token_invalid_grant_script,
        google_token_refresh_success_script, oauth_ack_fault_scripts,
    )
    from np_runner_entry import _google_calendar_list_exact_query, _google_events_exact_query

    cases = {"ready", "missing-zone", "unknown-ack", "disconnected"}
    if case not in cases or calendar_id != "np-browser-primary":
        raise ValueError("unexpected browser scenario")
    request = CoveringRefreshRequest.model_validate_json(body)
    if [str(i) for i in request.subscription_ids] != [str(expected_subscription_id)]:
        raise ValueError("unexpected browser scenario subscription")
    start, end = request.window_start, request.window_end
    if start.utcoffset() is None or end.utcoffset() is None or end - start < timedelta(hours=3):
        raise ValueError("unexpected browser scenario window")
    if case in ("unknown-ack", "disconnected"):
        if token_expired is not True:
            raise ValueError("fault scenario needs expired synthetic credential")
        if case == "unknown-ack":
            (fault,) = tuple(s for s in oauth_ack_fault_scripts() if s.script_id == "T06-MALFORMED-ACK")
            return Scenario((fault,), 503, "CALENDAR_REFRESH_OUTCOME_UNKNOWN")
        return Scenario((google_token_invalid_grant_script(),), 200, "CALENDAR_ACCOUNT_DISCONNECTED")

    start = (start.astimezone(timezone.utc) + timedelta(hours=1)).replace(microsecond=0)
    finish = start + timedelta(hours=1)
    eid = "np-browser-" + case
    if case == "missing-zone":
        entries = [{"id": "np-browser-decoy", "timeZone": "Asia/Tokyo"}]
        event = google_offsetless_event(
            event_id=eid, start_local=start.replace(tzinfo=None).isoformat(),
            end_local=finish.replace(tzinfo=None).isoformat(),
        )
        marker = "missing_source_zone"
    else:
        entries = [{"id": calendar_id, "primary": True, "timeZone": "UTC"}]
        event = google_busy_event(event_id=eid, start_z=start.strftime("%Y-%m-%dT%H:%M:%SZ"), end_z=finish.strftime("%Y-%m-%dT%H:%M:%SZ"))
        marker = "known_refresh"
    scripts = [google_token_refresh_success_script()] if token_expired else []
    scripts.append(google_calendar_list_page_script(
        base_query=_google_calendar_list_exact_query(), page_index=1,
        entries=entries, has_next=False, script_tag="BROWSER-" + case,
    ))
    scripts.append(google_events_one_page_script(
        calendar_id=calendar_id, exact_query=_google_events_exact_query(request.window_start, request.window_end),
        event=event,
    ))
    return Scenario(tuple(scripts), 200, marker)