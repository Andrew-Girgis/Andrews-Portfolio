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
        {/* Tide Book: a pale wash with a soft edge. */}
        <g data-key="tide">
          <path className="key-wash" d="M5.5 3.6c11-1 26-.8 37.6.3 2.4.3 3.2 1.7 3.1 4.3-.2 4.8.4 10.2-.6 14.6-.5 2.2-2 3.3-4.4 3.4-11 .6-24.6.9-35.2-.2-2.4-.3-3.6-1.6-3.7-3.9-.3-5-.5-10.4.1-15 .3-2.2 1.2-3.3 3.1-3.5Z" />
          <path d="M5.5 3.6c11-1 26-.8 37.6.3 2.4.3 3.2 1.7 3.1 4.3-.2 4.8.4 10.2-.6 14.6-.5 2.2-2 3.3-4.4 3.4-11 .6-24.6.9-35.2-.2-2.4-.3-3.6-1.6-3.7-3.9-.3-5-.5-10.4.1-15 .3-2.2 1.2-3.3 3.1-3.5Z" />
        </g>
        {/* Flight Notes: a key in perspective, top face over its skirt. */}
        <g data-key="flight">
          <path d="M3 9.5 7 3h34l4 6.5v14.8c0 1.8-1.4 3.2-3.2 3.2H6.2C4.4 27.5 3 26.1 3 24.3Z" />
          <path d="M7.5 3.5 9 21.5h30L40.5 3.5M3.4 26.4 9 21.5M44.6 26.4 39 21.5" />
        </g>
        {/* Night Press: a solid inked block with a pressed edge. */}
        <g data-key="press">
          <rect className="key-block" x="2" y="2" width="44" height="26" rx="3" />
          <rect className="key-edge" x="4.5" y="4.5" width="39" height="21" rx="1.5" />
        </g>
        {/* Single Line: one continuous stroke that loops back on itself. */}
        <g data-key="line">
          <path d="M9.5 18.5c-3 0-5.6 1.4-5.6 3.6 0 3 3.4 3.9 20.1 3.9s20-.6 20-9.5V9.4c0-5-1.6-5.6-20-5.6S4 4.3 4 9.6v8.8c0 1.6 1.4 2.4 3.3 2" />
        </g>
      </svg>
      <span className="keycap-label keycap-tab">Tab</span>
      <span className="keycap-label keycap-arrow">→</span>
    </button>
  );
}
