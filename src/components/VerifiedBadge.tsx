import type { VerifiedBadgeType } from '../types/vibegranm';

interface VerifiedBadgeProps {
  badge?: VerifiedBadgeType;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export function VerifiedBadge({ badge = 'none', size = 'sm', className = '' }: VerifiedBadgeProps) {
  if (!badge || badge === 'none') return null;

  const isYellow = badge === 'yellow';
  const dimClass =
    size === 'xs' ? 'h-3.5 w-3.5' : size === 'md' ? 'h-5 w-5' : 'h-4 w-4';

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 align-middle ${className}`}
      title={isYellow ? 'Cuenta verificada RHAAXGTA' : 'Cuenta verificada'}
      aria-label={isYellow ? 'Cuenta verificada RHAAXGTA' : 'Cuenta verificada'}
    >
      <svg
        viewBox="0 0 24 24"
        className={dimClass}
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M12 2.25l2.39 1.98 3.06-.33 1.01 2.91 2.74 1.43-.84 2.96 1.54 2.68-2.29 2.09-.21 3.07-2.97.89-1.91 2.45-3.03-.58-2.61 1.65-2.39-1.98-3.06.33-1.01-2.91-2.74-1.43.84-2.96-1.54-2.68 2.29-2.09.21-3.07 2.97-.89 1.91-2.45 3.03.58L12 2.25z"
          fill={isYellow ? '#FACC15' : '#0EA5E9'}
        />
        <path
          d="M8.75 12.25l2.2 2.2 4.5-4.7"
          stroke={isYellow ? '#1E293B' : '#FFFFFF'}
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
