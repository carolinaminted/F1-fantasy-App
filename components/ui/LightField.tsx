import React from 'react';

/**
 * What the glass refracts. Mounted once, fixed, behind the app. Soft orbs alone are not enough:
 * blurring a blur looks the same at any strength, so Clear and Frosted read the same. The small
 * glowing dots and the outlined number are what make the glass visible. No circuit line: it was
 * tried in the GLASS-01 spike and distracted from scrolling. Transform-only motion
 * (composited); base.css's reduced-motion rule stills it.
 */
// [colour, size px, top, left, desktop only]. Desktop has the room, so it gets six more.
const DOTS: [string, number, string, string, boolean?][] = [
  ['#DA291C', 14, '18%', '22%'], ['var(--color-category-quali)', 10, '52%', '58%'],
  ['var(--color-category-fl)', 12, '70%', '30%'], ['var(--color-category-sprint)', 8, '84%', '80%'],
  ['#DA291C', 9, '90%', '12%'], ['var(--color-category-quali)', 7, '12%', '48%'],
  ['#DA291C', 12, '26%', '90%', true], ['var(--color-category-fl)', 9, '76%', '50%', true],
  ['var(--color-category-sprint)', 11, '46%', '34%', true], ['var(--color-category-quali)', 13, '86%', '62%', true],
  ['var(--color-category-fl)', 8, '34%', '70%', true], ['#DA291C', 6, '62%', '88%', true],
];

export const LightField: React.FC = () => (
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
    <span className="light-watermark">01</span>
  </div>
);

export default LightField;
