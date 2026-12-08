import { useState } from 'react';
import { Camera } from 'lucide-react';
import { getFilterClass } from '../types/vibegranm';

interface MediaImageProps {
  src: string;
  alt: string;
  filterName?: string;
  className?: string;
  onDoubleClick?: () => void;
}

export function MediaImage({
  src,
  alt,
  filterName = 'Natural',
  className = '',
  onDoubleClick,
}: MediaImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        onDoubleClick={onDoubleClick}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-teal-900/20 via-slate-200 to-amber-500/20 dark:from-teal-950/60 dark:via-slate-900 dark:to-rose-950/40 text-slate-500 dark:text-slate-400 p-6 text-center ${className}`}
      >
        <Camera className="h-8 w-8 mb-2 opacity-70" />
        <span className="text-xs font-medium line-clamp-2 max-w-[180px]">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      onDoubleClick={onDoubleClick}
      className={`${getFilterClass(filterName)} ${className}`}
    />
  );
}
