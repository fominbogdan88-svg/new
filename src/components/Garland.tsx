const BULBS = [
  { x: 20, y: 15, color: '#ff5d52' },
  { x: 60, y: 22, color: '#ffd36b' },
  { x: 100, y: 22, color: '#5fe39a' },
  { x: 140, y: 15, color: '#6fc3ff' },
];

/** Гирлянда по верхнему краю экрана. */
export default function Garland() {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-[2] flex h-10 overflow-hidden" aria-hidden="true">
      {Array.from({ length: 18 }, (_, segment) => (
        <svg key={segment} width="160" height="40" viewBox="0 0 160 40" className="shrink-0 overflow-visible">
          <path d="M0 3 Q80 33 160 3" fill="none" stroke="var(--garland-wire)" strokeWidth="2" />
          {BULBS.map((bulb, i) => (
            <g key={bulb.x} className="bulb" style={{ color: bulb.color, animationDelay: `${((segment + i) % 4) * 0.45}s` }}>
              <rect x={bulb.x - 3} y={bulb.y - 2} width="6" height="5" rx="1" fill="var(--gold)" />
              <ellipse cx={bulb.x} cy={bulb.y + 9} rx="4.5" ry="7" fill="currentColor" />
            </g>
          ))}
        </svg>
      ))}
    </div>
  );
}
