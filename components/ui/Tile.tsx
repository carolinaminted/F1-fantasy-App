import React from 'react';
import { GlassLayerSlot } from '../liquid-glass/lazy.tsx';
import { useTheme } from '../../contexts/ThemeContext.tsx';
import { useGlassV2 } from './PageShell.tsx';
import { TILE_BASE, TILE_INTERACTIVE, CATEGORY_THEME, GLOW_SHADOW, withAlpha, type Category } from './tokens.ts';
import { LENS_TINT, LENS_OPTICS, lensMode, supportsHas } from './lens.ts';

interface TileProps {
  children: React.ReactNode;
  /** Category accent, or a raw hex for team-linked tiles. */
  accent?: Category | string;
  /** Draws the accent as a left edge rather than tinting the whole border. */
  accentEdge?: boolean;
  onClick?: () => void;
  /** Reserved for the primary CTA, the live countdown, and the champion row. Nowhere else. */
  glow?: boolean;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  /** Bend the backdrop through this tile (WebGL), over the Crystal look. Only inside a v2 page. */
  lens?: boolean;
}

const PADDING = { none: '', sm: 'p-3', md: 'p-4 md:p-5', lg: 'p-6 md:p-8' } as const;

// Support cannot change while the page is open, so it is read once.
const HAS_SELECTOR = supportsHas(typeof CSS === 'undefined' ? undefined : CSS);

// Its own component so that only lens tiles subscribe to the theme. In Open there is no tile to bend through.
const TileLens: React.FC = () => {
  const { glass } = useTheme();
  if (glass === 'open') return null;
  return <GlassLayerSlot tint={LENS_TINT} optics={LENS_OPTICS} blur={5} swell={false} pull={false} live
    slack={{ y: 256 }} disabled={glass === 'frosted'} />;
};

export const Tile: React.FC<TileProps> = ({
  children, accent, accentEdge, onClick, glow, className = '', padding = 'md', lens,
}) => {
  const mode = lensMode(lens, useGlassV2(), HAS_SELECTOR);
  const isHex = typeof accent === 'string' && accent.startsWith('#');
  const category = !isHex && accent ? CATEGORY_THEME[accent as Category] : undefined;

  const style: React.CSSProperties = {};
  if (isHex && accent) {
    if (accentEdge) style.borderLeftColor = accent;
    else {
      style.borderColor = withAlpha(accent, 0.5);
      style.backgroundColor = withAlpha(accent, 0.08);
    }
  } else if (category) {
    // Painted inline for the same reason team hexes are: a class here only ties with the base
    // border and loses or wins on Tailwind's emit order.
    style.borderColor = accentEdge
      ? category.css
      : `color-mix(in srgb, ${category.css} 50%, transparent)`;
  }
  if (glow) style.boxShadow = GLOW_SHADOW;

  return (
    <div
      onClick={onClick}
      style={style}
      data-glass-host={mode === 'bend' ? '' : undefined}
      className={[
        TILE_BASE,
        PADDING[padding],
        onClick ? TILE_INTERACTIVE : '',
        accentEdge ? 'border-l-4' : '',
        mode !== 'off' ? 'relative isolate glass-crystal' : '',
        className,
      ].filter(Boolean).join(' ')}
    >
      {mode === 'bend' && <TileLens />}
      {/* The layer's canvas sits above the host's background; content has to sit above the canvas. */}
      {mode !== 'off' ? <div className="relative z-20">{children}</div> : children}
    </div>
  );
};
