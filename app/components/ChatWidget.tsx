"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { teileChatText } from "@/lib/chat-links";

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface Props {
  locale?: "de" | "ro" | "en";
}

const WELCOME: Record<string, string> = {
  de: "Willkommen. Ich bin dein ON ME Concierge — wie kann ich helfen?",
  ro: "Bun venit. Sunt ON ME Concierge — cum te pot ajuta?",
  en: "Welcome. I'm your ON ME Concierge — how can I help?",
};

const PLACEHOLDERS: Record<string, string> = {
  de: "Frage zu Größe, Versand...",
  ro: "Întrebare despre mărimi, livrare...",
  en: "Question about size, shipping...",
};

export default function ChatWidget({ locale = "de" }: Props) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", content: WELCOME[locale] || WELCOME.de },
  ]);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open]);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;

    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          locale,
          history: messages.slice(-6),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (typeof data.reply !== "string" || !data.reply) throw new Error();
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.reply },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            locale === "ro"
              ? "Eroare. Încearcă din nou."
              : locale === "en"
                ? "Error. Please try again."
                : "Fehler. Bitte erneut versuchen.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* TOGGLE BUTTON */}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Chat öffnen"
        className="chat-toggle-button"
        style={{
          position: "fixed",
          bottom: "var(--chat-rand)",
          right: "1.5rem",
          zIndex: 1000,
          width: "var(--chat-groesse)",
          height: "var(--chat-groesse)",
          borderRadius: "50%",
          background: "#120f0c",
          color: "#f3d27a",
          border: "1.5px solid rgba(212, 175, 55, 0.85)",
          cursor: "pointer",
          fontSize: "1.35rem",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
          transition: "background 0.2s, color 0.2s",
        }}
      >
        {open ? "×" : "💬"}
      </button>

      {/* CHAT FENSTER */}
      {open && (
        <div
          className="chat-window"
          style={{
            position: "fixed",
            bottom: "calc(var(--chat-frei))",
            right: "1.5rem",
            zIndex: 999,
            width: "min(340px, calc(100vw - 3rem))",
            maxHeight: "min(500px, calc(100svh - var(--chat-frei) - 1rem))",
            background: "#111",
            border: "1px solid #222",
            borderRadius: "16px",
            display: "flex",
            flexDirection: "column",
            boxShadow:
              "0 12px 48px rgba(0,0,0,0.6), 0 0 0 1px rgba(226,0,26,0.15)",
            overflow: "hidden",
          }}
        >
          {/* HEADER */}
          <div
            style={{
              padding: "1rem 1.25rem",
              borderBottom: "1px solid #1a1a1a",
              display: "flex",
              alignItems: "center",
              gap: "0.75rem",
            }}
          >
            <div
              style={{
                width: "36px",
                height: "36px",
                background: "linear-gradient(180deg, #f2cf6b, #d4af37)",
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1rem",
              }}
            >
              🦆
            </div>
            <div>
              <p
                style={{ fontWeight: 700, fontSize: "0.875rem", color: "#fff" }}
              >
                ON ME Concierge
              </p>
              <p style={{ fontSize: "0.7rem", color: "#4ade80" }}>● Online</p>
            </div>
          </div>

          {/* NACHRICHTEN */}
          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "1rem",
              display: "flex",
              flexDirection: "column",
              gap: "0.75rem",
            }}
          >
            {messages.map((m, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  justifyContent: m.role === "user" ? "flex-end" : "flex-start",
                }}
              >
                <div
                  style={{
                    maxWidth: "80%",
                    padding: "0.625rem 0.875rem",
                    borderRadius:
                      m.role === "user"
                        ? "12px 12px 2px 12px"
                        : "12px 12px 12px 2px",
                    background: m.role === "user" ? "#D4AF37" : "#1a1a1a",
                    color: m.role === "user" ? "#fff" : "#fff",
                    fontSize: "0.8rem",
                    lineHeight: 1.5,
                    whiteSpace: "pre-wrap",
                    overflowWrap: "anywhere",
                  }}
                >
                  {m.role === "assistant"
                    ? teileChatText(m.content).map((t, j) =>
                        t.art === "link" ? (
                          <Link
                            key={j}
                            href={t.href}
                            style={{
                              color: "#f3d27a",
                              textDecoration: "underline",
                            }}
                          >
                            {t.text}
                          </Link>
                        ) : (
                          <span key={j}>{t.text}</span>
                        ),
                      )
                    : m.content}
                </div>
              </div>
            ))}
            {loading && (
              <div style={{ display: "flex", justifyContent: "flex-start" }}>
                <div
                  style={{
                    background: "#1a1a1a",
                    padding: "0.625rem 0.875rem",
                    borderRadius: "12px 12px 12px 2px",
                    color: "#555",
                    fontSize: "0.8rem",
                  }}
                >
                  ···
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* INPUT */}
          <div
            style={{
              padding: "0.75rem",
              borderTop: "1px solid #1a1a1a",
              display: "flex",
              gap: "0.5rem",
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder={PLACEHOLDERS[locale]}
              style={{
                flex: 1,
                background: "#0a0a0a",
                border: "1px solid #222",
                borderRadius: "8px",
                padding: "0.5rem 0.75rem",
                color: "#fff",
                fontSize: "0.8rem",
                outline: "none",
              }}
            />
            <button
              onClick={send}
              disabled={loading || !input.trim()}
              style={{
                background: "#D4AF37",
                color: "#0a0a0a",
                border: "none",
                borderRadius: "8px",
                padding: "0.5rem 0.95rem",
                fontWeight: 700,
                fontSize: "0.8rem",
                cursor: "pointer",
                opacity: loading || !input.trim() ? 0.4 : 1,
              }}
            >
              →
            </button>
          </div>
        </div>
      )}
    </>
  );
}
