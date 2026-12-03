"""Serial stdio-to-ASGI bridge for an owned synthetic browser fixture."""
import base64
import json

from synthetic_browser_request_boundary import admit
from synthetic_browser_response_boundary import admit_response

_FRAME_LIMIT = 40 * 1024
_REQUEST_LIMIT = 64


def _unique_fields(pairs):
    fields = {}
    for key, value in pairs:
        if key in fields:
            raise ValueError("duplicate bridge field")
        fields[key] = value
    return fields


def serve(client, incoming, outgoing, *, account_id, subscription_ids, calendar_ids,
          fixture_client_id, fixture_callback, fixture_origin, inventory_reader=None, observe=None):
    """Use one persistent in-process client and stop on any protocol or ASGI error.

    Streams are binary, supplied by the owned operator. Identity and cookies are
    fixture-owned. No browser headers, cookie values, or external URL are read.
    """
    for _ in range(_REQUEST_LIMIT + 1):
        frame = incoming.readline(_FRAME_LIMIT + 1)
        if not frame:
            return True
        try:
            if _ == _REQUEST_LIMIT or len(frame) > _FRAME_LIMIT or not frame.endswith(b"\n"):
                raise ValueError("bridge frame bound")
            envelope = json.loads(frame, object_pairs_hook=_unique_fields)
            if type(envelope) is not dict or set(envelope) != {"method", "target", "body"}:
                raise ValueError("bridge envelope refused")
            if type(envelope["method"]) is not str or type(envelope["body"]) is not str:
                raise ValueError("bridge request types refused")
            current_account, current_subscriptions = (
                inventory_reader() if inventory_reader is not None else (account_id, subscription_ids)
            )
            req = admit(envelope["method"], envelope["target"], envelope["body"].encode("utf-8"),
                        account_id=current_account, subscription_ids=current_subscriptions, calendar_ids=calendar_ids)
            target = req.path + ("?" + req.query if req.query else "")
            headers = {"content-type": "application/json"} if req.body else {}
            response = client.request(req.method, target, content=req.body, headers=headers, follow_redirects=False)
            safe = admit_response(req.path, response.status_code, response.content,
                                  tuple(response.headers.get_list("location")),
                                  fixture_client_id=fixture_client_id, fixture_callback=fixture_callback,
                                  fixture_origin=fixture_origin)
            if observe is not None:
                observe(req.method, req.path, safe.status)
            reply = {"status": safe.status, "body_b64": base64.b64encode(safe.body).decode("ascii"),
                     "location": safe.location}
        except Exception:
            outgoing.write(b'{"stop":"SYNTHETIC_BRIDGE_REFUSED"}\n')
            outgoing.flush()
            return False
        outgoing.write(json.dumps(reply, separators=(",", ":")).encode("ascii") + b"\n")
        outgoing.flush()