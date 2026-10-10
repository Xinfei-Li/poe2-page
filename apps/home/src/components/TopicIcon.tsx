import type { SiteTopic } from '../../shared/navigation-taxonomy.ts';

const paths: Record<SiteTopic | 'all', string> = {
  all: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  campaign: 'M4 4h6l2 2 2-2h6v15h-6l-2 2-2-2H4zM12 6v15M7 8h2M7 12h2M15 8h2M15 12h2',
  builds: 'm4 20 4-4m-3-3 6 6M8 16 20 4h-5L5 14M13 6l5 5',
  database: 'M4 6c0-5 16-5 16 0s-16 5-16 0v12c0 5 16 5 16 0V6M4 12c0 5 16 5 16 0',
  documents: 'M5 3h9l5 5v13H5zM14 3v6h5M8 13h8M8 17h6',
  economy: 'M4 8h15l-4-4M20 16H5l4 4M4 8l4 4M20 16l-4-4',
  filters: 'M3 4h18l-7 8v7l-4 2V12z',
  hideout: 'm3 11 9-8 9 8M5 10v11h14V10M10 21v-7h4v7',
  community: 'M3 4h18v13H9l-5 4v-4H3zM7 8h10M7 12h7',
  official: 'M4 10h4l11-6v16L8 14H4zM8 14l2 7h4l-3-6',
  tools: 'M14 3a6 6 0 0 0-7 7L3 18a2 2 0 0 0 3 3l8-8a6 6 0 0 0 7-7l-4 4-3-3z',
  cosmetics: 'm12 2 3 6 7 2-5 5 1 7-6-3-6 3 1-7-5-5 7-2z',
};

export function TopicIcon({ topic }: { topic: SiteTopic | 'all' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[topic]} />
    </svg>
  );
}
