import "./ReplyLoader.css";

// The edition can change while a reply is pending. CSS selects the matching sketch.
export default function ReplyLoader({ delay }: { delay?: number }) {
  return (
    <span className="reply-loader" data-timed={!!delay} role="status" aria-label="Composing a reply"
      style={delay ? { animationDelay: `${delay - 160}ms` } : undefined}>
      <svg aria-hidden="true" viewBox="0 0 96 40" fill="none" stroke="currentColor"
        strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <g className="quill">
          <path className="script" pathLength="1" d="M4 31q9-10 6-3t7-1q5-4 2 1t6 0q6-5 4 0t6 0q5-4 4 0t8 0q5-3 3 1t13-1"/>
          <g className="nib">
            <path d="M0 0Q7-15 23-25M4-8Q4-22 26-27l-3 7-5 2 3 .3Q15-10 6-9M8-13l1-5m3 2 6-1"/>
          </g>
        </g>

        <g className="tally" strokeWidth="2.5">
          <path pathLength="1" d="M10 8 8 30l1-12"/>
          <path pathLength="1" d="M21 6Q20 15 19 31l2-9"/>
          <path pathLength="1" d="M32 7 30 29l1-7"/>
          <path pathLength="1" d="M42 8Q40 19 41 31l1-17"/>
          <path pathLength="1" d="M4 27 49 10 13 25"/>
        </g>

        <g className="constellation">
          <path pathLength="1" d="M8 24 26 12 43 28 63 18 84 9" strokeWidth="1"/>
          {[[8,24], [26,12], [43,28], [63,18], [84,9]].map(([x,y], i) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <path d="M0-7Q.6-1 5 0 1 .5 0 7-.5 1-5 0-1-1 0-7Z"
                fill={i % 2 ? "var(--paper)" : "currentColor"} style={{ animationDelay: `${i * 230}ms` }} />
            </g>
          ))}
          <path strokeWidth="2.2" d="M6 7h.2M59 32h.3M43 9h.2M81 27h.1"/>
        </g>

        <g className="ripple">
          <ellipse cx="38" cy="26" rx="21" ry="4" opacity=".36" />
          <path className="droplet" d="M38 2Q28 16 38 16 47 16 38 2Z" fill="currentColor"/>
          <path d="M26 26c3-3 29-3 25 1s-29 3-26-1"/>
          <path d="M53 21C84 27 44 35 19 30S22 19 41 20"/>
          <path d="M12 21C-13 31 35 40 65 31 89 23 53 17 43 18"/>
        </g>

        <g className="sunrise">
          <g className="rising-disc">
            <path d="M23 28a14 14 0 0 1 28 0M26 27q10-19 22 0M29 27q7-12 16 0" strokeWidth="2"/>
            <path d="M37 2v8m-9-6 3 7m-11-3 5 6M13 14l8 5M8 22l11 2M46 4l-3 7m11-3-5 6m12 0-8 5m13 3-11 2"/>
          </g>
          <path d="M3 28h67M9 32h14m5 0h22m4 0h11M21 36h16m5 0h13" strokeWidth="2"/>
        </g>

        <g className="loop">
          <path pathLength="1" d="M39 20C29 9 22 4 13 8-4 15 7 48 39 20S82 18 68 30Q56 41 39 20Z"/>
          <path pathLength="1" d="M39 20C29 9 22 4 13 8-4 15 7 48 39 20S82 18 68 30Q56 41 39 20Z"/>
        </g>

        <g className="phases">
          <path d="M16 10C0 9 1 33 17 30Q5 20 16 10Zm-4 2q-9 8 1 16"/>
          <path d="M38 9C23 10 25 32 39 31 55 29 52 8 38 9ZM29 16Q36 3 47 13M30 26Q42 36 48 21"/>
          <path d="M61 10C76 8 77 31 60 30Q73 20 61 10Zm4 2q9 8-1 16"/>
        </g>

        <g className="flight" strokeWidth="1.35">
          <path className="trail" strokeDasharray="3 4" d="M2 29C16 29 37 8 24 9S18 47 63 22"/>
          <g className="plane">
            <path d="M58 14 90 5 74 30 70 21 58 14ZM70 21 90 5 66 18 64 27 71 23M64 27l6-6"/>
          </g>
          <path className="spark" d="M44 6v12m-5-6h10m-9-4 8 8m0-8-8 8M85 27v8m-4-4h8"/>
        </g>

        <g className="blots" strokeWidth="2.6">
          {[12, 34, 56].map((x, i) => (
            <g key={x} transform={`translate(${x} 24)`}>
              <path d="M-6 1C-7-8 6-9 6-1S-4 8-6 2Q-9-3-2-6M-4 2 0-4-1 4 4-3 3 2"
                style={{ animationDelay: `${i * 145}ms` }} />
            </g>
          ))}
        </g>
      </svg>
      <span aria-hidden="true">Thinking…</span>
    </span>
  );
}
