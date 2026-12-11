import React from 'react';
import { Modal, Chip, teamColor, withAlpha, NUMERIC } from '../ui/index.ts';
import { BANNER_TINT } from '../ui/tokens.ts';
import { EntityClass } from '../../types.ts';
import type { Constructor, Driver, PickSelection } from '../../types.ts';
import type { SubmitState } from '../PicksForm.tsx';

interface LineupReviewProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  picks: PickSelection;
  eventName: string;
  allDrivers: Driver[];
  allConstructors: Constructor[];
  getUsage: (id: string, type: 'teams' | 'drivers', entityClass: EntityClass) => number;
  getLimit: (entityClass: Constructor['class'], type: 'teams' | 'drivers') => number;
  /** Categories with nothing left to pick, so empty slots are expected rather than a mistake. */
  exhaustedLabels: string[];
  /**
   * Problems found by the confirm-time re-check — normally empty. It exists so a lineup that
   * went stale while this sheet was open (a class flipped, another tab saved) says so here
   * instead of closing silently.
   */
  validationIssues?: string[];
  submitState?: SubmitState;
  /** Why the last save failed; the draft is kept so confirming again is the retry. */
  submitError?: string | null;
}

interface LineRow {
  label: string;
  ids: (string | null)[];
  type: 'teams' | 'drivers';
  countsUsage: boolean;
  /** The budget this row spends against — the slot's class, not the entity's current one. */
  entityClass: EntityClass;
}

/**
 * The confirm step. Shows the whole lineup with the budget each pick will consume, so the
 * cost of a submission is visible before it is spent rather than discovered next race.
 */
