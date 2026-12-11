import React, { useState } from 'react';
import { Tile, SectionHeader, Chip, EmptyState, CATEGORY_THEME, NUMERIC, withAlpha, type Category } from '../ui/index.ts';
import { BANNER_TINT } from '../ui/tokens.ts';
import { ChevronDownIcon } from '../icons/ChevronDownIcon.tsx';
import { CheckeredFlagIcon } from '../icons/CheckeredFlagIcon.tsx';
import { SprintIcon } from '../icons/SprintIcon.tsx';
import { PolePositionIcon } from '../icons/PolePositionIcon.tsx';
import { FastestLapIcon } from '../icons/FastestLapIcon.tsx';
import { PicksIcon } from '../icons/PicksIcon.tsx';
import { HistoryIcon } from '../icons/HistoryIcon.tsx';
import { PenaltyManager } from './PenaltyManager.tsx';
import { LockIcon } from '../icons/LockIcon.tsx';
import { pickSubmittedAt, formatLeagueDateTime, parseLeagueDate } from '../../utils/dateUtils.ts';
import { classifyEvent, type EventStatus } from '../../utils/eventStatus.ts';
import { calculatePointsForEvent } from '../../services/scoringService.ts';
import { useSeason } from '../../contexts/SeasonContext.tsx';
import type { Event, PickSelection, RaceResults, PointsSystem, Driver } from '../../types.ts';

export type EventCategory = 'gp' | 'sprint' | 'quali' | 'fl' | 'sprintQuali';

interface HistoryListProps {
  events: Event[];
  seasonPicks: { [eventId: string]: PickSelection };
  raceResults: RaceResults;
  pointsSystem: PointsSystem;
  allDrivers: Driver[];
  getEntityName: (id: string | null) => string;
  onDetailClick: (eventId: string, category: EventCategory) => void;
  onUpdatePenalty?: (eventId: string, penalty: number, reason: string) => Promise<void>;
  isPublicView: boolean;
  cancelledEventIds: Set<string>;
  /** When the member's account was created; races that locked before it never count as missed. */
  joinedAt: Date | null;
}

const lockTime = (event: Event) => parseLeagueDate(event.lockAtUtc)?.getTime() ?? null;

/** What the right-hand side of a row says instead of a score, for every state but `completed`. */
const STATUS_LABEL: Record<Exclude<EventStatus, 'completed'>, string> = {
  upcoming: 'Not yet raced',
  unscored: 'Results pending',
  cancelled: 'Cancelled',
};

const PointChip: React.FC<{
  icon: React.FC<React.SVGProps<SVGSVGElement>>;
  label: string;
  points: number;
  category: Category;
  onClick: () => void;
}> = ({ icon: Icon, label, points, category, onClick }) => (
  <button
    onClick={onClick}
    className="flex w-28 flex-col items-center justify-center rounded-xl glass-pill p-2"
  >
    <Icon className={`mb-1 h-5 w-5 ${CATEGORY_THEME[category].text}`} />
    <span className="text-[10px] uppercase tracking-wider text-highlight-silver">{label}</span>
    <span className={`text-lg font-black text-pure-white ${NUMERIC}`}>{points}</span>
  </button>
);

/**
 * Picks & points, event by event. Every figure comes from `calculatePointsForEvent` on the
 * picks and results already in memory, exactly as before the Gate 12 restyle; the penalty
 * stamp became a Chip and the category chips finally wear the category colors.
 */
