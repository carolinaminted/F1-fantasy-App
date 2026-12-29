
// Fix: Implement the HomePage component to act as the main screen for making picks.
import React, { useState, useMemo } from 'react';
import PicksForm from './PicksForm.tsx';
import { Event, PickSelection, User, PointsSystem, Driver, Constructor, RaceResults } from '../types.ts';
import useFantasyData from '../hooks/useFantasyData.ts';
import { PicksIcon } from './icons/PicksIcon.tsx';
import { PageHeader } from './ui/PageHeader.tsx';
import { EventSelector } from './ui/EventSelector.tsx';
import { parseLeagueDate } from '../utils/dateUtils.ts';

interface HomePageProps {
  user: User;
  seasonPicks: { [eventId: string]: PickSelection };
  onPicksSubmit: (eventId: string, picks: PickSelection) => Promise<void>;
  formLocks: { [eventId: string]: boolean };
  pointsSystem: PointsSystem;
  allDrivers: Driver[];
  allConstructors: Constructor[];
  events: Event[];
  initialEventId?: string | null;
  cancelledEventIds: Set<string>;
  raceResults: RaceResults;
  /** The Race page's view switch, drawn under the title. */
  viewSwitch?: React.ReactNode;
}

const HomePage: React.FC<HomePageProps> = ({ user, seasonPicks, onPicksSubmit, formLocks, pointsSystem, allDrivers, allConstructors, events, initialEventId, cancelledEventIds, raceResults, viewSwitch }) => {
  // Default to the first upcoming (open) event.
  const [chosenEvent, setSelectedEvent] = useState<Event>(() => {
    // 0. Pre-selection from navigation
    if (initialEventId) {
        const target = events.find(e => e.id === initialEventId);
        if (target) return target;
    }

    const now = Date.now();
    
    // 1. Priority: Find the first event that is TRULY Open (not time-locked AND not manually locked)
    const firstOpenEvent = events.find(event => {
        const lockTime = parseLeagueDate(event.lockAtUtc)?.getTime() || 0;
        const isTimeLocked = now >= lockTime;
        const isManualLocked = !!formLocks[event.id]; // Strict boolean check
        return !isTimeLocked && !isManualLocked;
    });

    if (firstOpenEvent) return firstOpenEvent;

    // 2. Fallback: If no event is "Open" (e.g. admin locked next race early, or weekend started),
    // find the next event based on TIME only. This ensures we show the relevant "Upcoming" race
    // (even if it says LOCKED) rather than an old race from months ago.
    const nextEventByTime = events.find(event => {
        const lockTime = parseLeagueDate(event.lockAtUtc)?.getTime() || 0;
        return now < lockTime;
    });

    if (nextEventByTime) return nextEventByTime;

    // 3. Final Fallback: End of season or valid data missing, show the last event.
    return events[events.length - 1] || events[0];
  });
  // The list is live: when an admin moves a lock time the race's object is replaced, and the one
  // chosen at mount would keep the old deadline and open or locked state until a reload.
  const selectedEvent = events.find(e => e.id === chosenEvent?.id) ?? chosenEvent;
  
  const fantasyData = useFantasyData(seasonPicks, raceResults, pointsSystem, allDrivers, allConstructors, cancelledEventIds, selectedEvent?.id);

  // Identify the next immediate race (for status logic)
  const nextRace = useMemo(() => {
      const now = Date.now();
      return events.find(event => {
          const lockTime = parseLeagueDate(event.lockAtUtc)?.getTime() || 0;
          const isTimeLocked = now >= lockTime;
          const isManualLocked = !!formLocks[event.id];
          return !isTimeLocked && !isManualLocked;
      });
  }, [events, formLocks]);

  // Status Indicator Render
  const renderEventStatus = (event: Event) => {
      const isCancelled = cancelledEventIds.has(event.id);
      if (isCancelled) {
          return <span className="w-2.5 h-2.5 rounded-full bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.5)]"></span>;
      }
      const isLocked = formLocks[event.id] || Date.now() >= (parseLeagueDate(event.lockAtUtc)?.getTime() || 0);
      const userPicks = seasonPicks[event.id];
      
      // Check if picks are complete (all required fields filled)
      const isPicksComplete = userPicks && 
          userPicks.aTeams?.every(t => t) &&
          userPicks.bTeam &&
          userPicks.aDrivers?.every(d => d) &&
          userPicks.bDrivers?.every(d => d) &&
          userPicks.fastestLap;

      if (isLocked && isPicksComplete) {
          // ✅ Locked with complete picks — Green
          return <span className="w-2.5 h-2.5 rounded-full bg-green-500 shadow-[0_0_6px_rgba(34,197,94,0.5)]"></span>;
      }
      if (isLocked && !isPicksComplete) {
          // 🔴 Locked WITHOUT picks — Red + MISSED badge
          return (
              <div className="flex items-center gap-1.5">
                  <span className="text-[8px] font-bold text-tone-danger uppercase tracking-wider">MISSED</span>
                  <span className="w-2 h-2 rounded-full bg-primary-red shadow-[0_0_5px_rgba(218,41,28,0.5)]"></span>
              </div>
          );
      }
      if (!isLocked && isPicksComplete) {
          // ✅ Open but picks already submitted — Green (editable)
          return <span className="w-2.5 h-2.5 rounded-full bg-green-500 shadow-[0_0_6px_rgba(34,197,94,0.5)]"></span>;
      }
      
      // Check if this is a future race (not the immediate next one)
      if (nextRace && (parseLeagueDate(event.lockAtUtc)?.getTime() || 0) > (parseLeagueDate(nextRace.lockAtUtc)?.getTime() || 0)) {
          // ⚪ Future / Not Yet Open — Gray (dimmed, no glow)
          return <span className="w-2.5 h-2.5 rounded-full bg-highlight-silver/50"></span>;
      }

      // ⚠️ Open (Immediate Next) — Amber
      return <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.5)]"></span>;
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-0 md:px-4 flex flex-col md:h-[calc(100vh-6rem)]">
      {/* Unified Header */}
      <PageHeader 
          title="Grand Prix Picks" 
          icon={PicksIcon} 
          below={
              // The race selector sits centred under the view switch at every width. On a phone
              // it is as wide as the switch; from md up EventSelector holds its own 16rem.
              <div className="flex flex-col items-center gap-3">
                  {viewSwitch}
                  <EventSelector 
                      events={events}
                      selectedEventId={selectedEvent.id}
                      onSelect={setSelectedEvent}
                      raceResults={raceResults}
                      cancelledEventIds={cancelledEventIds}
                      orderBy="upcoming-first"
                      renderStatus={renderEventStatus}
                      placeholder="Select GP..."
                  />
              </div>
          }
      />
      
      {/* Form Container: Scrollable on mobile, strictly fitted on Desktop (internal scroll if needed) */}
      <div className="flex-1 md:overflow-y-auto md:min-h-0 custom-scrollbar pb-safe relative">

          <div className="h-full">
              <PicksForm
                user={user}
                event={selectedEvent}
                initialPicksForEvent={seasonPicks[selectedEvent.id]}
                seasonPicks={seasonPicks}
                onPicksSubmit={onPicksSubmit}
                formLocks={formLocks}
                allConstructors={allConstructors}
                {...fantasyData}
                cancelledEventIds={cancelledEventIds}
              />
          </div>
      </div>
    </div>
  );
};

export default HomePage;
