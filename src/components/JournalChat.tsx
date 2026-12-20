import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import SierraChatbot, { type InlineChatProps } from "./ui/sierrachatbot";
import ConversationLog from "./ConversationLog";
import JournalInput from "./JournalInput";
import ReplyLoader from "./ReplyLoader";
import { usePrefill } from "./usePrefill";
import type { SamplePrompt } from "@/data/samplePrompts";
import "./JournalChat.css";

const prompt = "Ask AI anything about Andrew.";

// A page chat (PageChat.astro) sets its own prompt, prefill and back label. Home sets none.
// Both pass the page's sample prompts, which cycle only while the chat is closed.
export interface PageChatProps { prompt?: string; prefill?: string; backLabel?: string; samples?: SamplePrompt[] }
const PageOptions = createContext<PageChatProps>({});

export default function JournalChat({ children, ...page }: { children?: ReactNode } & PageChatProps) {
  return (
    <PageOptions.Provider value={page}>
      <SierraChatbot inlineView={JournalConversation}>{children}</SierraChatbot>
    </PageOptions.Provider>
  );
}

function JournalConversation({
  children, messages, isTyping, inputValue, setInputValue, inputPlaceholder, handleSubmit,
  setTurnstileContainer, bookingStage, bookingControls, cancelBookingFlow, renderMessageText,
}: InlineChatProps) {
  const [open, setOpen] = useState(false);
  const page = useContext(PageOptions);
  const input = useRef<HTMLInputElement>(null);
  const follow = useRef(true);
  usePrefill(page.prefill, inputValue, setInputValue, input);
  const booking = bookingStage !== "idle" && bookingStage !== "confirmed";
  const busy = isTyping || bookingStage === "loading_slots" || bookingStage === "submitting";
  const resume = !open && (booking || busy);
  const placeholder = open && booking ? inputPlaceholder : open ? "Ask a follow-up question." : page.prompt ?? prompt;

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
              <button type="button" onClick={showBio}>{page.backLabel ?? "Back to bio"}</button>
            </div>
            <ConversationLog className="journal-log" busy={busy} follow={follow}>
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
                const hasText = !!message.content.trim();
                const prose = hasText && !message.isError && !message.sensitive && !message.bookingRelated;
                return (
                  <p key={message.id} data-speaker={message.isUser ? "user" : "assistant"} data-prose={prose || undefined}>
                    {prose && <>
                      <span className="speaker-name">{message.isUser ? "You: " : "Sierra: "}</span>
                      <span className="speaker-mark" aria-hidden="true" />
                    </>}
                    {message.isStreaming && !hasText ? <ReplyLoader /> :
                      message.isUser ? message.content : renderMessageText(message.content)}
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
            </ConversationLog>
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
          <JournalInput
            inputRef={input}
            placeholder={placeholder}
            value={inputValue}
            onChange={setInputValue}
            onEscape={open ? showBio : undefined}
            booking={open && booking}
            readOnly={busy || bookingStage === "unknown"}
            samples={open ? undefined : page.samples}
          />
        </form>
      )}
    </div>
  );
}