export const HistoryList: React.FC<HistoryListProps> = ({
  events, seasonPicks, raceResults, pointsSystem, allDrivers,
  getEntityName, onDetailClick, onUpdatePenalty, isPublicView, cancelledEventIds, joinedAt,
}) => {
  const { seasonId } = useSeason();
  const [expandedEvent, setExpandedEvent] = useState<string | null>(null);
  const now = Date.now();

  // public_users carries no createdAt, so another member's profile falls back to their first
  // submitted race: nothing before it can be told apart from "had not joined yet".
  const firstPickLock = events
    .filter(event => seasonPicks[event.id])
    .map(lockTime)
    .filter((t): t is number => t !== null)
    .reduce<number | null>((min, t) => (min === null || t < min ? t : min), null);
  const cutoff = joinedAt?.getTime() ?? firstPickLock;

  const isMissed = (event: Event) => {
    const lock = lockTime(event);
    return !seasonPicks[event.id] && !cancelledEventIds.has(event.id)
      && lock !== null && lock <= now && cutoff !== null && lock >= cutoff;
  };
  const hasHistory = events.some(event => seasonPicks[event.id] || isMissed(event));

  return (
    <div>
      <SectionHeader
        title="Picks & Points History"
        subtitle="Every submitted lineup, race by race"
        icon={HistoryIcon}
      />

      {!hasHistory && (
        <Tile padding="none">
          <EmptyState
            icon={PicksIcon}
            title="No History Yet"
            description={`Your Grand Prix picks and scoring results will appear here once you submit your first entry for the ${seasonId} season.`}
          />
        </Tile>
      )}

      <div className="space-y-2">
        {events.map(event => {
          const picks = seasonPicks[event.id];
          const results = raceResults[event.id];

          if (!picks) {
            if (!isMissed(event)) return null;
            return (
              <Tile key={event.id} padding="none" className="overflow-hidden">
                <div className="flex w-full items-center justify-between px-4 py-4">
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-bold text-highlight-silver">
                      R{event.round}: {event.name}
                    </h3>
                    <p className="text-xs text-highlight-silver">{event.country}</p>
                  </div>
                  <Chip label="Picks not submitted" tone="neutral" />
                </div>
              </Tile>
            );
          }

          const status = classifyEvent(event, { raceResults, cancelledEventIds, now });
          const eventPoints = results
            ? calculatePointsForEvent(picks, results, pointsSystem, allDrivers)
            : { totalPoints: 0, grandPrixPoints: 0, sprintPoints: 0, gpQualifyingPoints: 0, sprintQualifyingPoints: 0, fastestLapPoints: 0, penaltyPoints: 0 };
          const isExpanded = expandedEvent === event.id;
          const hasPenalty = (picks.penalty || 0) > 0;
          const submittedAt = pickSubmittedAt(picks);
          const rawPoints = eventPoints.totalPoints + (eventPoints.penaltyPoints || 0);

          return (
            <Tile key={event.id} padding="none" className="overflow-hidden">
              <button
                className="flex w-full items-center justify-between px-4 py-4 text-left"
                onClick={() => setExpandedEvent(prev => (prev === event.id ? null : event.id))}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-base font-bold text-pure-white">
                      R{event.round}: {event.name}
                    </h3>
                    {hasPenalty && (
                      <Chip
                        label={`Penalty −${((picks.penalty || 0) * 100).toFixed(0)}%`}
                        tone="danger" size="xs"
                      />
                    )}
                  </div>
                  <p className="text-xs text-highlight-silver">{event.country}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  {status === 'completed' ? (
                    <div className="text-right">
                      <span className={`block text-xl font-black text-pure-white ${NUMERIC}`}>
                        {eventPoints.totalPoints}
                        <span className="ml-1 text-[10px] font-bold uppercase text-highlight-silver">pts</span>
                      </span>
                      {hasPenalty && <span className="block text-[10px] font-bold text-tone-danger">Adjusted</span>}
                    </div>
                  ) : (
                    <Chip label={STATUS_LABEL[status]} tone={status === 'unscored' ? 'warning' : 'neutral'} />
                  )}
                  <ChevronDownIcon className={`w-5 h-5 text-highlight-silver transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                </div>
              </button>

              {isExpanded && (
                <div className="border-t border-pure-white/10 p-4 text-sm">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <h4 className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-highlight-silver">Teams</h4>
                      <p className="text-ghost-white">A: {getEntityName(picks.aTeams[0])}, {getEntityName(picks.aTeams[1])}</p>
                      <p className="text-ghost-white">B: {getEntityName(picks.bTeam)}</p>
                    </div>
                    <div>
                      <h4 className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-highlight-silver">Drivers</h4>
                      <p className="text-ghost-white">A: {getEntityName(picks.aDrivers[0])}, {getEntityName(picks.aDrivers[1])}, {getEntityName(picks.aDrivers[2])}</p>
                      <p className="text-ghost-white">B: {getEntityName(picks.bDrivers[0])}, {getEntityName(picks.bDrivers[1])}</p>
                    </div>
                    <div className="md:col-span-2">
                      <h4 className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-highlight-silver">Fastest Lap</h4>
                      <p className="text-ghost-white">{getEntityName(picks.fastestLap)}</p>
                    </div>
                  </div>

                  {!isPublicView && (submittedAt || onUpdatePenalty) && (
                    <div className="mt-4">
                      {submittedAt
                        ? <Chip tone="success" icon={LockIcon} className="tabular-nums"
                            label={`Submitted ${formatLeagueDateTime(submittedAt)}`} />
                        : <Chip tone="neutral" label="Submitted before timestamps were recorded" />}
                    </div>
                  )}

                  {status === 'completed' && results && (
                    <div className="mt-4 border-t border-pure-white/10 pt-4">
                      <div className="flex flex-wrap justify-center gap-3">
                        <PointChip icon={CheckeredFlagIcon} label="GP Finish" category="gp"
                          points={eventPoints.grandPrixPoints}
                          onClick={() => onDetailClick(event.id, 'gp')} />
                        {event.hasSprint && (
                          <PointChip icon={SprintIcon} label="Sprint" category="sprint"
                            points={eventPoints.sprintPoints}
                            onClick={() => onDetailClick(event.id, 'sprint')} />
                        )}
                        <PointChip icon={PolePositionIcon} label="Quali" category="quali"
                          points={eventPoints.gpQualifyingPoints}
                          onClick={() => onDetailClick(event.id, 'quali')} />
                        {event.hasSprint && results.sprintQualifying && (
                          <PointChip icon={SprintIcon} label="Sprint Quali" category="sprint"
                            points={eventPoints.sprintQualifyingPoints}
                            onClick={() => onDetailClick(event.id, 'sprintQuali')} />
                        )}
                        <PointChip icon={FastestLapIcon} label="Fastest Lap" category="fl"
                          points={eventPoints.fastestLapPoints}
                          onClick={() => onDetailClick(event.id, 'fl')} />
                      </div>

                      {hasPenalty && (
                        // An alert, as the lineup review's: the tone is its edge, not a tint (batch 5 models a nested tint).
                        <div className="mt-4 glass rounded-2xl p-3 text-center" style={{ borderColor: withAlpha(BANNER_TINT.danger, 0.5) }}>
                          <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-highlight-silver">Score Adjustment</p>
                          <div className={`flex items-center justify-center gap-2 text-sm ${NUMERIC}`}>
                            <span className="text-ghost-white">{rawPoints} raw</span>
                            <span className="text-highlight-silver">−</span>
                            <span className="font-bold text-tone-danger">{eventPoints.penaltyPoints} penalty</span>
                            <span className="text-highlight-silver">=</span>
                            <span className="font-bold text-pure-white">{eventPoints.totalPoints} pts</span>
                          </div>
                          {picks.penaltyReason && (
                            <p className="mt-1 text-xs italic text-tone-danger">"{picks.penaltyReason}"</p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {onUpdatePenalty && !isPublicView && (
                    <PenaltyManager
                      eventId={event.id}
                      currentPenalty={picks.penalty || 0}
                      currentReason={picks.penaltyReason}
                      onSave={onUpdatePenalty}
                    />
                  )}
                </div>
              )}
            </Tile>
          );
        })}
      </div>
    </div>
  );
};
