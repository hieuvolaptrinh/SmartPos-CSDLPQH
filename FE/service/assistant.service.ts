import { apiGet, apiPost } from "./api.service";

export type ChatTurn = { role: "user" | "assistant"; content: string };
export type SyncRun = {
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
  result?: SyncResult;
};
export type AssistantStatus = { chunks: number; syncedAt: string | null; syncing: boolean; lastRun: SyncRun | null };
export type SyncResult = { created: number; updated: number; unchanged: number; deleted: number; total: number; syncedAt: string };
export type ChatAnswer = { answer: string; sources: { title: string; type: string }[]; syncedAt: string };

export const assistantService = {
  status: () => apiGet<AssistantStatus>("/assistant/status"),
  // Starts the sync and returns at once; progress is read with status().
  sync: () => apiPost<AssistantStatus>("/assistant/sync", {}),
  chat: (message: string, history: ChatTurn[]) =>
    apiPost<ChatAnswer>("/assistant/chat", { message, history }, { timeout: 60000 }),
};
