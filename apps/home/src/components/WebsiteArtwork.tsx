import type { Website } from '../types/navigation';
import { AtlasArtwork } from './artwork/AtlasArtwork';
import { JourneyArtwork } from './artwork/JourneyArtwork';
import { RegexArtwork } from './artwork/RegexArtwork';
import { TradeArtwork } from './artwork/TradeArtwork';

export function WebsiteArtwork({ kind }: { kind: NonNullable<Website['artwork']> }) {
  const Artwork = {
    trade: TradeArtwork,
    atlas: AtlasArtwork,
    leveling: JourneyArtwork,
    regex: RegexArtwork,
  }[kind];
  return (
    <div className={`website-artwork website-artwork--${kind}`} aria-hidden="true">
      <Artwork />
    </div>
  );
}
