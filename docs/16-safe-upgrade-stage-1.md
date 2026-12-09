# Global Messenger — Safe Upgrade Stage 1

This stage adds a small, additive user-experience improvement and strengthens Android CI without changing the database schema or production infrastructure.

## Included

### Per-conversation draft recovery

- Unsent text drafts are saved per signed-in account and conversation.
- Switching conversations restores the matching draft.
- Successful sends clear the corresponding draft.
- Drafts use browser/WebView `sessionStorage`, not persistent `localStorage` or the server database.
- Storage failures are non-fatal and never block sending.
- Draft keys are scoped by account and conversation to avoid cross-account mix-ups.

**Privacy limitation:** session storage is scoped to the current browser/app session and is not an encrypted vault or a cross-device backup. Do not use it for passwords, recovery codes or other secrets. Clearing the browser/app session can remove drafts.

### Non-destructive startup recovery

If the cached user JSON is malformed, startup now removes only the two invalid authentication cache entries. It no longer clears every origin-local setting.

### Android validation workflow

The emulator job now requests a Google APIs system image, forces a fresh AVD, disables animations and uses headless/software-rendered emulator options. This addresses the observed CI failure where the APK compiled successfully but the emulator never appeared as an ADB device.

## Verification

Run:

```bash
npm run test:drafts
npm run build
```

The draft-store tests cover restoration, account/chat isolation, clearing, invalid identifiers and storage failures.

The Android workflow separately builds the debug APK and runs an emulator launch smoke test. Emulator startup remains dependent on GitHub-hosted runner availability; a successful APK build alone is not an emulator pass.

## Data and infrastructure safety

- No SQL migration is added.
- No existing account, message, attachment, profile, key or session record is modified.
- No paid provider or new hosted service is introduced.
- No existing messaging, call, story, profile or security feature is removed.
