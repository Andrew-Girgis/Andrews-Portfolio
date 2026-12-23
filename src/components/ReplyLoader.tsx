import "./ReplyLoader.css";

// A feather in dots: heavier and closer together along the lower vane.
const feather = Array.from({ length: 92 }, (_, i) => {
  const along = (i * .618034 + .07) % 1;
  const across = Math.pow((i * .754878 + .31) % 1, .6) * 2 - 1;
  const half = 8.5 * Math.sin(Math.PI * Math.pow(along, .75));
  const x = 7 + along * 82 + across * half * .28;
  const y = 33 - along * 25 - Math.sin(Math.PI * along) * 5 + across * half;
  return { x: x.toFixed(1), y: y.toFixed(1), r: (.55 + .4 * (across + 1) / 2).toFixed(2), delay: Math.round(along * 780 + (i * 47) % 160) };
});

// CSS switches drawings without replacing the live status during a pending reply.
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
        {/* Gestural Pen: a wing in six fast strokes. */}
        <g className="wing">
          {["M6 34C22 32 38 25 46 12 50 6 57 3 66 3", "M46 12C58 10 74 8 91 3", "M43 17C56 17 72 16 86 12",
            "M39 22C50 23 64 23 77 20", "M33 26C43 29 54 30 66 28", "M25 30C34 34 43 36 53 35"].map((d, i) => (
            <path key={d} pathLength="1" d={d} strokeWidth={i ? 1.2 : 1.8} style={{ animationDelay: `${i * 95}ms` }} />
          ))}
        </g>
        <g className="stipple" fill="currentColor" stroke="none">
          {feather.map(({ x, y, r, delay }, i) => (
            <circle key={i} cx={x} cy={y} r={r} style={{ animationDelay: `${delay}ms` }} />
          ))}
        </g>
        <g className="flight" strokeWidth="1.35">
          <path className="trail" strokeDasharray="3 4" d="M2 29C16 29 37 8 24 9S18 47 63 22"/>
          <g className="plane">
            <path d="M58 14 90 5 74 30 70 21 58 14ZM70 21 90 5 66 18 64 27 71 23M64 27l6-6"/>
          </g>
          <path className="spark" d="M44 6v12m-5-6h10m-9-4 8 8m0-8-8 8M85 27v8m-4-4h8"/>
        </g>
      </svg>
      <span aria-hidden="true">Thinking…</span>
    </span>
  );
}
