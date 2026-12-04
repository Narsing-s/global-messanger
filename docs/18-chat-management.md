# Per-user chat deletion and clear history

This change adds chat management to the existing Supabase-backed messenger without changing the shared conversation/message model.

## User behavior

- **Delete chat** hides a conversation from the signed-in user's inbox. It does not delete the conversation, messages, attachments, group membership, or another participant's history.
- A newer incoming message makes a hidden chat visible again. Opening a direct conversation from People also restores it to the inbox.
- **Clear chat** hides messages at or before the user's clear timestamp. New messages remain visible. Other participants' message history is unchanged.
- Both operations are account-level and synchronize across devices signed into the same Messenger account.
- Both actions require an explicit confirmation in the existing chat menu.

## Data model and security

The forward-only migration `20261204120000_gm_conversation_user_state.sql` creates `public.gm_conversation_user_state`, keyed by conversation and user. It stores only `hidden_at`, `cleared_at`, and `updated_at`. RLS restricts every row to the authenticated user's mapped Messenger profile and an existing conversation membership.

No existing table, row, message, attachment, storage object, or other app's data is modified. There is no physical delete in either flow.

## Deployment order

1. Apply the new migration to a disposable Supabase environment first.
2. Run `supabase/tests/gm_conversation_user_state_verification.sql`.
3. Run web build and browser tests, then Android validation (the Android app packages the same web client through Capacitor).
4. Apply the migration to the target Supabase project before deploying the client branch.
5. Verify with two test accounts: deleting/clearing from account A must not remove account B's history; a new incoming message must restore A's deleted chat; a newly sent message after clear must be visible.

Do not deploy the client before the migration is applied: the new inbox and message queries depend on the new state table.

## Recovery

To restore a hidden chat, update that user's `hidden_at` to NULL. To show the old messages again, update that user's `cleared_at` to NULL. These are per-user state changes; no message reconstruction is needed because the original messages are retained.
