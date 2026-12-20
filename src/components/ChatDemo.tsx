import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import ConversationLog from "./ConversationLog";
import JournalInput from "./JournalInput";
import ReplyLoader from "./ReplyLoader";
import { usePrefill } from "./usePrefill";
import type { PageChatProps } from "./JournalChat";
import { takeSamplePrompt } from "@/lib/sample-prompts";
import "./JournalChat.css";
import "./ChatDemo.css";

const sentences = [
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
  "Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
  "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.",
  "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.",
  "Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.",
  "Curabitur vitae nunc sed velit dignissim sodales ut eu sem.",
  "Amet justo donec enim diam vulputate ut pharetra sit.",
  "Aenean euismod elementum nisi quis eleifend quam adipiscing vitae proin.",
];

function sampleReply() {
  const count = 1 + Math.floor(Math.random() * 6);
  const start = Math.floor(Math.random() * sentences.length);
  return Array.from({ length: count }, (_, i) =>
    (i === 0 ? sentences[0] : sentences[1 + (start + i) % (sentences.length - 1)])
  ).join(" ").split(" ");
}

type Turn = { question: string; words: string[]; delay: number };

export default function ChatDemo({ children, prompt, prefill, backLabel, samples }: { children?: ReactNode } & PageChatProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [visible, setVisible] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  usePrefill(prefill, draft, setDraft, input);
  const back = useRef<HTMLButtonElement>(null);
  const follow = useRef(true);
  const latest = turns[turns.length - 1];
  const busy = !!latest && visible < latest.words.length;
  const placeholder = open ? "Ask a follow-up question." : prompt ?? "Ask AI anything about Andrew.";

  // Simulate a stream entirely in memory. The latest turn stays stable between ticks.
  useEffect(() => {
    if (!latest) return;
    let timer: number;
    let count = 0;
    const tick = () => {
      count += 1 + Math.floor(Math.random() * 3);
      setVisible(count);
      if (count < latest.words.length) timer = window.setTimeout(tick, 70 + Math.random() * 55);
    };
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    timer = window.setTimeout(reduced ? () => setVisible(latest.words.length) : tick, latest.delay);
    return () => window.clearTimeout(timer);
  }, [latest]);

  useEffect(() => {
    if (!open) return;
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.isComposing && !document.querySelector("#proofs:popover-open")) {
        showBio();
      }
    }
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [open]);

  function showBio() {
    setOpen(false);
    if (window.matchMedia("(pointer: coarse)").matches) {
      input.current?.blur();
    } else {
      input.current?.focus({ preventScroll: true });
    }
  }

  function showChat() {
    follow.current = true;
    setOpen(true);
    if (window.matchMedia("(pointer: coarse)").matches) {
      // Dismiss the software keyboard so the whole answer can be read.
      input.current?.blur();
      requestAnimationFrame(() => back.current?.focus({ preventScroll: true }));
    } else {
      input.current?.focus({ preventScroll: true });
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const question = input.current?.value.trim();
    if (!question) return;
    takeSamplePrompt(question);
    // A new turn finishes the previous simulated response immediately.
    const delay = 2600 + Math.round(Math.random() * 1300);
    setTurns([...turns, { question, words: sampleReply(), delay }]);
    setDraft("");
    setVisible(0);
    showChat();
  }

  return (
    <div className="journal-chat demo" data-active={open}>
      <div className="demo-bio" aria-hidden={open}>
        {children}
        {latest && !open && (
          <button className="demo-resume" type="button" onClick={showChat}>
            Resume chat
            <svg aria-hidden="true" viewBox="0 0 16 16" width="1em" height="1em">
              <path d="M2.5 13.5Q7.4 8.1 13 3M5 3.5Q9 3 13 3Q13 7 12.5 11" />
            </svg>
          </button>
        )}
      </div>
      <section className="demo-thread" aria-label="Chat demo" aria-hidden={!open}>
        <div className="demo-heading">
          <button type="button" ref={back} tabIndex={open ? 0 : -1} onClick={showBio}>
            <span aria-hidden="true">←</span> {backLabel ?? "Back to bio"}
          </button>
          <span>Sierra · Demo</span>
        </div>
        <ConversationLog className="demo-log" active={open} busy={busy} follow={follow}>
          {turns.map((turn, i) => {
            const streaming = turn === latest && busy;
            return (
              <div className="demo-turn" key={i}>
                <p data-speaker="user" data-prose="true">
                  <span className="speaker-name">You: </span>
                  <span className="speaker-mark" aria-hidden="true" />
                  {turn.question}
                </p>
                <div className="demo-answer">
                  {streaming && !visible ? (
                    <ReplyLoader delay={turn.delay} />
                  ) : (
                    <p data-speaker="assistant" data-prose="true">
                      <span className="speaker-name">Sierra: </span>
                      <span className="speaker-mark" aria-hidden="true" />
                      {turn.words.slice(0, streaming ? visible : undefined).join(" ")}
                      {streaming && <span className="demo-caret" aria-hidden="true" />}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </ConversationLog>
      </section>
      <form className="demo-compose" onSubmit={submit}>
        <JournalInput inputRef={input} value={draft} placeholder={placeholder} onChange={setDraft} samples={open ? undefined : samples} />
        <button type="submit" aria-label="Send demo question" disabled={!draft.trim()}>
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M4 12.5Q11 12 20 12M13 5.5 20 12l-7 6.5" />
          </svg>
        </button>
      </form>
    </div>
  );
}
