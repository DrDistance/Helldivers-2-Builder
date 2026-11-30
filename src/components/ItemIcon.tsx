import { useState } from 'react';
import { getIconUrl } from '../data/catalog';

interface ItemIconProps {
  localIcon?: string;
  remoteIcon?: string;
  alt: string;
  className?: string;
}

export function ItemIcon({ localIcon, remoteIcon, alt, className = 'w-12 h-12' }: ItemIconProps) {
  const iconKey = `${localIcon ?? ''}|${remoteIcon ?? ''}`;
  const primarySrc = localIcon ? getIconUrl(localIcon) : remoteIcon || '';
  const [errorState, setErrorState] = useState<{ key: string; src: string | null } | null>(null);

  const src = errorState && errorState.key === iconKey ? errorState.src : primarySrc;

  if (!src) {
    return (
      <div
        className={`flex items-center justify-center rounded bg-hd-surface-2 border border-hd-border text-xs font-mono-tech text-gray-400 ${className}`}
      >
        HD2
      </div>
    );
  }

  return (
    <img
      key={src}
      src={src}
      alt={alt}
      loading="lazy"
      className={`object-contain select-none ${className}`}
      onError={() => {
        if (remoteIcon && src !== remoteIcon) {
          setErrorState({ key: iconKey, src: remoteIcon });
        } else {
          setErrorState({ key: iconKey, src: null });
        }
      }}
    />
  );
}
