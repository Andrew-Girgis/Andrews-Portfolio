// The keycap hint beside a sample prompt (issue #59). One blank key is drawn for each
// edition; CSS shows the one that matches <html data-edition>. The label is live text:
// "Tab" with a fine pointer, "→" on touch screens, where the key is a tap target.
// Keyboard visitors use Tab, Enter or →, so the key stays out of the tab order.
export default function SampleKeycap({ onAccept }: { onAccept: () => void }) {
  return (
    <button
      type="button"
      className="sample-keycap"
      tabIndex={-1}
      aria-hidden="true"
      // Keep focus in the input, so the software keyboard stays open.
      onPointerDown={event => event.preventDefault()}
      onClick={onAccept}
    >
      <svg viewBox="0 0 48 30" aria-hidden="true" focusable="false">
        {/* Manuscript: a quill outline in two uneven passes. */}
        <g data-key="ink">
          <path d="M6.2 4.3C16 3.4 32.4 3.7 42.4 4.5c1.7.2 2.6 1.2 2.7 2.9.3 5.1.2 10.5-.2 15.5-.1 1.7-1 2.6-2.7 2.7-10.7.7-26.3.8-36.5.1-1.6-.1-2.6-1.1-2.7-2.8C2.6 17.8 2.7 12.3 3.1 7.3c.1-1.8 1.3-2.8 3.1-3Z" />
          <path className="key-second" d="M7.4 6.2c9.8-.6 23.6-.5 33.8.1M44 9.6c.2 3.6.2 7.4-.1 11" />
        </g>
        {/* Fineliner: a crisp key with its top face inset. */}
        <g data-key="fineliner">
          <rect x="2" y="2" width="44" height="26" rx="5" />
          <rect x="5" y="4" width="38" height="18.5" rx="3.4" />
        </g>
        {/* Fresco: a dotted outline with one star at the corner. */}
        <g data-key="fresco">
          <rect className="key-dots" x="2.5" y="3.5" width="41" height="24" rx="5" />
          <path className="key-star" d="M44 0.8l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9Z" />
        </g>
        {/* Night Press: a solid inked block with a pressed edge. */}
        <g data-key="press">
          <rect className="key-block" x="2" y="2" width="44" height="26" rx="3" />
          <rect className="key-edge" x="4.5" y="4.5" width="39" height="21" rx="1.5" />
        </g>
        {/* Gestural Pen: four fast strokes that overshoot the corners, then a second pass. */}
        <g data-key="gesture">
          <path d="M1.4 4.6C15 2.4 32 2.1 47 3.4M43.6.9c1.6 8.6 1.9 18 .8 27.4M46.6 25.6C32 27.6 16 28 2.2 26.5M4.8 29C2.7 20 2.6 10.2 4.4 1.2" />
          <path className="key-second" d="M4 6.2C17 4.4 31 4.2 42 5.2M41.8 23.6C30 25.4 17 25.7 6 24.6" />
        </g>
        {/* Stippling: a dotted key, shaded at its lower right. */}
        <g data-key="stipple">
          <rect className="key-dots" x="2.5" y="2.5" width="43" height="25" rx="5" />
          <path className="key-dots key-shade" d="M22 25.2H42M43.2 24V11M30 23.2h11.5M41.3 22v-7M35.5 21.4h4.5" />
        </g>
      </svg>
      <span className="keycap-label keycap-tab">Tab</span>
      <span className="keycap-label keycap-arrow">→</span>
    </button>
  );
}
