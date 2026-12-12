import React from 'react';
import { Meter } from '../ui/Meter.tsx';
import { withAlpha, NUMERIC } from '../ui/tokens.ts';

interface SlotCardProps {
  /** Display name of the selected entity, or null for an empty slot. */
  name?: string | null;
  /** Constructor name under a driver, or class under a team. */
  subtitle?: string | null;
  /** Team brand color. Drives the whole filled treatment. */
  color?: string;
  placeholder: string;
  used?: number;
  limit?: number;
  onClick?: () => void;
  onClear?: () => void;
  disabled?: boolean;
  /** Read-only lineups (locked, past, cancelled) render the same card without affordances. */
  readOnly?: boolean;
  /** 'row' fits the name, team and budget on one line, for the drivers lists in the class sections. */
  layout?: 'card' | 'row';
}

/**
 * One pick slot. Filled slots are a solid, team-colored card rather than a dropdown value,
 * so a completed lineup reads as a board at a glance.
 */
export const SlotCard: React.FC<SlotCardProps> = ({
  name, subtitle, color, placeholder, used, limit, onClick, onClear, disabled, readOnly, layout = 'card',
}) => {
  const filled = !!name;
  const interactive = !disabled && !readOnly;
  const row = layout === 'row';
  const hasBudget = used !== undefined && limit !== undefined;
  const left = hasBudget ? (
    <div className={`text-[10px] ${NUMERIC} ${limit - used <= 0 ? 'text-tone-danger font-bold' : 'text-highlight-silver'} ${row ? 'whitespace-nowrap' : 'mt-1'}`}>
      {Math.max(0, limit - used)} left
    </div>
  ) : null;

  const style: React.CSSProperties = filled && color
    ? {
        borderColor: withAlpha(color, 0.65),
        backgroundColor: withAlpha(color, 0.14),
        // The team bar. An inline shadow replaces the pill's own, so it restates the material's layers, rim first:
        // in v2 the rim is drawn as a shadow.
        boxShadow: `var(--g-rim-inset, 0 0 #0000), inset 3px 0 0 0 ${color}, inset 0 1px 0 var(--g-spec)`,
      }
    : filled
      ? {}
      // An empty slot keeps its dashed rim: without it, a clear pill on a light glass card vanishes.
      : { borderStyle: 'dashed', borderColor: 'color-mix(in srgb, var(--color-pure-white) 25%, transparent)' };

  return (
    <div className="relative group">
      <button
        type="button"
        onClick={interactive ? onClick : undefined}
        disabled={!interactive}
        style={style}
        className={[
          // A fixed radius, half a card's one-line height: a one-line slot is still a pill, and a slot whose
          // name wraps becomes a rounded card, not a circle.
          'w-full glass-pill rounded-[2.25rem] text-left transition-all duration-200',
          row ? 'min-h-[3.25rem] pl-5 pr-4 py-2' : 'min-h-[4.5rem] px-6 py-2.5',
          interactive ? 'glass-interactive' : 'cursor-default',
          disabled && !readOnly ? 'opacity-50' : '',
        ].filter(Boolean).join(' ')}
      >
        {filled && row ? (
          <div className="flex items-center gap-3 pr-7">
            <div className="min-w-0 flex-1 flex items-baseline gap-2">
              <span className="font-bold text-sm md:text-base text-pure-white truncate">{name}</span>
              {subtitle && (
                <span className="text-[10px] uppercase tracking-wider text-highlight-silver truncate shrink-[2]">{subtitle}</span>
              )}
            </div>
            {hasBudget && (
              <div className="flex items-center gap-2 shrink-0">
                <Meter value={used} max={limit} color={color} size="sm" className="w-10 sm:w-16" />
                {left}
              </div>
            )}
          </div>
        ) : filled ? (
          <>
            <div className="font-bold text-sm md:text-base text-pure-white leading-tight pr-5">{name}</div>
            {subtitle && (
              <div className="text-[10px] uppercase tracking-wider text-highlight-silver mt-0.5 truncate">
                {subtitle}
              </div>
            )}
            {hasBudget && (
              <>
                {/* Same budget read-out as the option sheet, so a pick looks the same
                    before and after it lands in a slot. */}
                <Meter value={used} max={limit} color={color} size="sm" className="mt-2" />
                {left}
              </>
            )}
          </>
        ) : (
          <div className={`h-full flex items-center justify-center ${row ? 'min-h-[2.25rem]' : 'min-h-[3rem]'}`}>
            <span className="text-sm font-bold uppercase tracking-wider text-highlight-silver">
              {placeholder}
            </span>
          </div>
        )}
      </button>

      {filled && interactive && onClear && (
        <button
          type="button"
          onClick={onClear}
          aria-label={`Clear ${name}`}
          className={`absolute ${row ? 'top-1/2 -translate-y-1/2 right-3' : 'top-3 right-4'} w-6 h-6 rounded-full flex items-center justify-center text-highlight-silver/70 hover:text-pure-white transition-colors`}
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  );
};
