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
  const [leaving, setLeaving] = useState("");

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
            setLeaving(placeholder);
          }
        }}
        onBlur={() => setLeaving("")}
        onChange={event => {
          setLeaving("");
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
      {leaving === placeholder && !value && (
        <span className="prompt-exit" aria-hidden="true" onAnimationEnd={event => {
          if (event.target === event.currentTarget) setLeaving("");
        }}>
          {Array.from(leaving, (letter, i) => (
            <span key={i} style={{
              "--order": i,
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
