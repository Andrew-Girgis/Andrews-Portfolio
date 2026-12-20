import { useEffect, useRef, useState, type RefObject } from "react";
import type { SamplePrompt } from "@/data/samplePrompts";
import { acceptSamplePrompt, forgetSamplePrompt, shufflePrompts, type AcceptMethod } from "@/lib/sample-prompts";

// Idle sample prompts in an empty, focused chat input (issue #59).
// - Type a prompt, hold it, delete it, then type the next one, for as long as the
//   input stays focused and empty. A hidden tab pauses the loop.
// - Accepting (Tab, Enter, → or a tap on the keycap) writes the prompt into the input
//   as the visitor's own text. Mid-way, the rest types out quickly.
// - Any edit by the visitor stops the loop or the fast finish at once.
// - Reduced motion: one whole prompt, without typing, a new one on each focus.
const IDLE = 1500;
const IDLE_REDUCED = 400;
const TYPE = 45;
const HOLD = 1500;
const DELETE = 25;
const FINISH = 8;

export interface Ghost { prompt: SamplePrompt; shown: number }

interface Host {
  input: () => HTMLInputElement | null;
  samples: () => SamplePrompt[];
  active: () => boolean;
  show: (ghost: Ghost | null) => void;
  write: (text: string) => void;
}

// The loop itself, outside React. It reads the latest props through the host.
function createCycle(host: Host) {
  let ghost: Ghost | null = null;
  let order: SamplePrompt[] | null = null;
  let next = 0;
  let timer: number | undefined;
  let pending: (() => void) | null = null;
  let finishing: { text: string; shown: number } | null = null;

  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const show = (value: Ghost | null) => {
    ghost = value;
    host.show(value);
  };
  const run = (delay: number) => {
    timer = window.setTimeout(() => {
      const step = pending;
      pending = null;
      step?.();
    }, delay);
  };
  const schedule = (step: () => void, delay: number) => {
    window.clearTimeout(timer);
    pending = step;
    if (!document.hidden) run(delay);
  };
  const cancel = () => {
    window.clearTimeout(timer);
    pending = null;
  };

  const takeNext = () => {
    if (!order) order = shufflePrompts(host.samples());
    if (!order.length) return undefined;
    return order[next++ % order.length];
  };

  const begin = () => {
    const prompt = takeNext();
    if (!prompt) return show(null);
    if (reduced()) return show({ prompt, shown: prompt.text.length });
    show({ prompt, shown: 0 });
    schedule(type, TYPE);
  };
  const type = () => {
    if (!ghost) return;
    const shown = ghost.shown + 1;
    show({ ...ghost, shown });
    if (shown < ghost.prompt.text.length) schedule(type, TYPE + Math.random() * 30);
    else schedule(erase, HOLD);
  };
  const erase = () => {
    if (!ghost) return;
    const shown = ghost.shown - 1;
    if (shown <= 0) return begin();
    show({ ...ghost, shown });
    schedule(erase, DELETE);
  };
  const finish = () => {
    if (!finishing) return;
    finishing.shown += 1;
    host.write(finishing.text.slice(0, finishing.shown));
    if (finishing.shown < finishing.text.length) schedule(finish, FINISH);
    else finishing = null;
  };

  const stop = () => {
    cancel();
    show(null);
  };

  return {
    finishing: () => !!finishing,
    start() {
      const input = host.input();
      if (!host.active() || finishing || ghost || pending) return;
      if (!input || document.activeElement !== input || input.value || input.readOnly) return;
      schedule(begin, reduced() ? IDLE_REDUCED : IDLE);
    },
    stop,
    // Returns true when a prompt was showing and is now the input's text.
    accept(method: AcceptMethod) {
      if (!ghost) return false;
      const { prompt, shown } = ghost;
      stop();
      acceptSamplePrompt(prompt, method);
      if (shown >= prompt.text.length) {
        host.write(prompt.text);
        return true;
      }
      finishing = { text: prompt.text, shown };
      host.write(prompt.text.slice(0, shown));
      schedule(finish, FINISH);
      return true;
    },
    // The visitor typed, pasted or deleted: stop everything and hand over.
    interrupt() {
      finishing = null;
      stop();
    },
    // Complete a partly accepted prompt at once (blur or a second Enter).
    completeFinish() {
      if (!finishing) return;
      const { text } = finishing;
      finishing = null;
      cancel();
      host.write(text);
    },
    visibility() {
      if (document.hidden) window.clearTimeout(timer);
      else if (pending) run(300);
    },
    dispose: cancel,
  };
}

interface Options {
  input: RefObject<HTMLInputElement | null>;
  samples: SamplePrompt[] | undefined;
  active: boolean;
  value: string;
  onChange: (value: string) => void;
}

export function useSamplePrompts({ input, samples, active, value, onChange }: Options) {
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const latest = useRef({ input, samples, active, onChange });
  latest.current = { input, samples, active, onChange };
  const [cycle] = useState(() => createCycle({
    input: () => latest.current.input.current,
    samples: () => latest.current.samples ?? [],
    active: () => latest.current.active,
    show: setGhost,
    write: text => latest.current.onChange(text),
  }));

  // Stop when the chat opens, booking starts, or text arrives from elsewhere (prefill).
  // Start again when the input is focused and empty, for example after clearing it.
  useEffect(() => {
    if (cycle.finishing()) return;
    if (!active || value) return cycle.stop();
    forgetSamplePrompt();
    cycle.start();
  }, [cycle, active, value]);

  useEffect(() => {
    const visibility = () => cycle.visibility();
    document.addEventListener("visibilitychange", visibility);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      cycle.dispose();
    };
  }, [cycle]);

  return {
    ghost,
    finishing: cycle.finishing,
    start: cycle.start,
    accept: cycle.accept,
    interrupt: cycle.interrupt,
    completeFinish: cycle.completeFinish,
    blur() {
      cycle.completeFinish();
      cycle.stop();
    },
  };
}
