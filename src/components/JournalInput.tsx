import { useState, type CSSProperties, type Ref } from "react";
import "./JournalInput.css";

interface Props {
  inputRef: Ref<HTMLInputElement>;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onEscape?: () => void;
  readOnly?: boolean;
  booking?: boolean;
}

export default function JournalInput({ inputRef, placeholder, value, onChange, onEscape, readOnly, booking }: Props) {
  const [leaving, setLeaving] = useState<{ text: string; flakes: boolean } | null>(null);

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
        onFocus={event => {
          if (!booking && !event.currentTarget.value && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            setLeaving({ text: placeholder, flakes: document.documentElement.dataset.exit === "flakes" });
          }
        }}
        onBlur={() => setLeaving(null)}
        onChange={event => {
          setLeaving(null);
          onChange(event.target.value);
        }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
          if (event.key === "Escape") onEscape?.();
          if (event.key !== "Enter") return;
          event.preventDefault();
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
    </>
  );
}
