import { BRAND_ASSETS } from '../constants/assets';
import { useAuth } from '../contexts/AuthContext';

interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
}

export function BrandMark({ size = 'md', showText = true }: BrandMarkProps) {
  const { siteSettings } = useAuth();
  const logoSrc = siteSettings.logoURL || BRAND_ASSETS.logo;
  const dim = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-10 h-10' : 'w-8 h-8';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <span
        className={`${dim} rounded-xl overflow-hidden bg-[#0B1221] border border-slate-200/80 dark:border-slate-700/80 shrink-0 flex items-center justify-center`}
      >
        <img
          src={logoSrc}
          alt={siteSettings.siteName}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </span>
      {showText && (
        <span className={`${textSize} font-bold tracking-tight text-slate-900 dark:text-white font-display`}>
          {siteSettings.siteName}
        </span>
      )}
    </span>
  );
}
