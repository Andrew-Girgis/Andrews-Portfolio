import { useEffect, useRef, useState, type ReactNode } from "react";
import SierraChatbot, { type InlineChatProps } from "./ui/sierrachatbot";
import "./JournalChat.css";
import ChatDemo from "./ChatDemo";
import { chatDemo } from "../config/chatDemo";

const prompt = "Ask AI anything about Andrew.";

export default function JournalChat({ children }: { children: ReactNode }) {
  if (chatDemo) return <ChatDemo>{children}</ChatDemo>;
  return <SierraChatbot inlineView={JournalConversation}>{children}</SierraChatbot>;
}

function JournalConversation({
  children, messages, isTyping, inputValue, setInputValue, inputPlaceholder, handleSubmit,
  setTurnstileContainer, bookingStage, bookingControls, cancelBookingFlow, renderMessageText,
}: InlineChatProps) {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const booking = bookingStage !== "idle" && bookingStage !== "confirmed";
  const busy = isTyping || bookingStage === "loading_slots" || bookingStage === "submitting";
  const resume = !open && (booking || busy);
  const placeholder = open && booking ? inputPlaceholder : open ? "Ask a follow-up question." : prompt;

  // Keep the notebook still as tokens arrive. Let readers scroll up through earlier answers.
  useEffect(() => {
    const el = log.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [messages, open, bookingStage, busy]);

  useEffect(() => {
    if (open) input.current?.scrollIntoView({ block: "nearest" });
  }, [open]);

  function showBio() {
    setOpen(false);
    if (!booking && !busy) input.current?.focus({ preventScroll: true });
  }

  return (
    <div className="journal-chat" data-open={open}>
      <div className="journal-sheet">
        <div className="journal-bio" aria-hidden={open}>{children}</div>
        {open && (
          <section className="journal-thread" aria-label="Chat with Sierra, Andrew’s AI assistant">
            <div className="journal-heading">
              <span>Sierra · AI assistant</span>
              <button type="button" onClick={showBio}>Back to bio</button>
            </div>
            <div
              className="journal-log"
              ref={log}
              role="log"
              tabIndex={0}
              aria-label="Conversation"
              aria-busy={busy}
              onScroll={({ currentTarget: el }) => {
                follow.current = el.scrollHeight - el.clientHeight - el.scrollTop < 36;
              }}
            >
              {messages.map(message => {
                const confirmation = message.bookingConfirmation;
                if (confirmation) {
                  return (
                    <p key={message.id}>
                      {confirmation.meetingMethod} · {confirmation.duration} minutes ·{" "}
                      {confirmation.status === "accepted" ? "Invitation sent" : "Confirmation pending"}
                    </p>
                  );
                }
                return (
                  <p key={message.id} className={message.isUser ? "journal-question" : undefined}>
                    {message.isUser ? message.content : renderMessageText(message.content)}
                    {message.isStreaming && !message.content && "Thinking…"}
                  </p>
                );
              })}
              {(bookingControls || booking) && (
                <div className="journal-booking">
                  {bookingControls}
                  {booking && !["unknown", "review", "submitting"].includes(bookingStage) && (
                    <div>
                      <button type="button" disabled={busy} onClick={() => void cancelBookingFlow()}>
                        Cancel booking
                      </button>
                      <a href="https://cal.com/andrew-girgis/1on1" target="_blank" rel="noopener noreferrer">
                        Open calendar instead
                      </a>
                    </div>
                  )}
                </div>
              )}
              {busy && !messages.at(-1)?.isStreaming && <p>Checking…</p>}
            </div>
          </section>
        )}
      </div>

      <div ref={setTurnstileContainer} className="journal-verification" />
      {resume ? (
        <button type="button" className="journal-input" onClick={() => setOpen(true)}>
          {booking ? "Resume booking" : "Return to conversation"}
        </button>
      ) : (
        <form
          onSubmit={event => {
            event.preventDefault();
            if (!inputValue.trim() || busy || bookingStage === "unknown") return;
            follow.current = true;
            setOpen(true);
            handleSubmit(event);
          }}
        >
          <input
            ref={input}
            className="journal-input"
            type="text"
            enterKeyHint="send"
            autoComplete="off"
            aria-label={placeholder}
            placeholder={placeholder}
            value={inputValue}
            maxLength={2000}
            onChange={event => setInputValue(event.target.value)}
            onKeyDown={event => {
              if (event.key === "Escape" && open && !event.nativeEvent.isComposing) showBio();
            }}
            readOnly={busy || bookingStage === "unknown"}
          />
        </form>
      )}
    </div>
  );
}
