import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { User, PickSelection, RaceResults, EntityClass, PointsSystem, Driver, Constructor, Event, LeaderboardCache } from '../types.ts';
import { rankInCategory } from '../utils/categoryRank.ts';
import useFantasyData from '../hooks/useFantasyData.ts';
import { getPublicProfileRank } from '../services/firestoreService.ts';
import {
  PageHeader, PageShell, Tile, StatTile, SectionHeader, Modal, SegmentedControl, teamColor, type Category, type Segment,
} from './ui/index.ts';
import { CheckeredFlagIcon } from './icons/CheckeredFlagIcon.tsx';
import { SprintIcon } from './icons/SprintIcon.tsx';
import { PolePositionIcon } from './icons/PolePositionIcon.tsx';
import { FastestLapIcon } from './icons/FastestLapIcon.tsx';
import { ProfileIcon } from './icons/ProfileIcon.tsx';
import { LeaderboardIcon } from './icons/LeaderboardIcon.tsx';
import { F1CarIcon } from './icons/F1CarIcon.tsx';
import { TrophyIcon } from './icons/TrophyIcon.tsx';
import { ProfileDetails } from './profile/ProfileDetails.tsx';
import { PerformanceSection } from './profile/PerformanceSection.tsx';
import { UsageSection } from './profile/UsageSection.tsx';
import { AppearanceSettings } from './profile/AppearanceSettings.tsx';
import { HistoryList, type EventCategory } from './profile/HistoryList.tsx';
import { firestoreTimestampToDate } from '../utils/dateUtils.ts';
import { teamSessionPoints, driverSessionPoints, categoryPoints, type SessionPoints } from '../services/scoringService.ts';
import type { Page } from '../App.tsx';

interface ProfilePageProps {
  user: User;
  seasonPicks: { [eventId: string]: PickSelection };
  raceResults: RaceResults;
  pointsSystem: PointsSystem;
  allDrivers: Driver[];
  allConstructors: Constructor[];
  setActivePage?: (page: Page, params?: { eventId?: string; search?: string }) => void;
  /** Populated once Standings has been visited; without it the tiles show points alone. */
  leaderboardCache?: LeaderboardCache | null;
  /** If present, enables the admin penalty controls inside the history rows. */
  onUpdatePenalty?: (eventId: string, penalty: number, reason: string) => Promise<void>;
  events: Event[];
  isPublicView?: boolean;
  cancelledEventIds: Set<string>;
}

interface ModalData {
  title: string;
  content: React.ReactNode;
}

// The detail modals read per-entity points from the scoring service, so they score each race with
// its own snapshots exactly as the totals do (they used to use the current lineup and points system).
const SESSION_KEY = { gp: 'gp', sprint: 'sprint', quali: 'gpQuali', sprintQuali: 'sprintQuali' } as const satisfies Record<string, keyof SessionPoints>;

/**
 * The Profile surface, rebuilt on the kit in Gate 12.
 *
 * Three callers share this component and their contracts are unchanged: App renders the
 * member's own profile, LeaderboardPage renders it as a public view inside a modal, and
 * AdminUserProfileView renders it with `onUpdatePenalty` to unlock the penalty controls.
 * Every write path — profile update, password reset, penalty save — moved verbatim into
 * `components/profile/`; this file is layout and the read-only detail modals.
 */
type ProfileTab = 'profile' | 'scoring' | 'selections' | 'history' | 'performance';
const PROFILE_TABS: Segment<ProfileTab>[] = [
  { value: 'profile', label: 'Profile' },
  { value: 'scoring', label: 'Scoring' },
  { value: 'selections', label: 'Selections' },
  { value: 'history', label: 'Race Picks' },
  { value: 'performance', label: 'Performance' },
];
const isProfileTab = (v: string | null): v is ProfileTab =>
  v === 'profile' || v === 'scoring' || v === 'selections' || v === 'history' || v === 'performance';

