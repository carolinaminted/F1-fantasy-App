import React from 'react';
import { BANNER_TINT, BANNER_TINT_ALPHA, TONE_THEME, withAlpha, type Tone } from './tokens.ts';

interface BannerProps {
  title: string;
  message?: React.ReactNode;
  tone?: Tone;
  icon?: React.FC<React.SVGProps<SVGSVGElement>>;
  onDismiss?: () => void;
  action?: React.ReactNode;
  className?: string;
}

/** Full-bleed strip pinned above page content. Unifies the three announcement banners. */
export const Banner: React.FC<BannerProps> = ({
  title, message, tone = 'info', icon: Icon, onDismiss, action, className = '',
}) => {
  // The hue is painted inline: a class would lose to glass-raised's background and border shorthands
  // on Tailwind's emit order.
  const hue = tone === 'neutral' ? undefined : BANNER_TINT[tone];
  const style: React.CSSProperties | undefined = hue
    ? { backgroundColor: withAlpha(hue, BANNER_TINT_ALPHA), borderBottomColor: hue, borderBottomWidth: 2 }
    : undefined;
  return (
    <div style={style} className={`glass-raised text-pure-white px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 animate-fade-in-down ${className}`}>
      <div className="flex items-center gap-4 text-center sm:text-left">
        {Icon && (
          <div className="hidden sm:block p-2 rounded-full border border-pure-white/10">
            <Icon className={`w-6 h-6 ${TONE_THEME[tone].text}`} />
          </div>
        )}
        <div>
          <h3 className="font-bold text-base leading-tight">{title}</h3>
          {message && <p className="text-xs mt-1 italic text-highlight-silver">{message}</p>}
        </div>
      </div>
      <div className="flex items-center gap-3 shrink-0 w-full sm:w-auto">
        {action}
        {onDismiss && (
          <button
            onClick={onDismiss}
            aria-label="Dismiss"
            className="shrink-0 text-highlight-silver hover:text-pure-white rounded-full p-2 transition-colors ml-auto sm:ml-0"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
};
