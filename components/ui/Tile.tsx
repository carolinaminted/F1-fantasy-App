import React from 'react';
import { GlassLayerSlot } from '../liquid-glass/lazy.tsx';
import { useTheme } from '../../contexts/ThemeContext.tsx';
import { TILE_BASE, TILE_INTERACTIVE, CATEGORY_THEME, withAlpha, type Category } from './tokens.ts';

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
  /** Bend the backdrop through this tile (WebGL), over the Crystal look. Clear glass only. */
  lens?: boolean;
}

const PADDING = { none: '', sm: 'p-3', md: 'p-4 md:p-5', lg: 'p-6 md:p-8' } as const;

// Once the engine is ready it replaces the CSS tint with its own, drawn over an unblurred picture of
// the page. In light that is too thin to hold the muted ink at 4.5:1 over the orbs' peaks, so light
// glass takes a denser tint; dark keeps 0.18. Hoisted: `optics` is a dependency of the layer's redraw.
const LENS_TINT = 0.36;
const LENS_OPTICS = { dark: { tint: 0.18 } };

// Its own component so that only lens tiles subscribe to the theme.
const TileLens: React.FC = () => {
  const { glass } = useTheme();
  return <GlassLayerSlot tint={LENS_TINT} optics={LENS_OPTICS} blur={5} swell={false} pull={false} live
    slack={{ y: 256 }} disabled={glass === 'frosted'} />;
};

export const Tile: React.FC<TileProps> = ({
  children, accent, accentEdge, onClick, glow, className = '', padding = 'md', lens,
}) => {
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
  // Inline for the same reason as the accent borders: a shadow class would replace the material's
  // whole box-shadow, rim included, and only win or lose on Tailwind's emit order. --g-glow is set
  // only inside the v2 trial; elsewhere this is the material's own shadow, as the old class lost to it.
  if (glow) {
    style.boxShadow = 'var(--g-rim-inset, 0 0 #0000), var(--g-crystal, 0 0 #0000), inset 0 1px 0 var(--g-spec), var(--g-glow, var(--g-lift))';
  }

  return (
    <div
      onClick={onClick}
      style={style}
      data-glass-host={lens ? '' : undefined}
      className={[
        TILE_BASE,
        PADDING[padding],
        onClick ? TILE_INTERACTIVE : '',
        accentEdge ? 'border-l-4' : '',
        lens ? 'relative isolate glass-crystal' : '',
        className,
      ].filter(Boolean).join(' ')}
    >
      {lens && <TileLens />}
      {/* The layer's canvas sits above the host's background; content has to sit above the canvas. */}
      {lens ? <div className="relative z-20">{children}</div> : children}
    </div>
  );
};