const ProfilePage: React.FC<ProfilePageProps> = ({
  user, seasonPicks, raceResults, pointsSystem, allDrivers, allConstructors,
  setActivePage, onUpdatePenalty, events, isPublicView = false, cancelledEventIds, leaderboardCache,
}) => {
  const { scoreRollup, selectionYield, getUsageMap, getLimit } = useFantasyData(
    seasonPicks, raceResults, pointsSystem, allDrivers, allConstructors, cancelledEventIds
  );
  const [modalData, setModalData] = useState<ModalData | null>(null);
  const [globalRank, setGlobalRank] = useState<number | null>(null);
  // Your own profile keeps its tab in the URL (/profile?tab=scoring), as Race does with ?view=. The
  // Standings inspection modal and the admin member view hold it locally: their URL belongs to the host.
  const ownPage = !!setActivePage && !isPublicView;
  const [searchParams, setSearchParams] = useSearchParams();
  const [localTab, setLocalTab] = useState<ProfileTab>('profile');
  const rawTab = searchParams.get('tab');
  const tab: ProfileTab = ownPage ? (isProfileTab(rawTab) ? rawTab : 'profile') : localTab;
  const setTab = (next: ProfileTab) => {
    if (!ownPage) { setLocalTab(next); return; }
    const params = new URLSearchParams(searchParams);
    params.set('tab', next);
    setSearchParams(params, { replace: true });
  };

  // Championship rank is league-wide ordering authored by the recalculateEntireLeague
  // Cloud Function. It is NOT computed client-side.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const rank = await getPublicProfileRank(user.id);
      if (!cancelled) setGlobalRank(rank);
    })();
    return () => { cancelled = true; };
  }, [user.id]);

  const getEntityName = (id: string | null): string => {
    if (!id) return 'N/A';
    return allDrivers.find(d => d.id === id)?.name
        ?? allConstructors.find(c => c.id === id)?.name
        ?? 'Unknown';
  };

  /* ------------------------------------------------- read-only detail modals */

  /**
   * Rank is the reader's own standing, and Insights describes the reader — so both only apply
   * when this is your profile. Viewed as an admin or in public view, the tiles keep the
   * per-race modal, which is about the member on screen.
   */
  const showsOwnStanding = !isPublicView && !!setActivePage;
  // The public view is the Standings inspection modal, and a modal never bends: the budget is per page.
  const statLens = !isPublicView;
  // Matches breakdown.quali, which is what the league ranks on.
  const qualifyingPoints = scoreRollup.gpQualifyingPoints + scoreRollup.sprintQualifyingPoints;
  const standingFor = (category: Category) =>
    showsOwnStanding ? rankInCategory(leaderboardCache?.users ?? [], user.id, category) : null;

  const handleCategoryClick = (category: Category) => {
    if (showsOwnStanding) {
      setActivePage!('leaderboard', { search: `view=insights&cat=${category}` });
      return;
    }
    handleScoringDetailClick(category);
  };

  const handleScoringDetailClick = (category: Category) => {
    let title = '';
    const detailsContent: React.ReactNode[] = [];
    const relevantEvents = events.filter(
      e => seasonPicks[e.id] && raceResults[e.id] && !cancelledEventIds.has(e.id)
    );

    if (relevantEvents.length === 0) {
      detailsContent.push(
        <p key="no-picks" className="text-center text-highlight-silver">
          No picks submitted for completed events yet.
        </p>
      );
    } else {
      relevantEvents.forEach(event => {
        const picks = seasonPicks[event.id];
        const results = raceResults[event.id];
        const eventEntries: React.ReactNode[] = [];
        let pointSource: (string | null)[] | undefined;

        switch (category) {
          case 'gp':
            title = 'Grand Prix Points Breakdown';
            pointSource = results.grandPrixFinish;
            break;
          case 'sprint':
            title = 'Sprint Race Points Breakdown';
            pointSource = results.sprintFinish;
            if (!event.hasSprint) return;
            break;
          case 'quali':
            title = 'Qualifying Points Breakdown';
            pointSource = results.gpQualifying ?? results.sprintQualifying;
            break;
          case 'fl':
            title = 'Fastest Lap Points Breakdown';
            break;
        }

        if (category === 'fl') {
          if (picks.fastestLap) {
            const points = picks.fastestLap === results.fastestLap ? pointsSystem.fastestLap : 0;
            eventEntries.push(
              <li key="fl">{getEntityName(picks.fastestLap)}: <span className="font-semibold">{points} pts</span></li>
            );
          }
        } else if (pointSource) {
          const teamScores = teamSessionPoints(results, pointsSystem, allDrivers);
          const allPickedTeams = [...(picks.aTeams || []), picks.bTeam].filter(Boolean) as string[];
          const allPickedDrivers = [...(picks.aDrivers || []), ...(picks.bDrivers || [])].filter(Boolean) as string[];

          allPickedTeams.forEach(teamId => {
            const teamPoints = categoryPoints(teamScores[teamId], category);
            eventEntries.push(
              <li key={`team-${teamId}`}>{getEntityName(teamId)}: <span className="font-semibold">{teamPoints} pts</span></li>
            );
          });

          allPickedDrivers.forEach(driverId => {
            const driverPoints = categoryPoints(driverSessionPoints(driverId, results, pointsSystem), category);
            eventEntries.push(
              <li key={`driver-${driverId}`}>{getEntityName(driverId)}: <span className="font-semibold">{driverPoints} pts</span></li>
            );
          });
        }

        if (eventEntries.length > 0) {
          detailsContent.push(
            <div key={event.id} className="text-center">
              <h4 className="mb-2 font-bold text-tone-danger">{event.name}</h4>
              <ul className="list-none space-y-1 text-sm text-ghost-white">{eventEntries}</ul>
            </div>
          );
        }
      });
    }

    if (detailsContent.length === 0 || (detailsContent.length === 1 && (detailsContent[0] as any)?.key === 'no-picks')) {
      detailsContent.push(
        <p key="no-points" className="mt-4 text-center text-highlight-silver">
          No points scored in this category for any completed events.
        </p>
      );
    }

    setModalData({ title, content: <div className="space-y-6">{detailsContent}</div> });
  };

  const handleEventScoringDetailClick = (eventId: string, category: EventCategory) => {
    if (cancelledEventIds.has(eventId)) return;
    const event = events.find(e => e.id === eventId);
    const picks = seasonPicks[eventId];
    const results = raceResults[eventId];
    if (!event || !picks || !results) return;

    let title = '';
    const eventEntries: React.ReactNode[] = [];
    let hasNonZeroPoints = false;
    let pointSource: (string | null)[] | undefined;

    switch (category) {
      case 'gp':
        title = `${event.name} - GP Points`;
        pointSource = results.grandPrixFinish;
        break;
      case 'sprint':
        title = `${event.name} - Sprint Points`;
        pointSource = results.sprintFinish;
        break;
      case 'quali':
        title = `${event.name} - Quali Points`;
        pointSource = results.gpQualifying;
        break;
      case 'sprintQuali':
        title = `${event.name} - Sprint Quali Points`;
        pointSource = results.sprintQualifying;
        break;
      case 'fl':
        title = `${event.name} - Fastest Lap`;
        break;
    }

    if (category === 'fl') {
      if (picks.fastestLap) {
        const points = picks.fastestLap === results.fastestLap ? pointsSystem.fastestLap : 0;
        if (points !== 0) hasNonZeroPoints = true;
        eventEntries.push(
          <li key={`fl-${picks.fastestLap}`}>{getEntityName(picks.fastestLap)}: <span className="font-semibold">{points} pts</span></li>
        );
      }
    } else if (pointSource) {
      const key = SESSION_KEY[category];
      const teamScores = teamSessionPoints(results, pointsSystem, allDrivers);
      const allPickedTeams = [...(picks.aTeams || []), picks.bTeam].filter(Boolean) as string[];
      const allPickedDrivers = [...(picks.aDrivers || []), ...(picks.bDrivers || [])].filter(Boolean) as string[];

      allPickedTeams.forEach(teamId => {
        const teamPoints = teamScores[teamId]?.[key] ?? 0;
        if (teamPoints !== 0) hasNonZeroPoints = true;
        eventEntries.push(
          <li key={`team-${teamId}`}>{getEntityName(teamId)}: <span className="font-semibold">{teamPoints} pts</span></li>
        );
      });

      allPickedDrivers.forEach(driverId => {
        const driverPoints = driverSessionPoints(driverId, results, pointsSystem)[key];
        if (driverPoints !== 0) hasNonZeroPoints = true;
        eventEntries.push(
          <li key={`driver-${driverId}`}>{getEntityName(driverId)}: <span className="font-semibold">{driverPoints} pts</span></li>
        );
      });
    }

    if (eventEntries.length === 0 || !hasNonZeroPoints) {
      eventEntries.push(<li key="no-points" className="text-highlight-silver">No points scored in this category.</li>);
    }

    setModalData({
      title,
      content: <ul className="list-none space-y-1 text-center text-sm text-ghost-white">{eventEntries}</ul>,
    });
  };

  /**
   * Events where this entity was picked *in a given class*. Scoped per class so the list length
   * matches the meter it was opened from — a driver who changed class has picks in both buckets,
   * and unioning them would show more races than the budget it is metered against.
   */
  const eventsForClass = (entityId: string, entityClass: EntityClass, type: 'teams' | 'drivers') =>
    events.filter(event => {
      if (cancelledEventIds.has(event.id)) return false;
      const picks = seasonPicks[event.id];
      if (!picks) return false;
      if (type === 'teams') {
        return entityClass === EntityClass.A ? picks.aTeams.includes(entityId) : picks.bTeam === entityId;
      }
      return entityClass === EntityClass.A ? picks.aDrivers.includes(entityId) : picks.bDrivers.includes(entityId);
    });

  const handleUsageDetailClick = (
    entityId: string,
    entityName: string,
    entityClass: EntityClass,
    type: 'teams' | 'drivers'
  ) => {
    const usageEvents = eventsForClass(entityId, entityClass, type);
    const otherClass = entityClass === EntityClass.A ? EntityClass.B : EntityClass.A;
    const otherClassEvents = eventsForClass(entityId, otherClass, type);

    setModalData({
      title: `Usage History: ${entityName}`,
      content: (
        <div className="space-y-4">
          <p className="text-sm text-highlight-silver">
            You have selected <span className="font-bold text-pure-white">{entityName}</span> as a
            Class {entityClass} {type === 'teams' ? 'team' : 'driver'} for the following events:
          </p>
          {usageEvents.length > 0 ? (
            <ul>
              {usageEvents.map(e => (
                <li key={e.id} className="flex items-center justify-between border-b border-pure-white/10 py-3 last:border-0">
                  <span className="font-semibold text-ghost-white">R{e.round}: {e.name}</span>
                  <span className="text-xs text-highlight-silver">{e.country}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded border border-dashed border-pure-white/15 p-4 text-center">
              <p className="text-highlight-silver">No selections made yet.</p>
            </div>
          )}

          {/* A class switcher's earlier races, itemised — this is what the meter footnote counts. */}
          {otherClassEvents.length > 0 && (
            <div className="border-t border-pure-white/10 pt-3">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-highlight-silver">
                As Class {otherClass}
              </p>
              <ul>
                {otherClassEvents.map(e => (
                  <li key={e.id} className="flex items-center justify-between border-b border-pure-white/10 py-3 last:border-0">
                    <span className="font-semibold text-ghost-white">R{e.round}: {e.name}</span>
                    <span className="text-xs text-highlight-silver">{e.country}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ),
    });
  };

  /* ---------------------------------------------------------------- layout */

  const aTeams = allConstructors.filter(c => c.class === EntityClass.A);
  const bTeams = allConstructors.filter(c => c.class === EntityClass.B);
  const aDrivers = allDrivers.filter(d => d.class === EntityClass.A);
  const bDrivers = allDrivers.filter(d => d.class === EntityClass.B);

  const isDuesUnpaid = (user.duesPaidStatus || 'Unpaid') !== 'Paid';
  const showEditControls = ownPage;
  const showDuesIndicator = isDuesUnpaid && !isPublicView;

  const realName = `${user.firstName || ''} ${user.lastName || ''}`.trim();

  const identity = isPublicView ? (
    <Tile padding="md" className="mx-auto max-w-md text-center">
      <F1CarIcon className="mx-auto mb-2 h-8 w-8 text-primary-red opacity-80" />
      <span className="mb-1 block text-[10px] font-bold uppercase tracking-widest text-highlight-silver">
        Team Name
      </span>
      <span className="block break-words text-3xl font-black leading-tight text-pure-white">
        {user.displayName}
      </span>
    </Tile>
  ) : ownPage ? null : (
    // Only the admin member view, which has no Details card. Your own page drops it: the title icon and
    // Details already say all of it, and Details carries the dues button (UI-16).
    <Tile lens={statLens} padding="md">
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-primary-red/30 bg-primary-red/10">
          <ProfileIcon className="h-8 w-8 text-primary-red" />
        </div>
        <div className="min-w-0 text-center sm:text-left">
          <h2 className="truncate text-2xl font-black text-pure-white">{user.displayName}</h2>
          <p className="text-sm text-highlight-silver">
            {realName || '—'}
            <span className="mx-2 opacity-40">·</span>
            <span className="break-all">{user.email}</span>
          </p>
        </div>
        {showDuesIndicator && (
          <span className="shrink-0 rounded-full border border-primary-red/50 bg-primary-red/15 px-4 py-1.5 text-[11px] font-black uppercase tracking-wider text-tone-danger sm:ml-auto">
            Dues: Unpaid
          </span>
        )}
      </div>
    </Tile>
  );

  // Both parents shrink to their content, so the phone picker needs a width of its own.
  const tabSwitch = (
    <div className="w-56 max-w-full md:w-full">
      <SegmentedControl
        segments={PROFILE_TABS}
        value={tab}
        onChange={setTab}
        scrollable
        collapseOnMobile
        ariaLabel="Profile section"
      />
    </div>
  );

  return (
    // Your own profile is glass v2. Elsewhere it sits in its host's scope: Standings' in the inspection modal, the member
    // list's in the admin member view, where the engine is off and its lens tiles keep the Crystal look.
    <PageShell bare>
      <div className="mx-auto max-w-7xl space-y-6 text-pure-white">
        {/* One tab at a time, the switch under the title as on Race. The inspection modal has no page
            title, so its switch stands alone. */}
        {!isPublicView ? (
          <PageHeader
            title="PROFILE"
            icon={ProfileIcon}
            below={tabSwitch}
          />
        ) : (
          <div className="flex justify-center">{tabSwitch}</div>
        )}

        {tab === 'profile' && (
          <>
            {identity}
            {showEditControls && (
              <ProfileDetails
                user={user}
                onPayDues={showDuesIndicator && setActivePage ? () => setActivePage('duesPayment') : undefined}
              />
            )}
            {showEditControls && <AppearanceSettings />}
          </>
        )}

        {tab === 'scoring' && (
          <div>
            <SectionHeader
              title="Scoring Breakdown"
              subtitle={showsOwnStanding
                ? 'Your rank and points by category — tap one for the league view'
                : 'Season totals by category — tap one for the detail'}
              icon={TrophyIcon}
            />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              <StatTile lens={statLens}
                label="Total Points"
                value={scoreRollup.totalPoints}
                unit="pts"
                icon={TrophyIcon}
              />
              <StatTile lens={statLens}
                label="Championship Rank"
                value={globalRank ? `#${globalRank}` : '—'}
                icon={LeaderboardIcon}
              />
              <button onClick={() => handleCategoryClick('gp')} className="text-left">
                {(() => {
                  const standing = standingFor('gp');
                  return (
                    <StatTile lens={statLens}
                      label="Grand Prix"
                      value={standing ? `#${standing.rank}` : scoreRollup.grandPrixPoints}
                      secondary={standing ? `${scoreRollup.grandPrixPoints} pts` : undefined}
                      accent="gp"
                      accentEdge
                      icon={CheckeredFlagIcon}
                      className="h-full"
                    />
                  );
                })()}
              </button>
              <button onClick={() => handleCategoryClick('sprint')} className="text-left">
                {(() => {
                  const standing = standingFor('sprint');
                  return (
                    <StatTile lens={statLens}
                      label="Sprint Race"
                      value={standing ? `#${standing.rank}` : scoreRollup.sprintPoints}
                      secondary={standing ? `${scoreRollup.sprintPoints} pts` : undefined}
                      accent="sprint"
                      accentEdge
                      icon={SprintIcon}
                      className="h-full"
                    />
                  );
                })()}
              </button>
              <button onClick={() => handleCategoryClick('quali')} className="text-left">
                {(() => {
                  const standing = standingFor('quali');
                  return (
                    <StatTile lens={statLens}
                      label="Qualifying"
                      value={standing ? `#${standing.rank}` : qualifyingPoints}
                      secondary={standing ? `${qualifyingPoints} pts` : undefined}
                      accent="quali"
                      accentEdge
                      icon={PolePositionIcon}
                      className="h-full"
                    />
                  );
                })()}
              </button>
              <button onClick={() => handleCategoryClick('fl')} className="text-left">
                {(() => {
                  const standing = standingFor('fl');
                  return (
                    <StatTile lens={statLens}
                      label="Fastest Lap"
                      value={standing ? `#${standing.rank}` : scoreRollup.fastestLapPoints}
                      secondary={standing ? `${scoreRollup.fastestLapPoints} pts` : undefined}
                      accent="fl"
                      accentEdge
                      icon={FastestLapIcon}
                      className="h-full"
                    />
                  );
                })()}
              </button>
            </div>
          </div>
        )}

        {tab === 'selections' && (
          <UsageSection
            lists={[
              {
                title: 'Class A Teams',
                entities: aTeams.map(t => ({ id: t.id, name: t.name, color: teamColor(t.id, allConstructors), isActive: t.isActive })),
                usageData: getUsageMap('teams', EntityClass.A),
                limit: getLimit(EntityClass.A, 'teams'),
                otherClassUsage: getUsageMap('teams', EntityClass.B),
                otherClassLabel: 'Class B',
                onItemClick: (id: string, name: string) =>
                  handleUsageDetailClick(id, name, EntityClass.A, 'teams'),
              },
              {
                title: 'Class B Teams',
                entities: bTeams.map(t => ({ id: t.id, name: t.name, color: teamColor(t.id, allConstructors), isActive: t.isActive })),
                usageData: getUsageMap('teams', EntityClass.B),
                limit: getLimit(EntityClass.B, 'teams'),
                otherClassUsage: getUsageMap('teams', EntityClass.A),
                otherClassLabel: 'Class A',
                onItemClick: (id: string, name: string) =>
                  handleUsageDetailClick(id, name, EntityClass.B, 'teams'),
              },
              {
                title: 'Class A Drivers',
                entities: aDrivers.map(d => ({ id: d.id, name: d.name, color: teamColor(d.constructorId, allConstructors), isActive: d.isActive })),
                usageData: getUsageMap('drivers', EntityClass.A),
                limit: getLimit(EntityClass.A, 'drivers'),
                otherClassUsage: getUsageMap('drivers', EntityClass.B),
                otherClassLabel: 'Class B',
                onItemClick: (id: string, name: string) =>
                  handleUsageDetailClick(id, name, EntityClass.A, 'drivers'),
              },
              {
                title: 'Class B Drivers',
                entities: bDrivers.map(d => ({ id: d.id, name: d.name, color: teamColor(d.constructorId, allConstructors), isActive: d.isActive })),
                usageData: getUsageMap('drivers', EntityClass.B),
                limit: getLimit(EntityClass.B, 'drivers'),
                otherClassUsage: getUsageMap('drivers', EntityClass.A),
                otherClassLabel: 'Class A',
                onItemClick: (id: string, name: string) =>
                  handleUsageDetailClick(id, name, EntityClass.B, 'drivers'),
              },
            ]}
          />
        )}

        {tab === 'history' && (
          <HistoryList
            events={events}
            seasonPicks={seasonPicks}
            raceResults={raceResults}
            pointsSystem={pointsSystem}
            allDrivers={allDrivers}
            getEntityName={getEntityName}
            onDetailClick={handleEventScoringDetailClick}
            onUpdatePenalty={onUpdatePenalty}
            isPublicView={isPublicView}
            cancelledEventIds={cancelledEventIds}
            joinedAt={firestoreTimestampToDate(user.createdAt)}
          />
        )}

        {tab === 'performance' && (
          <PerformanceSection allDrivers={allDrivers} allConstructors={allConstructors} selectionYield={selectionYield} />
        )}
      </div>

      <Modal
        isOpen={!!modalData}
        onClose={() => setModalData(null)}
        title={modalData?.title}
      >
        {modalData?.content}
      </Modal>
    </PageShell>
  );
};

export default ProfilePage;
