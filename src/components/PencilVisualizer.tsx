import React from 'react';

interface PencilVisualizerProps {
  isPlaying: boolean;
  bars?: number;
  heightClass?: string;
  barWidthClass?: string;
  enabled?: boolean;
  className?: string;
}

export const PencilVisualizer: React.FC<PencilVisualizerProps> = ({
  isPlaying,
  bars = 5,
  heightClass = 'h-4',
  barWidthClass = 'w-[3px]',
  enabled = true,
  className = '',
}) => {
  if (!enabled) return null;

  return (
    <div
      aria-hidden="true"
      data-testid="pencil-visualizer"
      data-playing={isPlaying ? 'true' : 'false'}
      className={`inline-flex items-end gap-[2.5px] ${heightClass} ${className}`}
    >
      {Array.from({ length: bars }).map((_, idx) => {
        const durationMs = 540 + ((idx * 137) % 360);
        const delayMs = -((idx * 113) % 520);
        return (
          <span
            key={idx}
            className={`${barWidthClass} h-full rounded-full bg-[var(--spotify-green)] ${
              isPlaying ? 'pencil-viz-bar' : 'pencil-viz-bar-paused'
            }`}
            style={{
              ['--bar-dur' as string]: `${durationMs}ms`,
              ['--bar-delay' as string]: `${delayMs}ms`,
            }}
          />
        );
      })}
    </div>
  );
};
