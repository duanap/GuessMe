# Guess Me contributor instructions

- V1.0 specification: `docs/01-project-requirements.md`, `02-game-rules.md`, `03-state-machine.md`, `05-realtime-protocol.md`; design references are illustrative only. User-approved changes override the baseline. Read `docs/08-implementation-plan.md` and `09-tests-acceptance.md` before implementation.
- Keep the server authoritative and enforce hidden identities with explicit per-player projections, never client-side CSS hiding. Put enforceable invariants in types, runtime validation and tests, not duplicated instructions.
- Keep single-instance Vue/TypeScript/Node/Socket.IO architecture. No database, Docker, 3D, AI, internal voice, paid API/GitHub features, or out-of-scope modes. Do not add placeholder controls for unsupported functions.
- Respect unrelated user changes. Do not merge, deploy or modify remote repository protection without authorization. Run actual local checks; report unverified items and never fabricate test results.
