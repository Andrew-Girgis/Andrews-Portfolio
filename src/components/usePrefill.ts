import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

// The chat input around hydration, for Home and the page chats (PageChat.astro).
// - Text typed before hydration is only in the DOM: adopt it into state before
//   paint, keep the caret, and treat it as the visitor's own text, so Enter sends it.
// - A page chat's prefilled question can be replaced by a window "sierra:prefill"
//   event ({ detail: { text } }) until the visitor writes or edits the text.
//   Clearing the input does not make it pristine again. Home has no prefill.
export function usePrefill(
  prefill: string | undefined,
  value: string,
  setValue: (text: string) => void,
  input: RefObject<HTMLInputElement | null>,
) {
  const last = useRef("");
  const edited = useRef(false);
  const caret = useRef<[number | null, number | null] | null>(null);
  const current = useRef(value);
  const set = useRef(setValue);
  current.current = value;
  set.current = setValue;

  useLayoutEffect(() => {
    const node = input.current;
    const early = node?.value ?? "";
    if (!early.trim() || early === current.current) return;
    edited.current = true;
    if (document.activeElement === node) caret.current = [node.selectionStart, node.selectionEnd];
    current.current = early;
    set.current(early);
  }, [input]);
  // Put the caret back after the re-render with the adopted text.
  useLayoutEffect(() => {
    const node = input.current;
    if (!caret.current || !node) return;
    const [start, end] = caret.current;
    caret.current = null;
    if (document.activeElement === node) node.setSelectionRange(start, end);
  });

  useEffect(() => {
    if (prefill === undefined) return;
    const apply = (text: string) => {
      if (edited.current || current.current !== last.current) return;
      last.current = text;
      current.current = text;
      set.current(text);
    };
    apply(prefill);
    const listener = (event: Event) => {
      const text = (event as CustomEvent<{ text?: unknown }>).detail?.text;
      if (typeof text === "string") apply(text);
    };
    window.addEventListener("sierra:prefill", listener);
    // The page may have changed its prefill before this island hydrated.
    window.dispatchEvent(new CustomEvent("sierra:ready"));
    return () => window.removeEventListener("sierra:prefill", listener);
  }, [prefill]);
}
