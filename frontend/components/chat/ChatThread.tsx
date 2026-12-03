"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { Send, Loader2, Check, CheckCheck, AlertCircle, RefreshCw } from "lucide-react";
import { cn } from "@/components/ui/utils";
import { fetchMessages, sendMessage, sendOffer, respondToOffer } from "@/lib/chat";
import type { ConversationData, MessageData } from "@/lib/chat";
import { onSocketEvent, emitTypingStart, emitTypingStop, emitMarkRead } from "@/lib/socket";
import { OfferCard } from "./OfferCard";
import { Button } from "@/components/ui/button";

function timeAgo(dateString: string): string {
  const now = new Date();
  const date = new Date(dateString);
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function TypingIndicator() {
  return (
    <div className="flex justify-start">
      <div className="bg-muted/40 border border-border rounded-2xl rounded-bl-md px-4 py-3">
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: "0ms" }} />
          <span className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: "150ms" }} />
          <span className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: "300ms" }} />
        </div>
      </div>
    </div>
  );
}

interface ChatThreadProps {
  expressionId: string;
  userId: string;
  otherUserName: string;
  conversation?: ConversationData;
  isFarmer?: boolean;
}

export function ChatThread({
  expressionId,
  userId,
  otherUserName,
  conversation: _conversation,
  isFarmer = false,
}: ChatThreadProps) {
  const [messages, setMessages] = useState<MessageData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [sendPulse, setSendPulse] = useState(false);
  const [otherUserTyping, setOtherUserTyping] = useState(false);
  const [offerBusy, setOfferBusy] = useState(false);
  const [offerError, setOfferError] = useState<string | null>(null);
  const [showOfferForm, setShowOfferForm] = useState(false);
  const [offerPrice, setOfferPrice] = useState("");
  const [offerQty, setOfferQty] = useState("");
  const [offerPlace, setOfferPlace] = useState("");
  const [counterForOfferId, setCounterForOfferId] = useState<string | null>(null);
  const [counterPrice, setCounterPrice] = useState("");
  const [lastExpressionId, setLastExpressionId] = useState(expressionId);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isTypingRef = useRef(false);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    const oldest = messages.length > 0 ? messages[0].created_at : undefined;
    try {
      const { messages: fetched, has_more } = await fetchMessages(expressionId, oldest);
      setMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const newOnes = fetched.filter((m) => !existingIds.has(m.id));
        return [...newOnes, ...prev];
      });
      setHasMore(has_more);
      setError(null);
    } catch (err: any) {
      // A failed fetch must NOT be shown as an empty thread. "No messages
      // yet" reads as "nobody has written anything", which is how a trader
      // with three unread messages was told the conversation was empty.
      setError(err?.message || "Couldn't load the messages");
    } finally {
      setLoading(false);
    }
  }, [expressionId, messages]);

  if (expressionId !== lastExpressionId) {
    setLastExpressionId(expressionId);
    setMessages([]);
    setLoading(true);
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { messages: fetched, has_more } = await fetchMessages(expressionId);
        if (!active) return;
        setMessages(fetched);
        setHasMore(has_more);
        setError(null);
        setTimeout(() => {
          bottomRef.current?.scrollIntoView({ behavior: "instant" });
        }, 100);
      } catch (err: any) {
        if (!active) return;
        setError(err?.message || "Couldn't load the messages");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [expressionId]);

  useEffect(() => {
    const unsubChat = onSocketEvent("chat_message", (data: any) => {
      if (data.expression_id === expressionId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === data.id)) return prev;
          const optimisticIdx = prev.findIndex(
            (m) => m.id.startsWith("temp-") && m.sender_id === userId && m.content === data.content
          );
          if (optimisticIdx !== -1) {
            const updated = [...prev];
            updated[optimisticIdx] = { ...data, status: "read" };
            return updated;
          }
          return [...prev, data];
        });
        setTimeout(() => {
          bottomRef.current?.scrollIntoView({ behavior: "smooth" });
        }, 100);
      }
    });

    const unsubTyping = onSocketEvent("user_typing", (data: any) => {
      if (data.expression_id === expressionId && data.user_id !== userId) {
        setOtherUserTyping(true);
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = setTimeout(() => setOtherUserTyping(false), 5000);
      }
    });

    const unsubTypingStop = onSocketEvent("user_typing_stop", (data: any) => {
      if (data.expression_id === expressionId && data.user_id !== userId) {
        setOtherUserTyping(false);
      }
    });

    const unsubRead = onSocketEvent("messages_read", (data: any) => {
      if (data.expression_id === expressionId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.sender_id === userId && data.reader_id !== userId
              ? { ...m, is_read: true, status: "read" }
              : m
          )
        );
      }
    });

    return () => {
      unsubChat();
      unsubTyping();
      unsubTypingStop();
      unsubRead();
    };
  }, [expressionId, userId]);

  useEffect(() => {
    if (!loading && messages.length > 0) {
      emitMarkRead(expressionId);
    }
  }, [expressionId, loading, messages.length]);

  const handleTypingStart = useCallback(() => {
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      emitTypingStart(expressionId);
    }
  }, [expressionId]);

  const handleTypingStop = useCallback(() => {
    if (isTypingRef.current) {
      isTypingRef.current = false;
      emitTypingStop(expressionId);
    }
  }, [expressionId]);

  const handleSendOffer = async () => {
    const price = Number(offerPrice);
    const qty = Number(offerQty);
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(qty) || qty <= 0) {
      setOfferError("Enter a valid price and quantity");
      return;
    }
    if (offerPlace.trim().length < 2) {
      setOfferError("Enter the pickup place");
      return;
    }
    setOfferBusy(true);
    setOfferError(null);
    try {
      const msg = await sendOffer(expressionId, {
        price_per_kg: price,
        quantity_kg: qty,
        pickup_place: offerPlace.trim(),
      });
      setMessages((prev) => [...prev, msg]);
      setShowOfferForm(false);
      setOfferPrice("");
      setOfferQty("");
      setOfferPlace("");
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (err: any) {
      setOfferError(err?.message || "Could not send the offer");
    } finally {
      setOfferBusy(false);
    }
  };

  const handleOfferResponse = async (
    offerId: string,
    decision: "accept" | "counter",
    counterValue?: number,
  ) => {
    if (offerBusy) return;
    setOfferBusy(true);
    setOfferError(null);
    try {
      const res = await respondToOffer(expressionId, offerId, decision, counterValue);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === offerId
            ? {
                ...m,
                offer_status:
                  decision === "accept" ? "accepted" : "countered",
              }
            : m,
        ),
      );
      setCounterForOfferId(null);
      if (decision === "counter" && res.message) {
        setMessages((prev) => [
          ...prev,
          {
            id: `system-${Date.now()}`,
            sender_id: userId,
            sender_name: "",
            sender_role: "",
            receiver_id: "",
            expression_id: expressionId,
            content: res.message,
            is_read: false,
            created_at: new Date().toISOString(),
            status: "sent",
          },
        ]);
      }
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch (err: any) {
      setOfferError(err?.message || "Could not respond to the offer");
    } finally {
      setOfferBusy(false);
    }
  };

  const handleSend = async () => {
    const content = inputValue.trim();
    if (!content || sending) return;
    setSending(true);
    setInputValue("");
    setSendPulse(true);
    setTimeout(() => setSendPulse(false), 300);
    handleTypingStop();

    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    const tempId = `temp-${Date.now()}`;
    const optimisticMsg: MessageData = {
      id: tempId,
      sender_id: userId,
      sender_name: "",
      sender_role: "",
      receiver_id: "",
      expression_id: expressionId,
      content,
      is_read: false,
      created_at: new Date().toISOString(),
      status: "sending",
    };
    setMessages((prev) => [...prev, optimisticMsg]);
    setTimeout(() => {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 50);

    try {
      const msg = await sendMessage(expressionId, content);
      setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...msg, status: "sent" } : m)));
      setTimeout(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    } catch {
      setInputValue(content);
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleTextareaInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputValue(e.target.value);
    const el = e.target;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 120) + "px";

    if (e.target.value.length > 0) {
      handleTypingStart();
    }
  };

  const handleBlur = () => {
    handleTypingStop();
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || !hasMore || loading) return;
    if (el.scrollTop < 100) {
      loadMessages();
    }
  };

  if (loading && messages.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 size={24} className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  // The conversation failed to load. Say so — and offer a way out — rather
  // than showing "No messages yet", which claims the other side never wrote.
  if (error && messages.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-12">
        <div className="w-14 h-14 rounded-full bg-destructive/10 border border-destructive/30 flex items-center justify-center mb-4">
          <AlertCircle size={22} className="text-destructive" />
        </div>
        <h3 className="text-sm font-semibold text-foreground mb-1">Couldn&apos;t load this conversation</h3>
        <p className="text-xs text-muted-foreground max-w-sm mb-6">{error}</p>
        <button
          onClick={() => {
            setError(null);
            setLoading(true);
            fetchMessages(expressionId)
              .then(({ messages: fetched, has_more }) => {
                setMessages(fetched);
                setHasMore(has_more);
              })
              .catch((err: any) => setError(err?.message || "Couldn't load the messages"))
              .finally(() => setLoading(false));
          }}
          className="px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-semibold inline-flex items-center gap-2"
        >
          <RefreshCw size={14} /> Try again
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {offerError && (
        <p className="px-4 py-2 text-xs text-destructive" role="alert">
          {offerError}
        </p>
      )}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-hide"
      >
        {hasMore && (
          <button
            onClick={loadMessages}
            className="w-full py-2 text-xs text-muted-foreground hover:text-foreground transition-colors text-center"
          >
            Load older messages
          </button>
        )}

        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="w-14 h-14 rounded-full bg-muted/30 border border-border flex items-center justify-center mb-4">
              <Send size={20} className="text-muted-foreground" />
            </div>
            <h3 className="text-sm font-semibold text-foreground mb-1">No messages yet</h3>
            <p className="text-xs text-muted-foreground max-w-xs">
              Send a message to {otherUserName} to start the conversation
            </p>
          </div>
        )}

        {messages.map((msg) => {
          const isMine = msg.sender_id === userId;
          const status = (msg as any).status;
          const row = cn("flex min-w-0", isMine ? "justify-end" : "justify-start");
          if (msg.message_type === "offer") {
            return (
              <div key={msg.id} className={row}>
                <div className="w-[280px] max-w-full">
                  <OfferCard
                    message={msg}
                    canRespond={isFarmer}
                    busy={offerBusy}
                    onAccept={() => handleOfferResponse(msg.id, "accept")}
                    onCounter={() => {
                      setCounterForOfferId(msg.id);
                      setCounterPrice(msg.offer?.price_per_kg ?? "");
                      setOfferError(null);
                    }}
                  />
                  {counterForOfferId === msg.id && msg.offer_status === "pending" && (
                    <div className="mt-2 space-y-2 rounded-xl border border-border bg-card p-3">
                      <label
                        htmlFor={`counter-${msg.id}`}
                        className="block text-[11px] font-medium text-muted-foreground"
                      >
                        Your counter price (₹/kg)
                      </label>
                      <input
                        id={`counter-${msg.id}`}
                        type="number"
                        min="0"
                        step="0.01"
                        value={counterPrice}
                        onChange={(e) => setCounterPrice(e.target.value)}
                        placeholder="Enter counter price"
                        className="h-10 w-full rounded-lg border border-border bg-muted/30 px-3 text-sm text-foreground"
                      />
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={offerBusy || Number(counterPrice) <= 0}
                          onClick={() =>
                            handleOfferResponse(msg.id, "counter", Number(counterPrice))
                          }
                        >
                          {offerBusy ? "Sending…" : "Send counter"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setCounterForOfferId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}
                  <p className="mt-1 text-right text-[10px] text-muted-foreground">
                    {timeAgo(msg.created_at)}
                  </p>
                </div>
              </div>
            );
          }
          return (
            <div key={msg.id} className={row}>
              <div
                className={cn(
                  "max-w-[75%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed break-words transition-opacity",
                  isMine
                    ? "bg-primary text-primary-foreground rounded-br-md"
                    : "bg-muted/40 border border-border text-foreground rounded-bl-md",
                  status === "sending" && "opacity-60"
                )}
              >
                <p className="break-words">{msg.content}</p>
                <div className={cn("flex items-center gap-1 mt-1", isMine ? "justify-end" : "justify-start")}>
                  <p className={cn("text-[10px] opacity-70 break-all", isMine ? "text-primary-foreground/70" : "text-muted-foreground")}>
                    {timeAgo(msg.created_at)}
                  </p>
                  {isMine && (
                    <span className={isMine ? "text-primary-foreground/70" : ""}>
                      {status === "sending" ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : msg.is_read ? (
                        <CheckCheck size={12} />
                      ) : (
                        <Check size={12} />
                      )}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {otherUserTyping && (
          <div className="text-[11px] text-muted-foreground px-1">
            {otherUserName} is typing...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {!isFarmer && (
        <div className="border-t border-border bg-background px-4 py-3">
          {showOfferForm ? (
            <div className="mx-auto grid w-full max-w-3xl gap-2 sm:grid-cols-3">
              <input
                type="number"
                min="0"
                step="0.01"
                value={offerPrice}
                onChange={(e) => setOfferPrice(e.target.value)}
                placeholder="Price ₹/kg"
                aria-label="Offer price per kg"
                className="h-10 rounded-xl border border-border bg-muted/30 px-3 text-sm text-foreground"
              />
              <input
                type="number"
                min="0"
                step="0.01"
                value={offerQty}
                onChange={(e) => setOfferQty(e.target.value)}
                placeholder="Quantity kg"
                aria-label="Offer quantity in kg"
                className="h-10 rounded-xl border border-border bg-muted/30 px-3 text-sm text-foreground"
              />
              <input
                type="text"
                value={offerPlace}
                onChange={(e) => setOfferPlace(e.target.value)}
                placeholder="Pickup place"
                aria-label="Pickup place"
                maxLength={200}
                className="h-10 rounded-xl border border-border bg-muted/30 px-3 text-sm text-foreground"
              />
              <div className="flex gap-2 sm:col-span-3">
                <Button type="button" size="sm" onClick={handleSendOffer} disabled={offerBusy}>
                  {offerBusy ? "Sending…" : "Send offer"}
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setShowOfferForm(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <Button type="button" size="sm" variant="outline" onClick={() => setShowOfferForm(true)}>
              Send offer
            </Button>
          )}
        </div>
      )}
      <div className="border-t border-border bg-background p-3">
        <div className="mx-auto w-full max-w-3xl lg:max-w-5xl">
          <div className="flex items-end rounded-xl bg-muted/30 border border-border">
            <textarea
              ref={textareaRef}
              value={inputValue}
              onChange={handleTextareaInput}
              onKeyDown={handleKeyDown}
              onBlur={handleBlur}
              placeholder="Type a message..."
              rows={1}
              className="min-w-0 flex-1 px-4 py-3 bg-transparent border-none rounded-l-xl text-sm focus:ring-2 focus:ring-accent/30 text-foreground placeholder:text-muted-foreground resize-none overflow-hidden"
              style={{ minHeight: "48px", maxHeight: "120px" }}
              disabled={sending}
            />
            <button
              onClick={handleSend}
              disabled={!inputValue.trim() || sending}
              className={cn(
                "w-12 h-12 rounded-r-xl bg-primary text-primary-foreground flex items-center justify-center disabled:opacity-40 hover:bg-brand-700 transition-all active:scale-95 shrink-0",
                sendPulse
              )}
            >
              {sending ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Send size={16} />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
