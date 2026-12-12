import React from 'react';
import { GlassLayerSlot } from '../liquid-glass/lazy.tsx';

type GlassButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { size?: 'md' | 'lg' | 'xl' };

// Height and type size live here, never in a caller's className: two h-* classes on one element
// resolve by Tailwind's emit order, not by the order you wrote them.
const SIZE = { md: 'h-10 px-5 text-sm', lg: 'h-12 px-7 text-base', xl: 'h-14 px-8 text-xl' } as const;

/**
 * The primary CTA, and only the primary CTA (DESIGN.md: glow is rare). Red tinted glass: the
 * WebGL layer paints the host's own background colour with light and a press swell. Before
 * it loads, or without WebGL, `glass-cta` is the finished look.
 */
export const GlassButton: React.FC<GlassButtonProps> = ({
  size = 'md', className = '', type = 'button', children, ...rest
}) => (
  <button
    type={type}
    data-glass-host=""
    className={[
      'relative isolate inline-flex items-center justify-center gap-2 rounded-full glass-cta',
      'font-black uppercase italic tracking-wider text-on-primary',
      'disabled:cursor-not-allowed disabled:opacity-40',
      SIZE[size],
      className,
    ].join(' ')}
    {...rest}
  >
    <GlassLayerSlot material="tinted" pull={false} disabled={rest.disabled} />
    <span className="relative z-20 inline-flex items-center gap-2">{children}</span>
  </button>
);

export default GlassButton;
