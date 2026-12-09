import test from 'node:test';
import assert from 'node:assert/strict';
import { clearDraft, readDraft, saveDraft } from '../apps/web/src/draft-store.js';

function createStorage() {
  const values = new Map();
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
    values
  };
}

test('drafts are restored for the same account and conversation', () => {
  const storage = createStorage();
  assert.equal(saveDraft('user-a', 'chat-1', 'hello again', storage), true);
  assert.equal(readDraft('user-a', 'chat-1', storage), 'hello again');
});

test('drafts are isolated between accounts and conversations', () => {
  const storage = createStorage();
  saveDraft('user-a', 'chat-1', 'private draft A', storage);
  saveDraft('user-a', 'chat-2', 'draft B', storage);
  assert.equal(readDraft('user-b', 'chat-1', storage), '');
  assert.equal(readDraft('user-a', 'chat-2', storage), 'draft B');
});

test('saving an empty draft removes only that draft', () => {
  const storage = createStorage();
  saveDraft('user-a', 'chat-1', 'unsent', storage);
  saveDraft('user-a', 'chat-2', 'keep this', storage);
  assert.equal(saveDraft('user-a', 'chat-1', '', storage), true);
  assert.equal(readDraft('user-a', 'chat-1', storage), '');
  assert.equal(readDraft('user-a', 'chat-2', storage), 'keep this');
});

test('storage failures never throw into the messaging flow', () => {
  const broken = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('quota'); },
    removeItem() { throw new Error('blocked'); }
  };
  assert.equal(readDraft('user-a', 'chat-1', broken), '');
  assert.equal(saveDraft('user-a', 'chat-1', 'draft', broken), false);
  assert.equal(clearDraft('user-a', 'chat-1', broken), false);
});

test('invalid identifiers are ignored', () => {
  const storage = createStorage();
  assert.equal(saveDraft('', 'chat-1', 'draft', storage), false);
  assert.equal(readDraft('user-a', '', storage), '');
  assert.equal(storage.values.size, 0);
});