export const LineupReview: React.FC<LineupReviewProps> = ({
  isOpen, onClose, onConfirm, picks, eventName, allDrivers, allConstructors,
  getUsage, getLimit, exhaustedLabels, validationIssues = [],
  submitState = 'idle', submitError = null,
}) => {
  const isSaving = submitState === 'saving' || submitState === 'slow';

  // Fastest Lap carries a class only to satisfy the row shape; `countsUsage: false` means it is
  // never read, because FL is drawn from the whole grid and spends no budget.
  const rows: LineRow[] = [
    { label: 'Class A Teams',   ids: picks.aTeams,        type: 'teams',   countsUsage: true,  entityClass: EntityClass.A },
    { label: 'Class B Team',    ids: [picks.bTeam],       type: 'teams',   countsUsage: true,  entityClass: EntityClass.B },
    { label: 'Class A Drivers', ids: picks.aDrivers,      type: 'drivers', countsUsage: true,  entityClass: EntityClass.A },
    { label: 'Class B Drivers', ids: picks.bDrivers,      type: 'drivers', countsUsage: true,  entityClass: EntityClass.B },
    { label: 'Fastest Lap',     ids: [picks.fastestLap],  type: 'drivers', countsUsage: false, entityClass: EntityClass.A },
  ];

  const nameFor = (id: string, type: 'teams' | 'drivers') =>
    (type === 'teams' ? allConstructors.find(c => c.id === id) : allDrivers.find(d => d.id === id))?.name ?? id;

  const emptyCount = rows
    .filter(r => r.countsUsage)
    .reduce((n, r) => n + r.ids.filter(id => !id).length, 0);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Review Lineup"
      size="md"
      footer={
        <>
          <button type="button" onClick={onClose}
            className="text-highlight-silver hover:text-pure-white font-bold py-2.5 px-4 rounded-lg text-sm transition-colors">
            Keep Editing
          </button>
          <button type="button" onClick={onConfirm} disabled={validationIssues.length > 0 || isSaving}
            aria-busy={isSaving}
            className="inline-flex items-center justify-center gap-2 bg-primary-red hover:opacity-90 text-on-primary font-bold py-2.5 px-6 rounded-lg text-sm shadow-lg shadow-primary-red/20 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none">
            {isSaving && (
              <span aria-hidden className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
            )}
            {isSaving
              ? 'Locking In…'
              : submitState === 'error'
                ? 'Try Again'
                : emptyCount > 0 ? 'Lock In Partial Lineup' : 'Lock In Picks'}
          </button>
        </>
      }
    >
      <p className="text-sm text-highlight-silver mb-4">
        Your lineup for the <span className="text-pure-white font-bold">{eventName}</span>. You can
        edit it until lights out.
      </p>

      <div className="space-y-3">
        {rows.map(row => (
          <div key={row.label}>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-[10px] uppercase tracking-wider text-highlight-silver font-bold">
                {row.label}
              </span>
              {!row.countsUsage && <Chip label="No usage cost" tone="neutral" size="xs" />}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {row.ids.map((id, i) => {
                if (!id) {
                  return (
                    <span key={i}
                      className="text-[11px] italic text-highlight-silver/50 border border-dashed border-pure-white/15 rounded-md px-2 py-1">
                      empty — scores 0
                    </span>
                  );
                }
                const entity = row.type === 'teams'
                  ? allConstructors.find(c => c.id === id)
                  : allDrivers.find(d => d.id === id);
                const color = teamColor(
                  row.type === 'teams' ? id : (entity as Driver | undefined)?.constructorId,
                  allConstructors
                );
                const used = getUsage(id, row.type, row.entityClass);
                const limit = getLimit(row.entityClass, row.type);

                return (
                  <span key={i}
                    style={color ? { borderColor: withAlpha(color, 0.5), backgroundColor: withAlpha(color, 0.12) } : undefined}
                    className="inline-flex items-center gap-2 rounded-md border border-pure-white/10 px-2.5 py-1.5">
                    <span className="text-xs font-bold text-pure-white">{nameFor(id, row.type)}</span>
                    {row.countsUsage && (
                      <span className={`text-[10px] text-highlight-silver/80 ${NUMERIC}`}>
                        {used} → {used + 1} / {limit}
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* The three callouts are alerts, not surfaces, so Open keeps them. A tone tint nested in glass is modelled
          in batch 5; until then the edge carries the tone. */}
      <div aria-live="polite">
        {submitState === 'slow' && (
          <p className="mt-4 text-xs text-highlight-silver">
            Still waiting for the server to confirm. Keep this screen open.
          </p>
        )}
        {submitState === 'error' && submitError && (
          <div className="mt-4 glass rounded-2xl p-3" style={{ borderColor: withAlpha(BANNER_TINT.danger, 0.5) }}>
            <p className="text-xs font-bold text-tone-danger">Your picks are not locked in.</p>
            <p className="mt-1 text-[11px] text-ghost-white/90">{submitError}</p>
          </div>
        )}
      </div>

      {validationIssues.length > 0 && (
        <div className="mt-4 glass rounded-2xl p-3" style={{ borderColor: withAlpha(BANNER_TINT.danger, 0.5) }}>
          <p className="text-xs font-bold text-tone-danger">This lineup can no longer be saved:</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {validationIssues.map((issue, i) => (
              <li key={i} className="text-[11px] text-ghost-white/90">{issue}</li>
            ))}
          </ul>
        </div>
      )}

      {emptyCount > 0 && (
        <div className="mt-4 glass rounded-2xl p-3" style={{ borderColor: withAlpha(BANNER_TINT.warning, 0.5) }}>
          <p className="text-xs font-bold text-tone-warning">
            {emptyCount} empty {emptyCount === 1 ? 'slot' : 'slots'} — {emptyCount === 1 ? 'it scores' : 'they score'} 0 points.
          </p>
          {exhaustedLabels.length > 0 && (
            <p className="text-[11px] text-tone-warning mt-1">
              You have used every available pick for: {exhaustedLabels.join(', ')}.
            </p>
          )}
        </div>
      )}
    </Modal>
  );
};
