import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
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

type Turn = { question: string; words: string[] };

export default function ChatDemo({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [visible, setVisible] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const follow = useRef(true);
  const latest = turns[turns.length - 1];
  const busy = !!latest && visible < latest.words.length;
  const placeholder = open ? "Ask a follow-up question." : "Ask AI anything about Andrew.";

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
    timer = window.setTimeout(reduced ? () => setVisible(latest.words.length) : tick, reduced ? 150 : 650);
    return () => window.clearTimeout(timer);
  }, [latest]);

  useEffect(() => {
    if (!open) return;
    const el = log.current!;
    // Font changes, rotation and wrapping can all move the last line.
    const align = () => {
      if (follow.current) el.scrollTop = el.scrollHeight;
    };
    align();
    const observer = new ResizeObserver(align);
    observer.observe(el);
    observer.observe(transcript.current!);
    return () => observer.disconnect();
  }, [open, latest]);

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
    const question = draft.trim();
    if (!question || busy) return;
    setTurns([...turns, { question, words: sampleReply() }]);
    setDraft("");
    setVisible(0);
    showChat();
  }

  return (
    <div className="journal-chat demo" data-active={open}>
      <div className="demo-bio" aria-hidden={open}>
        {children}
        {latest && !open && (
          <button className="demo-resume" type="button" onClick={showChat}>Resume chat ↗</button>
        )}
      </div>
      <section className="demo-thread" aria-label="Chat demo" aria-hidden={!open}>
        <div className="demo-heading">
          <button type="button" ref={back} tabIndex={open ? 0 : -1} onClick={showBio}>
            <span aria-hidden="true">←</span> Back to bio
          </button>
          <span>Sierra · Demo</span>
        </div>
        <div className="demo-log" ref={log} tabIndex={open ? 0 : -1} role="log"
          aria-label="Conversation" aria-busy={busy}
          onScroll={({currentTarget: el}) => {
            follow.current = el.scrollHeight - el.clientHeight - el.scrollTop < 32;
          }}>
          <div className="demo-transcript" ref={transcript}>
            {turns.map((turn, i) => {
              const streaming = turn === latest && busy;
              return (
                <div className="demo-turn" key={i}>
                  <p className="demo-question" aria-label="You">{turn.question}</p>
                  <div className="demo-answer" aria-label="Sierra">
                    {streaming && !visible ? (
                      <span className="demo-dots" role="status" aria-label="Composing a reply"><i/><i/><i/></span>
                    ) : (
                      <p>{turn.words.slice(0, streaming ? visible : undefined).join(" ")}
                        {streaming && <span className="demo-caret" aria-hidden="true" />}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
      <form className="demo-compose" onSubmit={submit}>
        <input className="journal-input" type="text" ref={input} value={draft}
          placeholder={placeholder} aria-label={placeholder} enterKeyHint="send"
          onChange={event => setDraft(event.target.value)} maxLength={2000} autoComplete="off" />
        <button type="submit" aria-label="Send demo question" disabled={!draft.trim() || busy}>
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M4 12.5Q11 12 20 12M13 5.5 20 12l-7 6.5" />
          </svg>
        </button>
      </form>
    </div>
  );
}
