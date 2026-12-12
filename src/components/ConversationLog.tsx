import { useEffect, useRef, type MutableRefObject, type ReactNode } from "react";
import "./ConversationLog.css";

type Props = {
  className: string;
  active?: boolean;
  busy: boolean;
  follow: MutableRefObject<boolean>;
  children: ReactNode;
};

export default function ConversationLog({ className, active = true, busy, follow, children }: Props) {
  const log = useRef<HTMLDivElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!active) return;
    const viewport = log.current!;
    const content = transcript.current!;
    const mark = thumb.current!;
    let range = 0;
    let travel = 0;
    let timeout: number;
    let drag: { y: number; scroll: number } | undefined;

    function reveal() {
      if (!range) return;
      mark.dataset.visible = "true";
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => delete mark.dataset.visible, 900);
    }

    function position() {
      if (!range) return;
      const progress = Math.max(0, Math.min(1, viewport.scrollTop / range));
      mark.style.transform = `translateY(${progress * travel}px)`;
    }

    function measure() {
      // Measure the text alone so the moving mark never determines its own range.
      const height = viewport.clientHeight;
      const total = content.offsetHeight;
      const previous = range;
      range = Math.max(0, total - height);
      mark.hidden = !range;
      if (!range) {
        follow.current = true;
        return;
      }
      const size = Math.min(height * .95, Math.max(36, height * height / total));
      travel = height - size;
      mark.style.height = `${size}px`;
      if (follow.current && !drag) viewport.scrollTop = range;
      position();
      if (!previous) reveal();
    }

    function scroll() {
      follow.current = range - viewport.scrollTop < 32;
      position();
      reveal();
    }

    function grab(event: PointerEvent) {
      if (event.button !== 0 || event.pointerType === "touch" || !travel) return;
      event.preventDefault();
      mark.setPointerCapture(event.pointerId);
      mark.dataset.dragging = "true";
      drag = { y: event.clientY, scroll: viewport.scrollTop };
    }

    function move(event: PointerEvent) {
      if (drag && travel && mark.hasPointerCapture(event.pointerId)) {
        viewport.scrollTop = drag.scroll + (event.clientY - drag.y) * range / travel;
      }
    }

    function release() {
      drag = undefined;
      delete mark.dataset.dragging;
      reveal();
    }

    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(content);
    viewport.addEventListener("scroll", scroll);
    mark.addEventListener("pointerdown", grab);
    mark.addEventListener("pointermove", move);
    mark.addEventListener("lostpointercapture", release);
    return () => {
      observer.disconnect();
      viewport.removeEventListener("scroll", scroll);
      mark.removeEventListener("pointerdown", grab);
      mark.removeEventListener("pointermove", move);
      mark.removeEventListener("lostpointercapture", release);
      window.clearTimeout(timeout);
      delete mark.dataset.visible;
      delete mark.dataset.dragging;
    };
  }, [active, follow]);

  return (
    <div className={`conversation-log ${className}`} ref={log} tabIndex={active ? 0 : -1}
      role="log" aria-label="Conversation" aria-busy={busy}>
      <div className="scroll-margin" aria-hidden="true">
        <div className="scroll-mark" ref={thumb} hidden />
      </div>
      <div className="conversation-text" ref={transcript}>{children}</div>
    </div>
  );
}
