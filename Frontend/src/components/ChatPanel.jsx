import { useEffect, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { colorFor } from "../canvasUtils";
import "./chat.css";

const timeOf = (t) =>
  new Date(t || Date.now()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export default function ChatPanel({ socket, canChat = false, memberCount = 1 }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState("");
  const [unread, setUnread] = useState(0);
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    const onHistory = (list) => {
      if (Array.isArray(list)) setMsgs(list);
    };
    const onMsg = (m) => {
      setMsgs((p) => [...p, m]);
      if (!openRef.current) setUnread((u) => u + 1);
    };
    socket.on("chat:history", onHistory);
    socket.on("chat:message", onMsg);
    return () => {
      socket.off("chat:history", onHistory);
      socket.off("chat:message", onMsg);
    };
  }, [socket]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const send = () => {
    if (!canChat) return;
    const t = text.trim();
    if (!t) return;
    socket.emit("chat:send", { text: t });
    setText("");
  };

  const toggle = () => { setOpen((v) => !v); setUnread(0); };

  return (
    <>
      <button className="chat-fab" onClick={toggle} aria-label="Live chat">
        {open ? <X size={26} /> : <MessageCircle size={26} />}
        {unread > 0 && !open && <span className="chat-badge">{unread}</span>}
      </button>

      {open && (
        <div className="chat-panel" role="dialog" aria-label="Live chat">
          <div className="chat-head">
            <span className={`chat-dot ${canChat ? "" : "waiting"}`} />
            <span className="chat-title">Live chat</span>
            <span className="chat-count">{memberCount} online</span>
            <button className="chat-close" onClick={toggle} aria-label="Close chat"><X size={20} /></button>
          </div>

          <div className="chat-body">
            {!canChat && (
              <div className="chat-empty">
                <MessageCircle size={40} />
                <p>Live chat activates when 2 or more members are on this board.<br />Share the board to start chatting.</p>
              </div>
            )}
            {canChat && msgs.length === 0 && (
              <div className="chat-empty">
                <MessageCircle size={40} />
                <p>No messages yet.<br />Say hi to your team!</p>
              </div>
            )}
            {canChat && msgs.map((m, i) => {
              const mine = m.sid === socket.id;
              return (
                <div key={i} className={`chat-row ${mine ? "me" : ""}`}>
                  {!mine && (
                    <span className="chat-avatar" style={{ background: colorFor(m.user || "?") }}>
                      {(m.user || "?")[0].toUpperCase()}
                    </span>
                  )}
                  <div className="chat-bubble">
                    {!mine && <b className="chat-name">{m.user}</b>}
                    <span className="chat-text">{m.text}</span>
                    <time className="chat-time">{timeOf(m.time)}</time>
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>

          <div className="chat-input">
            <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)}
              disabled={!canChat}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder={canChat ? "Type a message…" : "Waiting for 2+ members…"}
              maxLength={500} />
            <button onClick={send} disabled={!canChat || !text.trim()} aria-label="Send"><Send size={20} /></button>
          </div>
        </div>
      )}
    </>
  );
}