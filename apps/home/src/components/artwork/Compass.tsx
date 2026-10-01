export function Compass({ ornate = false }: { ornate?: boolean }) {
  return (
    <svg viewBox="0 0 320 320" fill="none" aria-hidden="true">
      {ornate && (
        <g stroke="currentColor" opacity=".4">
          <circle cx="160" cy="160" r="146" strokeDasharray="1 8" />
          <circle cx="160" cy="160" r="127" />
          <path d="M160 2v316M2 160h316M47 47l226 226M47 273 273 47" />
          <path d="M160 10 310 160 160 310 10 160Z" />
          <circle cx="160" cy="160" r="104" strokeDasharray="52 5 1 5" />
        </g>
      )}
      <path
        d="m160 36 27 97 97 27-97 27-27 97-27-97-97-27 97-27Z"
        fill="currentColor"
        fillOpacity=".06"
        stroke="currentColor"
        strokeWidth={ornate ? 1 : 5}
      />
      <path d="m160 66 15 79-15 15-15-15Z" fill="currentColor" opacity=".8" />
      <path d="m160 254-15-79 15-15 15 15Z" fill="currentColor" opacity=".3" />
      <path
        d="m66 160 79-15 15 15-15 15Zm188 0-79 15-15-15 15-15Z"
        stroke="currentColor"
        strokeWidth={ornate ? 1 : 3}
      />
      <circle
        cx="160"
        cy="160"
        r="23"
        fill="#0b0c0c"
        stroke="currentColor"
        strokeWidth={ornate ? 1 : 4}
      />
      <path d="m160 147 13 13-13 13-13-13Z" fill="currentColor" opacity=".8" />
    </svg>
  );
}
