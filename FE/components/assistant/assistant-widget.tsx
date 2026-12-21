"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bot, Loader2, RefreshCw, SendHorizontal, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { assistantService, type AssistantStatus, type ChatTurn } from "@/service/assistant.service";

type Message = ChatTurn & { sources?: string[]; failed?: boolean };

const suggestions = [
  "Doanh thu và lợi nhuận hôm nay?",
  "So sánh doanh thu tháng này với tháng trước",
  "Top 5 sản phẩm bán chạy tháng này",
  "Sản phẩm nào sắp hết hàng?",
];
const errorText = (error: unknown) => (error instanceof Error ? error.message : "Có lỗi xảy ra, vui lòng thử lại");
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
// The server keeps the last 6 turns; long answers are shortened before they are sent back.
const HISTORY_TURNS = 6;
const HISTORY_CHARS = 4000;
const time = (value: string) => new Date(value).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });

// Remounted for each signed-in user, so one person's conversation never shows for the next.
export function AssistantWidget() {
  const { user } = useAuth();
  if (user?.role !== "admin" && user?.role !== "manager") return null;
  return <Assistant key={user._id} />;
}

function Assistant() {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<AssistantStatus>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [asking, setAsking] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const panel = useRef<HTMLElement>(null);
  const mounted = useRef(true);
  // Keys typed while the panel is open must land in it, never in the page's shortcuts
  // (on the POS page Enter creates an invoice), so focus always returns to the input.
  // The input is disabled before the first sync, so the panel itself takes focus then.
  const focusInput = useCallback(() => requestAnimationFrame(() => {
    const target = input.current && !input.current.disabled ? input.current : panel.current;
    target?.focus();
  }), []);

  // Follows a sync that runs on the server until it ends, then reports how it went.
  const follow = useCallback(async (startedAt?: string) => {
    setSyncing(true);
    try {
      for (;;) {
        const { data } = await assistantService.status();
        if (!mounted.current) return;
        setStatus(data);
        if (!data.syncing) {
          const run = data.lastRun;
          if (startedAt && run?.startedAt === startedAt && run.finishedAt) {
            if (run.error) toast.error(run.error);
            else if (run.result) {
              const r = run.result;
              toast.success(`Đã đồng bộ ${r.total} mục: ${r.created} mới, ${r.updated} cập nhật, ${r.unchanged} không đổi, ${r.deleted} đã xóa`);
            } else toast.success(`Đã đồng bộ, trợ lý có ${data.chunks} mục số liệu`);
          }
          return;
        }
        startedAt ??= data.lastRun?.startedAt;
        await wait(2000);
      }
    } catch (error) {
      if (mounted.current) toast.error(errorText(error));
    } finally {
      if (mounted.current) setSyncing(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    focusInput();
    let current = true;
    assistantService.status().then((res) => {
      if (!current) return;
      setStatus(res.data);
      if (res.data.syncing) follow();
    }).catch((error) => toast.error(errorText(error)));
    return () => {
      current = false;
    };
  }, [open, follow, focusInput]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages, asking, open]);

  async function sync() {
    if (syncing) return;
    setSyncing(true);
    try {
      const { data } = await assistantService.sync();
      setStatus(data);
      await follow(data.lastRun?.startedAt);
    } catch (error) {
      toast.error(errorText(error));
      setSyncing(false);
    }
    focusInput();
  }

  async function ask(text: string) {
    const message = text.trim();
    if (!message || asking) return;
    if (status?.chunks === 0) {
      toast.info("Hãy bấm Đồng bộ để nạp số liệu trước khi hỏi");
      return;
    }
    // Failed turns are shown but never sent back as conversation history.
    const history = messages.filter((item) => !item.failed).slice(-HISTORY_TURNS)
      .map(({ role, content }) => ({ role, content: content.slice(0, HISTORY_CHARS) }));
    setMessages((prev) => [...prev, { role: "user", content: message }]);
    setDraft("");
    setAsking(true);
    try {
      const { data } = await assistantService.chat(message, history);
      setMessages((prev) => [...prev, { role: "assistant", content: data.answer, sources: data.sources.map((source) => source.title) }]);
    } catch (error) {
      setMessages((prev) => [
        ...prev.slice(0, -1),
        { role: "user", content: message, failed: true },
        { role: "assistant", content: errorText(error), failed: true },
      ]);
    } finally {
      setAsking(false);
      focusInput();
    }
  }

  const empty = status?.chunks === 0;

  return (
    <>
      <Button
        variant={open ? "secondary" : "outline"}
        size="sm"
        aria-label="Mở trợ lý số liệu"
        aria-expanded={open}
        title="Trợ lý số liệu"
        onClick={() => (open ? focusInput() : setOpen(true))}
      >
        <Bot />
        <span className="hidden sm:inline">Trợ lý số liệu</span>
      </Button>
      {open && (
        <section
          ref={panel}
          tabIndex={-1}
          aria-label="Trợ lý số liệu"
          // Page-level shortcuts (Enter to submit, barcode scanning) must not fire while typing here.
          onKeyDown={(event) => event.stopPropagation()}
          className="fixed inset-x-2 bottom-2 z-50 outline-none flex h-[min(640px,calc(100dvh-1rem))] flex-col overflow-hidden rounded-xl border bg-background shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[420px]"
        >
          <header className="flex items-center gap-2 border-b bg-primary px-4 py-3 text-primary-foreground">
            <Bot className="size-5 shrink-0" />
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold">Trợ lý số liệu SmartPOS</h2>
              <p className="truncate text-xs opacity-90">
                {!status ? "Đang kiểm tra dữ liệu…" : status.syncedAt ? `Số liệu đồng bộ lúc ${time(status.syncedAt)}` : "Chưa đồng bộ dữ liệu"}
              </p>
            </div>
            <Button size="sm" variant="secondary" disabled={syncing} onClick={sync} title="Cập nhật số liệu mới nhất cho trợ lý">
              {syncing ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              {syncing ? "Đang đồng bộ" : "Đồng bộ"}
            </Button>
            <Button size="icon" variant="ghost" aria-label="Đóng trợ lý" className="hover:bg-white/20 hover:text-primary-foreground" onClick={() => setOpen(false)}>
              <X />
            </Button>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm" aria-live="polite">
            {!messages.length && (
              <div className="space-y-3">
                <p className="text-muted-foreground">
                  {empty
                    ? "Trợ lý chưa có dữ liệu. Bấm Đồng bộ để nạp số liệu doanh thu, lợi nhuận, tồn kho và nhập hàng."
                    : "Hỏi nhanh về doanh thu, lợi nhuận, đơn hàng, sản phẩm, tồn kho và nhập hàng. Trợ lý trả lời theo số liệu của lần đồng bộ gần nhất."}
                </p>
                {empty ? (
                  <Button disabled={syncing} onClick={sync}>
                    {syncing ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                    Đồng bộ ngay
                  </Button>
                ) : (
                  <div className="flex flex-col items-start gap-2">
                    {suggestions.map((text) => (
                      <button
                        key={text}
                        type="button"
                        disabled={asking}
                        className="rounded-full border px-3 py-1.5 text-left hover:bg-muted disabled:opacity-50"
                        onClick={() => ask(text)}
                      >
                        {text}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {messages.map((item, index) => (
              <div key={index} className={item.role === "user" ? "flex justify-end" : "flex justify-start"}>
                <div
                  className={`max-w-[88%] rounded-2xl px-3 py-2 ${
                    item.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : item.failed
                        ? "border border-destructive/40 bg-destructive/10 text-destructive"
                        : "bg-muted"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{item.content}</p>
                  {!!item.sources?.length && (
                    <details className="mt-2 text-xs text-muted-foreground">
                      <summary className="cursor-pointer">Nguồn số liệu ({item.sources.length})</summary>
                      <ul className="mt-1 list-disc space-y-1 pl-4">
                        {item.sources.map((source, i) => <li key={i}>{source}</li>)}
                      </ul>
                    </details>
                  )}
                </div>
              </div>
            ))}
            {asking && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Đang tra số liệu…
              </div>
            )}
            <div ref={bottom} />
          </div>

          <form
            className="flex items-end gap-2 border-t p-3"
            onSubmit={(event) => {
              event.preventDefault();
              ask(draft);
            }}
          >
            <Textarea
              ref={input}
              aria-label="Câu hỏi"
              placeholder={empty ? "Hãy đồng bộ trước khi hỏi" : "Nhập câu hỏi, Enter để gửi"}
              className="max-h-32 min-h-10 flex-1"
              rows={1}
              maxLength={1000}
              value={draft}
              // Never disabled: a disabled input drops focus and keys would reach the page.
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  ask(draft);
                }
              }}
            />
            <Button type="submit" size="icon" aria-label="Gửi câu hỏi" disabled={asking || empty || !draft.trim()}>
              <SendHorizontal />
            </Button>
          </form>
        </section>
      )}
    </>
  );
}
