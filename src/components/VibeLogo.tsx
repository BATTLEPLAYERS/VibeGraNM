import { useState } from 'react';
import { OFFICIAL_APP_ICON } from '../types/vibegranm';

interface VibeLogoProps {
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function VibeLogo({ compact = false, size = 'md' }: VibeLogoProps) {
  const [imgError, setImgError] = useState(false);

  const boxSize =
    size === 'lg' ? 'h-14 w-14 rounded-2xl' : size === 'sm' ? 'h-8 w-8 rounded-xl' : 'h-10 w-10 rounded-xl';
  const textSize =
    size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-lg' : 'text-xl';

  return (
    <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <span className={`relative overflow-hidden shrink-0 ${boxSize} bg-slate-900 flex items-center justify-center shadow-sm`}>
        {!imgError ? (
          <img
            src={OFFICIAL_APP_ICON}
            alt="Ícono oficial de VibeGraNM"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <svg
            viewBox="0 0 36 36"
            className="h-6 w-6 text-white"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="18" cy="18" r="11" stroke="currentColor" strokeWidth="2.2" />
            <path
              d="M12 18c2-4 4-4 6 0s4 4 6 0"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <circle cx="25.5" cy="10.5" r="1.8" fill="currentColor" />
          </svg>
        )}
      </span>
      {!compact && (
        <span className={`font-display font-bold tracking-tight ${textSize} text-slate-900 dark:text-slate-100`}>
          Vibe<span className="text-teal-700 dark:text-teal-400">GraNM</span>
        </span>
      )}
    </span>
  );
}
