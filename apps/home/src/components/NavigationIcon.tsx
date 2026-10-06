export function NavigationIcon({
  name,
}: {
  name:
    | 'star'
    | 'plus'
    | 'settings'
    | 'search'
    | 'close'
    | 'arrow'
    | 'trash'
    | 'person'
    | 'video'
    | 'message';
}) {
  const paths = {
    star: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z',
    plus: 'M12 5v14M5 12h14',
    settings: 'M4 7h16M4 17h16M9 4v6M15 14v6',
    search: 'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
    close: 'm6 6 12 12M6 18 18 6',
    arrow: 'M6 18 18 6M6 6h12v12',
    trash: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
    person: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a8 8 0 0 1 16 0v2',
    video: 'M3 7h18v13H3zM7 3l3 4M17 3l-3 4m-4 4 6 3-6 3z',
    message: 'M3 4h18v13H9l-5 4v-4H3zM7 8h10M7 12h7',
  };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
