export function readDraft(userId: string, conversationId: string, storage?: Storage): string;
export function saveDraft(userId: string, conversationId: string, value: string, storage?: Storage): boolean;
export function clearDraft(userId: string, conversationId: string, storage?: Storage): boolean;
