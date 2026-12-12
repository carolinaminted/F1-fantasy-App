import React from 'react';
import { Tile } from './Tile.tsx';
import { TILE_INTERACTIVE, standingsRow } from './tokens.ts';

const PADDING = { sm: 'p-3', md: 'p-4 md:p-5' } as const;

/**
 * A card in a ranked set. The podium and your own card are lifted glass, as their rows are in a
 * standings list; every other card is a plain Tile, which Open hides. Pass place 0 where the rank
 * is no podium (the P22 wall).
 */
export const RankedTile: React.FC<{
  place: number;
  isYou: boolean;
  padding: keyof typeof PADDING;
  onClick?: () => void;
  children: React.ReactNode;
}> = ({ place, isYou, padding, onClick, children }) => {
  const { lit, style } = standingsRow(place, isYou);
  if (!lit) return <Tile padding={padding} onClick={onClick}>{children}</Tile>;
  return (
    <div onClick={onClick} style={style}
      className={['rounded-3xl glass-dense', PADDING[padding], onClick ? TILE_INTERACTIVE : ''].filter(Boolean).join(' ')}>
      {children}
    </div>
  );
};
