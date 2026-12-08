---
name: Court import retry safety
description: Reconcile confirmed import IDs before retrying after browser timeouts.
---

After confirming a real import, a browser timeout is not evidence that persistence failed. Reconcile the signed batch's deterministic process IDs before any retry or new preview.

**Why:** A real authenticated import completed every record while the browser automation timed out waiting for the final modal label. Starting another preview would create a different batch and could duplicate the import.

**How to apply:** Save a private, Git-ignored manifest with the source checksum, batch ID, expected process IDs and original-record snapshot hashes before confirmation. Never save session credentials or signed tokens. On interruption, inspect those IDs read-only first; do not start another batch automatically.

Keep the observer alive while the authorized UI batch is making progress. Next server-action responses can take substantially longer than the database commit itself; a short observation deadline must not close the browser midway through a healthy batch. Use checkpoints and an exclusive runner lock, and reconcile an interrupted batch before deciding how to continue.
