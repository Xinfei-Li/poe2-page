export function AtlasArtwork() {
  const points = [
    [151, 136, 13],
    [105, 88, 8],
    [208, 83, 11],
    [242, 158, 8],
    [178, 221, 11],
    [75, 187, 7],
    [49, 119, 5],
    [122, 242, 5],
    [256, 59, 5],
    [274, 207, 5],
    [165, 43, 5],
  ];
  return (
    <svg viewBox="0 0 310 290" fill="none" aria-hidden="true">
      <circle
        cx="159"
        cy="146"
        r="112"
        stroke="#6b6148"
        strokeOpacity=".45"
        strokeDasharray="2 7"
      />
      <circle cx="159" cy="146" r="93" stroke="#83704d" strokeOpacity=".25" />
      <path
        d="M151 136 105 88 49 119 75 187 151 136 208 83 242 158 178 221 75 187m76-51 91 22 32 49-96 14-56 21m86-159 48-24m-48 24-43-40-60 45"
        stroke="#897348"
        strokeWidth="1.4"
      />
      <path d="m151 136 57-53m-57 53 27 85" stroke="#e1c58a" strokeWidth="2" />
      {points.map(([x, y, r], i) => (
        <g key={i}>
          <circle
            cx={x}
            cy={y}
            r={r + 4}
            stroke={i === 0 || i === 2 || i === 4 ? '#8a7548' : '#34352e'}
            strokeWidth=".75"
          />
          <circle
            cx={x}
            cy={y}
            r={r}
            fill={i === 0 ? '#d6bc7b' : '#101515'}
            stroke={i === 0 || i === 2 || i === 4 ? '#dbbe81' : '#8b7956'}
            strokeWidth="1.5"
          />
          {(i === 2 || i === 4) && <circle cx={x} cy={y} r="3" fill="#cfb373" />}
        </g>
      ))}
      <path d="m151 129 7 7-7 7-7-7Z" fill="#403320" />
      <path d="M159 18v9m0 238v9M22 146h9m257 0h-9" stroke="#b19b6e" />
    </svg>
  );
}
