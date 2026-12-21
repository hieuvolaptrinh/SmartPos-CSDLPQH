import { apiGet, apiPost } from "./api.service";

export type ChatTurn = { role: "user" | "assistant"; content: string };
export type AssistantStatus = { chunks: number; syncedAt: string | null; syncing: boolean };
export type SyncResult = { created: number; updated: number; unchanged: number; deleted: number; total: number; syncedAt: string };
export type ChatAnswer = { answer: string; sources: { title: string; type: string }[]; syncedAt: string };

export const assistantService = {
  status: () => apiGet<AssistantStatus>("/assistant/status"),
  // The first sync embeds every chunk and may wait out the AI provider's per-minute limit.
  sync: () => apiPost<SyncResult>("/assistant/sync", {}, { timeout: 240000 }),
  chat: (message: string, history: ChatTurn[]) =>
    apiPost<ChatAnswer>("/assistant/chat", { message, history }, { timeout: 60000 }),
};
