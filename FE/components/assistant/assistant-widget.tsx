"use client";

import { useEffect, useRef, useState } from "react";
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
const time = (value: string) => new Date(value).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });

export function AssistantWidget() {
  const { user } = useAuth();
  const allowed = user?.role === "admin" || user?.role === "manager";
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<AssistantStatus>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [asking, setAsking] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !allowed) return;
    let current = true;
    assistantService.status().then((res) => {
      if (current) setStatus(res.data);
    }).catch((error) => toast.error(errorText(error)));
    return () => {
      current = false;
    };
  }, [open, allowed]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages, asking, open]);

  if (!allowed) return null;

  async function sync() {
    if (syncing) return;
    setSyncing(true);
    try {
      const { data } = await assistantService.sync();
      setStatus({ chunks: data.total, syncedAt: data.syncedAt, syncing: false });
      toast.success(`Đã đồng bộ ${data.total} mục: ${data.created} mới, ${data.updated} cập nhật, ${data.unchanged} không đổi, ${data.deleted} đã xóa`);
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setSyncing(false);
    }
  }

  async function ask(text: string) {
    const message = text.trim();
    if (!message || asking) return;
    // Failed turns are shown but never sent back as conversation history.
    const history = messages.filter((item) => !item.failed).map(({ role, content }) => ({ role, content }));
    setMessages((prev) => [...prev, { role: "user", content: message }]);
    setDraft("");
    setAsking(true);
    try {
      const { data } = await assistantService.chat(message, history.slice(-10));
      setMessages((prev) => [...prev, { role: "assistant", content: data.answer, sources: data.sources.map((source) => source.title) }]);
    } catch (error) {
      setMessages((prev) => [
        ...prev.slice(0, -1),
        { role: "user", content: message, failed: true },
        { role: "assistant", content: errorText(error), failed: true },
      ]);
    } finally {
      setAsking(false);
    }
  }

  const empty = status?.chunks === 0;

  return (
    <>
      {!open && (
        <Button
          size="icon"
          aria-label="Mở trợ lý số liệu"
          title="Trợ lý số liệu"
          className="fixed bottom-5 right-5 z-40 size-14 rounded-full shadow-lg"
          onClick={() => setOpen(true)}
        >
          <Bot className="size-6" />
        </Button>
      )}
      {open && (
        <section
          aria-label="Trợ lý số liệu"
          // Page-level shortcuts (Enter to submit, barcode scanning) must not fire while typing here.
          onKeyDown={(event) => event.stopPropagation()}
          className="fixed inset-x-2 bottom-2 z-50 flex h-[min(640px,calc(100dvh-1rem))] flex-col overflow-hidden rounded-xl border bg-background shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[420px]"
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
              aria-label="Câu hỏi"
              placeholder={empty ? "Hãy đồng bộ trước khi hỏi" : "Nhập câu hỏi, Enter để gửi"}
              className="max-h-32 min-h-10 flex-1"
              rows={1}
              maxLength={1000}
              value={draft}
              disabled={empty}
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
