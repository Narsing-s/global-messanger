const PREFIX = 'gm:draft:v1:';

function storageOrNull(storage) {
  if (storage) return storage;
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function keyFor(userId, conversationId) {
  if (!userId || !conversationId) return null;
  return `${PREFIX}${encodeURIComponent(userId)}:${encodeURIComponent(conversationId)}`;
}

/**
 * Read a draft from sessionStorage. Drafts are scoped to both account and chat.
 * This is intentionally session-only; it is not a backup or encrypted vault.
 */
export function readDraft(userId, conversationId, storage) {
  const key = keyFor(userId, conversationId);
  const target = storageOrNull(storage);
  if (!key || !target) return '';
  try {
    return target.getItem(key) || '';
  } catch {
    return '';
  }
}

export function saveDraft(userId, conversationId, value, storage) {
  const key = keyFor(userId, conversationId);
  const target = storageOrNull(storage);
  if (!key || !target) return false;
  try {
    if (value.length === 0) target.removeItem(key);
    else target.setItem(key, value);
    return true;
  } catch {
    // Storage can be disabled or full. Draft saving must never block messaging.
    return false;
  }
}

export function clearDraft(userId, conversationId, storage) {
  const key = keyFor(userId, conversationId);
  const target = storageOrNull(storage);
  if (!key || !target) return false;
  try {
    target.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
