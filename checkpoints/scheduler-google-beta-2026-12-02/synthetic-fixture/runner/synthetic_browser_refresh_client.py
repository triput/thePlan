"""Wrap the fixture's in-process client for one declared native browser refresh."""
from urllib.parse import urlsplit

_REFRESH = "/api/v1/calendar/covering-refresh"


class BrowserRefreshClient:
    def __init__(self, client, *, make_scenario, make_peer):
        self.client = client
        self.make_scenario = make_scenario
        self.make_peer = make_peer
        self.refresh_count = 0
        self.evidence = None

    def request(self, method, target, **kwargs):
        if not (method == "POST" and urlsplit(target).path == _REFRESH):
            return self.client.request(method, target, **kwargs)
        self.refresh_count += 1
        if self.refresh_count != 1:
            raise RuntimeError("unexpected extra browser refresh")
        scenario = self.make_scenario(kwargs["content"])
        peer = self.make_peer(scenario.scripts)
        try:
            peer.start_background(seconds=120)
            response = self.client.request(method, target, **kwargs)
        finally:
            retirement = peer.retire_owned(join_seconds=5)
            if retirement.get("joined") is not True or retirement.get("worker_error_kind") is not None:
                raise RuntimeError("synthetic peer did not retire cleanly")
        state = peer.sanitized_state()
        visits = state.get("exchange_inventory") or []
        expected = [script.steps[0].method for script in scenario.scripts]
        if (state.get("connection_count_admitted") != len(expected)
                or state.get("connection_count_served") != len(expected)
                or [visit.get("method") for visit in visits] != expected
                or any(visit.get("close_mode_observed") != "orderly_close_notify" for visit in visits)
                or any(visit.get("query_verified") is not True for visit in visits if visit.get("method") == "GET")):
            raise RuntimeError("browser peer exchange inventory mismatch")
        if response.status_code != scenario.expected_status:
            raise RuntimeError("browser status mismatch")
        data = response.json()
        marker = scenario.expected_marker
        if marker == "CALENDAR_REFRESH_OUTCOME_UNKNOWN":
            accepted = data.get("code") == marker
        else:
            rows = data.get("results")
            readiness = data.get("scheduling_readiness") or {}
            row = rows[0] if isinstance(rows, list) and len(rows) == 1 else {}
            if marker == "CALENDAR_ACCOUNT_DISCONNECTED":
                accepted = row.get("status") == "preflight_rejected" and row.get("preflight_code") == marker
            else:
                ready = readiness.get("scheduling_ready")
                accepted = (data.get("overall_outcome") == "success" and row.get("status") == "ok"
                            and row.get("upserted") == 1 and ready is (marker == "known_refresh"))
                if marker == "missing_source_zone":
                    accepted = accepted and any(
                        isinstance(line, str) and line.endswith(": missing_source_zone")
                        for line in (readiness.get("blocking_summary") or [])
                    )
        if not accepted:
            raise RuntimeError("browser refresh outcome mismatch")
        self.evidence = {"refresh_count": self.refresh_count, "http_status": response.status_code,
                         "marker": marker, "peer_exchanges": len(visits), "peer_joined": True}
        return response