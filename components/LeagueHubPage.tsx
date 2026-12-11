import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader, PageShell } from './ui/index.ts';
import { LeagueIcon } from './icons/LeagueIcon.tsx';
import { DuesStatus } from './league/DuesStatus.tsx';
import { LeagueLinks } from './league/LeagueLinks.tsx';
import { HallOfFame } from './league/HallOfFame.tsx';
import { HallOfFameTile } from './league/HallOfFameTile.tsx';
import { BackIcon } from './icons/BackIcon.tsx';
import { TrophyIcon } from './icons/TrophyIcon.tsx';
import type { User } from '../types.ts';

interface LeagueHubPageProps {
  user: User | null;
}

/**
 * The League surface: league business, and nothing else.
 *
 * Gate 11 turned this from a menu of six tiles into the content those tiles pointed at.
 * Pay Dues, Donate and Support were three separate routes reached by tapping a card and
 * then tapping again; they are all here now, and the dues payment flow opens as a sheet
 * rather than a destination. `?dues=1` opens that sheet, so the retired /dues link still
 * lands exactly where it used to. Membership status rides in the page header.
 *
 * The constructor roster grid was here too, and was removed: the picks board already
 * shows every team and driver at the moment a member is choosing between them, which is
 * the only moment the line-ups matter.
 *
 * `?view=hall` shows the Hall of Fame in place of the links (`&season=<id>` for one season), so
 * Back and a shared link both work; the retired /standings?view=hall forwards here.
 */
const LeagueHubPage: React.FC<LeagueHubPageProps> = ({ user }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const duesOpen = searchParams.get('dues') === '1';
  const hallOpen = searchParams.get('view') === 'hall';

  const setDues = (open: boolean) => {
    const next = new URLSearchParams(searchParams);
    if (open) next.set('dues', '1'); else next.delete('dues');
    setSearchParams(next, { replace: true });
  };

  // Pushed, not replaced: opening the Hall or a season is a step the Back button should undo.
  const setHall = (open: boolean, seasonId: string | null = null) => {
    const next = new URLSearchParams(searchParams);
    next.delete('season');
    if (open) next.set('view', 'hall'); else next.delete('view');
    if (open && seasonId) next.set('season', seasonId);
    setSearchParams(next);
  };

  const backToLeague = (
    <button onClick={() => setHall(false)} aria-label="Back to League"
      className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-wider glass-pill text-highlight-silver hover:text-pure-white">
      <BackIcon className="h-4 w-4" aria-hidden="true" />
      League
    </button>
  );

  return (
    // The whole page is glass v2: the Hall of Fame view, and the dues sheet, which renders inside the page.
    <PageShell glassV2 bare className="flex flex-col md:h-full md:overflow-hidden w-full max-w-7xl mx-auto">
      <div className="flex-none">
        <PageHeader
          title={hallOpen ? 'HALL OF FAME' : 'LEAGUE'}
          icon={hallOpen ? TrophyIcon : LeagueIcon}
          leftAction={hallOpen ? backToLeague : undefined}
          rightAction={
            <DuesStatus
              user={user}
              isOpen={duesOpen}
              onOpen={() => setDues(true)}
              onClose={() => setDues(false)}
            />
          }
        />
      </div>

      <div className="md:flex-1 md:overflow-y-auto custom-scrollbar px-2 md:px-0 pb-24 md:pb-8 pb-safe">
        {hallOpen ? (
          <>
            {/* PageHeader shows leftAction on desktop only. */}
            <div className="mb-4 md:hidden">{backToLeague}</div>
            <HallOfFame seasonId={searchParams.get('season')} onSelectSeason={(id) => setHall(true, id)} />
          </>
        ) : (
          <>
            <HallOfFameTile onOpen={() => setHall(true)} />
            <LeagueLinks />
          </>
        )}
      </div>
    </PageShell>
  );
};

export default LeagueHubPage;
