import { useState } from 'react';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  hasStory?: boolean;
  storySeen?: boolean;
}

export function Avatar({
  src,
  name,
  size = 'md',
  hasStory = false,
  storySeen = false,
}: AvatarProps) {
  const [failed, setFailed] = useState(false);

  const dims =
    size === 'xs'
      ? 'h-7 w-7 text-[11px]'
      : size === 'sm'
      ? 'h-9 w-9 text-xs'
      : size === 'md'
      ? 'h-11 w-11 text-sm'
      : size === 'lg'
      ? 'h-16 w-16 text-lg'
      : 'h-24 w-24 text-2xl';

  const initials = (name || 'V')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const inner = (
    <div
      className={`${dims} rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800 flex items-center justify-center font-display font-semibold text-teal-800 dark:text-teal-300 shrink-0`}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  );

  if (!hasStory) return inner;

  return (
    <div
      className={`p-[2.5px] rounded-full shrink-0 ${
        storySeen
          ? 'bg-slate-300 dark:bg-slate-700'
          : 'bg-gradient-to-tr from-teal-600 via-emerald-500 to-rose-500'
      }`}
    >
      <div className="p-[2px] rounded-full bg-[#F6F8F9] dark:bg-[#0B0F12]">
        {inner}
      </div>
    </div>
  );
}
