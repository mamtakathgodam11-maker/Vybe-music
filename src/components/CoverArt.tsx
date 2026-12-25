import React, { useState } from 'react';
import { Disc3 } from 'lucide-react';

interface CoverArtProps {
  src?: string;
  alt: string;
  className?: string;
  scaleCrop?: boolean;
  accentHex?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const CoverArt: React.FC<CoverArtProps> = ({
  src,
  alt,
  className = '',
  scaleCrop = false,
  accentHex = '#E50914',
  size = 'md',
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    const iconSize = size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-12 h-12' : 'w-7 h-7';
    return (
      <div
        className={`relative overflow-hidden flex items-center justify-center bg-[var(--bg-elevated)] text-[var(--text-secondary)] ${className}`}
        style={{
          backgroundImage: `radial-gradient(circle at 25% 20%, ${accentHex}40, transparent 65%)`,
        }}
        role="img"
        aria-label={alt}
      >
        <Disc3 className={iconSize} aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[var(--bg-elevated)] ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover transition-transform duration-200 ease-out ${
          scaleCrop ? 'scale-[1.12] group-hover:scale-[1.15]' : 'scale-100 group-hover:scale-[1.04]'
        }`}
      />
    </div>
  );
};
