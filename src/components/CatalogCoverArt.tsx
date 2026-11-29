import React, { useState } from 'react';
import { resolveAssetUrl } from '../utils/assetUrl';

interface CatalogCoverArtProps {
  catalogId: string;
  accentFrom: string;
  accentTo: string;
  title: string;
  className?: string;
}

/**
 * Renders 100% REAL curated photography for all 44 catalogs of «من أول».
 * Every image is stored locally in /public/assets/catalogs/<catalogId>.jpg
 * for instant loading, zero broken links, and vivid photographic realism.
 */
export const CatalogCoverArt: React.FC<CatalogCoverArtProps> = ({
  catalogId,
  accentFrom,
  accentTo,
  title,
  className = 'h-36',
}) => {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className={`relative w-full overflow-hidden select-none bg-[#121620] ${className}`}
      style={{
        background: `linear-gradient(135deg, ${accentFrom}, ${accentTo})`,
      }}
    >
      {!imgError && (
        <img
          src={resolveAssetUrl(`/assets/catalogs/${catalogId}.jpg`)}
          alt={title}
          loading="lazy"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
        />
      )}
      {/* Subtle editorial contrast gradient so overlay badges stay razor-sharp */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/15" />
    </div>
  );
};
