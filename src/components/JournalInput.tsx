import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import type { SamplePrompt } from "@/data/samplePrompts";
import SampleKeycap from "./SampleKeycap";
import { useSamplePrompts } from "./useSamplePrompts";
import "./JournalInput.css";

// The ghost renders only in the browser; skip the layout effect during SSR.
const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

interface Props {
  inputRef: RefObject<HTMLInputElement | null>;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onEscape?: () => void;
  readOnly?: boolean;
  booking?: boolean;
  // Sample prompts to cycle while the input is focused and empty (issue #59).
  samples?: SamplePrompt[];
}

export default function JournalInput({ inputRef, placeholder, value, onChange, onEscape, readOnly, booking, samples }: Props) {
  const [leaving, setLeaving] = useState<{ text: string; flakes: boolean } | null>(null);
  const sample = useSamplePrompts({ input: inputRef, samples, active: !booking && !readOnly && !!samples?.length, value, onChange });
  const ghostBox = useRef<HTMLSpanElement>(null);
  const ghost = !value && sample.ghost;
  const shown = ghost ? ghost.shown : 0;

  // A long prompt scrolls like typed text: keep its end in view.
  useClientLayoutEffect(() => {
    const box = ghostBox.current;
    if (box) box.scrollLeft = box.scrollWidth;
  }, [shown]);

  return (
    <>
      <input
        ref={inputRef}
        className="journal-input"
        type="text"
        enterKeyHint="send"
        autoComplete="off"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        maxLength={2000}
        readOnly={readOnly}
        data-booking={booking}
        data-sample={ghost ? "" : undefined}
        onFocus={event => {
          if (!booking && !event.currentTarget.value && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            setLeaving({ text: placeholder, flakes: document.documentElement.dataset.exit === "flakes" });
          }
          sample.start();
        }}
        onBlur={() => {
          setLeaving(null);
          sample.blur();
        }}
        onChange={event => {
          setLeaving(null);
          sample.interrupt();
          onChange(event.target.value);
        }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
          const plain = !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey;
          const method = event.key === "Tab" ? "tab" : event.key === "Enter" ? "enter" : event.key === "ArrowRight" ? "arrow" : null;
          if (method && plain && ghost && sample.accept(method)) {
            event.preventDefault();
            return;
          }
          if (event.key === "Escape") onEscape?.();
          if (event.key !== "Enter") return;
          event.preventDefault();
          // Enter during the fast finish completes the prompt; the next Enter sends it.
          if (sample.finishing()) return sample.completeFinish();
          if (!event.repeat && !readOnly) event.currentTarget.form?.requestSubmit();
        }}
      />
      <svg className="line-trace" aria-hidden="true" focusable="false">
        <rect width="100%" height="100%" rx="23" ry="23" pathLength="100" />
      </svg>
      {leaving?.text === placeholder && !value && !booking && (
        <span className="prompt-exit" aria-hidden="true" onAnimationEnd={event => {
          if (event.target === event.currentTarget) setLeaving(null);
        }}>
          {!leaving.flakes ? leaving.text : Array.from(leaving.text, (letter, i) => (
            <span key={i} style={{
              "--drift": `${(i * 17) % 29 - 14}px`,
              "--lift": `${30 + (i * 19) % 38}px`,
              "--delay": `${(i * 43) % 145}ms`,
            } as CSSProperties}>{letter}</span>
          ))}
        </span>
      )}
      {ghost && (
        <>
          <span className="prompt-ghost" ref={ghostBox} aria-hidden="true">
            {ghost.prompt.text.slice(0, ghost.shown)}
          </span>
          <SampleKeycap onAccept={() => {
            sample.accept("tap");
            inputRef.current?.focus({ preventScroll: true });
          }} />
        </>
      )}
    </>
  );
}
