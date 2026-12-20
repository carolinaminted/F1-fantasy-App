import React from 'react';
import { useWatermarkRank } from '../../contexts/WatermarkContext.tsx';

/**
 * What the glass refracts. Mounted once, fixed, behind the app. Soft orbs alone are not enough:
 * blurring a blur looks the same at any strength, so Clear and Frosted read the same. The small
 * glowing dots and the outlined numbers are what make the glass visible. The numbers are the
 * member's position, while the season is active, over the current year. No circuit line: it was
 * tried in the GLASS-01 spike and distracted from scrolling. Transform-only motion
 * (composited); base.css's reduced-motion rule stills it.
 */
// [colour, size px, top, left, desktop only]. Desktop has the room, so it gets twelve more.
// New dots go at the end: each dot's drift is offset by its index.
const DOTS: [string, number, string, string, boolean?][] = [
  ['#DA291C', 14, '18%', '22%'], ['var(--color-category-quali)', 10, '52%', '58%'],
  ['var(--color-category-fl)', 12, '70%', '30%'], ['var(--color-category-sprint)', 8, '84%', '80%'],
  ['#DA291C', 9, '90%', '12%'], ['var(--color-category-quali)', 7, '12%', '48%'],
  ['var(--color-category-sprint)', 9, '36%', '10%'], ['var(--color-category-fl)', 11, '6%', '80%'],
  ['#DA291C', 12, '26%', '90%', true], ['var(--color-category-fl)', 9, '76%', '50%', true],
  ['var(--color-category-sprint)', 11, '46%', '34%', true], ['var(--color-category-quali)', 13, '86%', '62%', true],
  ['var(--color-category-fl)', 8, '34%', '70%', true], ['#DA291C', 6, '62%', '88%', true],
  ['var(--color-category-quali)', 10, '8%', '66%', true], ['var(--color-category-sprint)', 8, '58%', '8%', true],
  ['#DA291C', 7, '94%', '40%', true],
  ['var(--color-category-sprint)', 9, '42%', '84%'], ['#DA291C', 8, '64%', '64%'],
  ['var(--color-category-fl)', 8, '28%', '42%', true], ['var(--color-category-quali)', 10, '76%', '16%', true],
  ['var(--color-category-sprint)', 9, '4%', '30%', true],
];

export const LightField: React.FC = () => {
  const rank = useWatermarkRank();
  return (
  <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-carbon-black">{/* glass:solid: the canvas the light paints on */}
    <span className="light-orb light-orb-red" />
    <span className="light-orb light-orb-blue" />
    <span className="light-orb light-orb-purple" />
    <span className="light-orb light-orb-yellow" />
    <span className="light-orb light-orb-red2 light-wide" />
    <span className="light-orb light-orb-blue2 light-wide" />
    <span className="light-orb light-orb-purple2 light-wide" />
    {DOTS.map(([c, s, top, left, wide], i) => (
      <span
        key={i}
        className={wide ? 'light-dot light-wide' : 'light-dot'}
        style={{ '--c': c, '--s': `${s}px`, top, left, animationDelay: `${-i * 2}s` } as React.CSSProperties}
      />
    ))}
    {/* The numbers' outline. -webkit-text-stroke traces every contour, and Exo 2 is a variable font
        whose glyphs overlap themselves (the 6's loop shows a seam), so trace the filled glyph's edge
        instead: dilate it 2px and cut the glyph out. The colour is the text's own (glass.css). */}
    <svg width="0" height="0" className="absolute">
      <filter id="light-watermark-outline">
        <feComponentTransfer in="SourceAlpha" result="solid"><feFuncA type="linear" slope="100" /></feComponentTransfer>
        <feMorphology in="SourceGraphic" operator="dilate" radius="2" result="grown" />
        <feComposite in="grown" in2="solid" operator="out" />
      </filter>
    </svg>
    <span className="light-watermark">
      {rank !== undefined && <span>{String(rank).padStart(2, '0')}</span>}
      <span className="light-watermark-year">{new Date().getFullYear()}</span>
    </span>
  </div>
  );
};

export default LightField;
