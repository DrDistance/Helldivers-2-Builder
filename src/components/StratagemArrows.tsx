import type { ArrowDir } from '../data/catalog';

interface StratagemArrowsProps {
  code: ArrowDir[];
  size?: number;
}

const ROTATION: Record<ArrowDir, number> = {
  up: 0,
  right: 90,
  down: 180,
  left: 270,
};

export function StratagemArrows({ code, size = 14 }: StratagemArrowsProps) {
  if (!code || code.length === 0) return null;
  return (
    <div className="inline-flex items-center gap-0.5 flex-wrap">
      {code.map((dir, idx) => (
        <svg
          key={`${dir}-${idx}`}
          width={size}
          height={size}
          viewBox="0 0 24 24"
          className="text-[#FFE800] shrink-0"
          style={{ transform: `rotate(${ROTATION[dir]}deg)` }}
          aria-label={dir}
        >
          <path
            fill="currentColor"
            d="M12 3l8 8h-5v9H9v-9H4l8-8z"
          />
        </svg>
      ))}
    </div>
  );
}
