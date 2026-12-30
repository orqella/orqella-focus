# Platform demulsification — Focus

Branch: `platform-demulsification` · PR target: `main`

[Shared tracker](https://github.com/orqella/orqella/blob/platform-demulsification/docs/platform-demulsification/README.md) ·
[Full plan](https://github.com/orqella/orqella/blob/platform-demulsification/docs/platform-demulsification/PLAN.md)

This is the long-running research, prototyping, development, integration and
completion branch for this repository. Status: prepared; awaiting the owner's
implementation `/goal`.

## Responsibilities

- P2/M3: evaluate and generalize Focus into a small independent Surface Host
  using shared Kit contracts and the destination descriptor.
- Preserve stable shortcuts, verified machine identity and required host
  services when the launcher closes or changes computers.
- Support the agreed module/board hosting model without requiring an opener's
  in-memory session or main-window navigation.
- M2/M5: shared reconnect presentation, restore hooks, compatibility and
  capability-negotiated behavior across native clients and browsers.

Keep full-shell Focus authority distinct from scoped standalone approval.
The host packaging decision remains an M0/spike outcome, not a decision made
by this branch-preparation commit.

## Completion evidence

Cold-open bookmarks and launch two independent work views, then close or
navigate Home. Verify the correct target, bridge services and draft retention.
Record Core/Kit/client pins and the supported older-client fallback.
