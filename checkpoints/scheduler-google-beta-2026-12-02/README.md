# Scheduler Google private-beta checkpoint, December 2, 2026

This is a source and verification checkpoint on a separate branch. It preserves the pinned covering-refresh implementation overlay, Google calendar settings UI and its focused tests, and the synthetic browser fixture implementation. These are snapshots under this checkpoint directory. They are not applied to the release tree.

- Native Google calendar-list reuse v7 passed all ten cases, including a successful import with missing source timezone and a known blocked-readiness assessment. Success cleanup and independent reconciliation completed.
- Local synthetic browser S1 passed. The production calendar settings UI completed synthetic first connect and save with refresh disabled. The exact action inventory was callback 302, save 200, and no refresh. Both disposable containers were removed.
- Browser S2 stopped at the synthetic bridge after one manual refresh click. The evidence does not establish the Scheduler response. Exact-ID failure cleanup awaits authorization.
- Julie reached the synthetic page after protected PIN authentication. A second access prompt interrupted Connect before save. The temporary tunnel was retired and external closure was verified. This was an access-path finding, not a remote S1 pass.
- TCP-refusal v4 passed ten fake controls with a bounded launcher receipt. It does not have a native PASS. The v4 native command remains held.
- No live account, endpoint activation, or deployment is part of this checkpoint.

SHA256SUMS.txt lists files in this snapshot excluding itself. For repeatable release or runtime use, reconcile these pinned files with the intended release branch and build a newly reviewed fixture packet. Runtime credentials, real calendar data, live URLs, private keys, raw logs, and team messages are excluded.
