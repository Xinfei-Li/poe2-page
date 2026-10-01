export function TradeArtwork() {
  return (
    <svg viewBox="0 0 310 290" fill="none" aria-hidden="true">
      <defs>
        <linearGradient
          id="ledger-gold"
          x1="55"
          y1="30"
          x2="280"
          y2="240"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#dfc491" />
          <stop offset=".45" stopColor="#8a6a3e" />
          <stop offset="1" stopColor="#43321e" />
        </linearGradient>
      </defs>
      <g transform="rotate(12 180 135)" opacity=".4">
        <rect x="116" y="34" width="140" height="207" fill="#070808" stroke="#826541" />
        <path d="M131 49h110v177H131Z" stroke="#56472f" />
      </g>
      <g transform="rotate(-7 149 155)">
        <path
          d="M69 52h147l14 14v186H55V66Z"
          fill="#080a0a"
          stroke="url(#ledger-gold)"
          strokeWidth="1.5"
        />
        <path d="M65 77V63h14m127 0h14v14M65 229v13h14m127 0h14v-13" stroke="#c6a66f" />
        <path d="M78 130h128M78 202h128" stroke="#594b34" />
        <path d="m142 76 22 22-22 22-22-22Z" fill="#38291a" stroke="#c2a16c" />
        <path d="m142 85 13 13-13 13-13-13Z" stroke="#ecd5a0" />
        <path d="M132 98h20m-10-10v20" stroke="#a78851" />
        {[147, 168, 189].map((y, i) => (
          <g key={y}>
            <path
              d={`M80 ${y - 4}h7v7h-7Z`}
              fill={i === 1 ? '#aacae6' : '#bc9d62'}
              fillOpacity=".75"
            />
            <path
              d={`M98 ${y}h${i === 1 ? 62 : 44}`}
              stroke={i === 1 ? '#87a6be' : '#a68f64'}
              strokeWidth="2"
            />
            <path d={`M179 ${y}h25`} stroke="#514a3b" strokeWidth="2" />
          </g>
        ))}
        <path d="M99 221h87" stroke="#8a734e" />
      </g>
      <circle cx="231" cy="218" r="26" fill="#171208" stroke="#ba975b" />
      <circle cx="231" cy="218" r="20" stroke="#574429" />
      <path d="m231 204 9 14-9 14-9-14Z" stroke="#dfc58b" />
      <path d="M248 240h23" stroke="#756143" />
    </svg>
  );
}
