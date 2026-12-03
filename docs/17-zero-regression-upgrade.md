# Zero-regression upgrade baseline

## Change contract

This upgrade is isolated from `main` on `upgrade/zero-regression-20261204`.
The existing production branch is not modified by this baseline commit.

The upgrade must remain additive:
- Do not redesign, rename, remove, or rearrange existing screens or navigation.
- Do not change existing authentication, conversation, message, group, story, media, call, notification, or profile behavior as part of an unrelated feature.
- Do not rewrite or replace the current data layer or realtime transport.
- Do not edit or delete existing migrations, user data, secrets, environment configuration, release artifacts, or signing configuration.
- Add database changes only as new forward-only migrations, with safe defaults and explicit rollback/recovery notes.
- Gate every new capability behind an opt-in/feature flag until its end-to-end checks pass.
- Preserve current APIs and event contracts; introduce versioned/additive contracts for new behavior.
- Never merge this branch or deploy it automatically as part of this work.

A zero-regression guarantee cannot be established by code review alone. A change is eligible for merge only after the existing regression suite passes and the affected production journeys are verified on web and Android.

## Repository baseline observed on 2026-12-04

- Default branch: `main`.
- The main branch contains React + Vite + Capacitor web/Android client code, Supabase client integration and `gm_*` migrations.
- The current socket adapter uses Supabase Realtime channels for presence, inbox, conversation messages, typing and call-signal notifications; message sends are routed through the existing API adapter. Do not replace this transport without a separately reviewed migration plan.
- The repository also contains legacy Cloudflare workspace files and documentation describing older Fastify/Socket.IO/PostgreSQL flows. These descriptions and scripts must not be assumed to represent the active production data path.
- Existing CI includes a web build workflow and an Android validation workflow. The Android workflow builds a debug APK and launches it in an emulator.
- Existing E2E scripts include endpoints and Socket.IO expectations from the earlier server architecture. Validate their compatibility before treating them as authoritative checks for the Supabase-backed main branch.
- Existing product feature registry already tracks many planned/partial capabilities, including message operations, media, calls, privacy, security, advanced messaging, AI, offline reliability and performance. Do not add duplicate UI or duplicate feature implementations.
- The repository has many historical feature/fix branches. Several sampled branches are identical to or substantially behind/diverged from main. Do not merge or cherry-pick stale branches wholesale; compare individual changes against current main first.

## Mandatory pre-change audit

Before implementing each feature:
1. Trace its current UI entry point, feature registry entry, API/service call, backend authorization, database objects and mobile behavior.
2. Search the full repository for existing implementations and prior branch work to prevent duplicates.
3. Record the current behavior and the regression test that protects it.
4. Confirm whether the active implementation uses Supabase, the legacy Cloudflare workspace, or another documented integration.
5. Check RLS, membership rules, privacy visibility and authorization for every new data path.
6. Identify migrations, scheduled jobs, push permissions, native Android permissions and external secrets required.
7. Keep the feature disabled by default until the new end-to-end tests pass.

## Required regression gates

### Web
- TypeScript project build and Vite production build.
- Existing local verification and smoke scripts, after confirming their expected backend matches the active deployment.
- Registration, login, session restore and logout.
- Two-account direct chat, realtime delivery, acknowledgements, read/delivery state and reconnect.
- Group create/join/member/admin permissions and unauthorized-access rejection.
- Stories, profile visibility and privacy rules.
- Existing message edit/delete/reply/reaction/pin/save/search behavior.
- Media upload, persistence, download and failure/retry behavior.
- Notification preferences and delivery.
- Call setup, permission denial, reconnect and call-signal isolation.
- E2EE supported-device and unsupported-device rendering.

### Android
- Capacitor sync and debug build.
- Physical-device startup, login and session restoration.
- Backend connectivity, realtime chat, notifications and media.
- Camera/microphone permissions, calls and background/resume behavior.
- Offline/reconnect and process restart.
- Verify existing navigation, layout and account flows remain unchanged.

### Data and security
- Apply migrations to a disposable database before any shared environment.
- Verify migration idempotency/ordering where supported and test rollback/recovery.
- Verify RLS for owner, conversation member, group admin and non-member roles.
- Verify no service-role key or provider secret enters the client bundle.
- Verify existing rows and storage objects are preserved.

## Upgrade sequence

1. Establish reproducible baseline builds and identify which existing E2E scripts still match the active backend.
2. Close P0 correctness/security/reliability gaps in existing features before adding new surface area.
3. Add advanced messaging/social capabilities only where the current feature registry confirms they are absent.
4. Add call, notification and multi-device improvements behind independent flags.
5. Add AI capabilities as optional, privacy-aware integrations; never send private content to an AI provider without clear user action and disclosure.
6. Run the full web + Android regression matrix and publish a draft PR for review. No direct merge or production deployment.

## First additive Supabase hardening change

- Added four forward-only migrations:
  - `20261203190902_gm_privacy_aware_message_read_status.sql`
  - `20261203191002_gm_conversation_read_status.sql`
  - `20261203191145_gm_protect_read_receipt_column.sql`
  - `20261203191229_gm_restrict_membership_read_columns.sql`
- Added privacy-aware message and batched conversation read-status RPCs. Both require an authenticated Messenger profile and conversation membership, and filter other members' read markers according to `gm_privacy_settings.read_receipts` (missing settings retain the current default of enabled).
- Message-info, conversation details and inbox membership summaries now use the RPCs rather than directly selecting other members' `last_read_at` values.
- Restricted authenticated clients from table-wide SELECT on `gm_conversation_members`; they retain SELECT only for `conversation_id`, `user_id` and `joined_at`. The existing ability to update `last_read_at` remains intact. This closes direct PostgREST reads of private read markers, not just the app's normal UI path.
- Added read-only structural/security tests under `supabase/tests/` for RPC authorization, privacy filtering and column privileges.
- All four migrations were applied to the connected Supabase project. Structural/privilege verification passed. Inventory remains 28 `gm_*` tables, 65 `gm_*` RLS policies and 2 existing Messenger buckets; no application rows, table definitions, storage objects or other apps' data were changed.

## Baseline limitations

The GitHub repository API can inspect committed source, branches, migrations and workflow definitions, but cannot prove behavior against the user's live Supabase project, production secrets, real Android devices or real user accounts. Those checks must be run in the configured CI environment and on authorized test devices before release.
