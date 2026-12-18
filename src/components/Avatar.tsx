import { useState } from 'react';

interface AvatarProps {
  name: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  online?: boolean;
  showPresence?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-20 h-20 text-xl',
};

export function Avatar({ name, src, size = 'md', online = false, showPresence = false }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const initials = (name || 'U')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'U';

  return (
    <span className={`relative inline-flex shrink-0 ${SIZE_CLASSES[size]}`}>
      <span className="w-full h-full rounded-full overflow-hidden bg-gradient-to-br from-blue-600 to-purple-600 text-white font-semibold flex items-center justify-center border border-slate-200 dark:border-slate-700/70">
        {src && !failed ? (
          <img
            src={src}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{initials}</span>
        )}
      </span>
      {showPresence && (
        <span
          title={online ? 'Online' : 'Offline'}
          className={`absolute bottom-0 right-0 rounded-full ring-2 ring-white dark:ring-[#0D1322] ${
            size === 'xs' || size === 'sm' ? 'w-2.5 h-2.5' : 'w-3 h-3'
          } ${online ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-600'}`}
        />
      )}
    </span>
  );
}
