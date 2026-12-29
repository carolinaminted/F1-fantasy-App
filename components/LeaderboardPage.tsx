
import React, { useMemo, useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { SegmentedControl, Drawer, PageShell, Tile, type Segment, type Category } from './ui/index.ts';
import PointsTransparency from './PointsTransparency.tsx';
import { P22View } from './standings/P22View.tsx';
import { InsightsView } from './standings/InsightsView.tsx';
import { TrendsView } from './standings/TrendsView.tsx';
import { EntityPointsView } from './standings/EntityPointsView.tsx';
import { RaceChart } from './standings/RaceChart.tsx';
import { calculateScoreRollup, calculatePointsForEvent, processLeaderboardStats } from '../services/scoringService.ts';
import { User, RaceResults, PickSelection, PointsSystem, Event, Driver, Constructor, EventResult, LeaderboardCache, PickTrends } from '../types.ts';
import { ChevronDownIcon } from './icons/ChevronDownIcon.tsx';
import { LeaderboardIcon } from './icons/LeaderboardIcon.tsx';
import { TrendingUpIcon } from './icons/TrendingUpIcon.tsx';
import { LightbulbIcon } from './icons/LightbulbIcon.tsx';
import { BackIcon } from './icons/BackIcon.tsx';
import { PolePositionIcon } from './icons/PolePositionIcon.tsx';
import { SprintIcon } from './icons/SprintIcon.tsx';
import { FastestLapIcon } from './icons/FastestLapIcon.tsx';
import { TeamIcon } from './icons/TeamIcon.tsx';
import { DriverIcon } from './icons/DriverIcon.tsx';
import { AdminIcon } from './icons/AdminIcon.tsx';
import { F1CarIcon } from './icons/F1CarIcon.tsx';
import { TrophyIcon } from './icons/TrophyIcon.tsx';
import { CalendarIcon } from './icons/CalendarIcon.tsx';
import { TrashIcon } from './icons/TrashIcon.tsx';
import { ListSkeleton, ProfileSkeleton } from './LoadingSkeleton.tsx';
import { CONSTRUCTORS } from '../constants.ts';
import { PageHeader } from './ui/PageHeader.tsx';
import { DEFAULT_PAGE_SIZE, getAllUsersAndPicks, getPickTrends, getUserPicks } from '../services/firestoreService.ts';
import ProfilePage from './ProfilePage.tsx';
import { parseLeagueDate } from '../utils/dateUtils.ts';
const ExecutiveDashboardView = lazy(() => import('./ExecutiveDashboardView.tsx'));

const PAGE_ROOT = 'flex flex-col md:h-full md:overflow-hidden w-full max-w-7xl mx-auto';

// --- Configuration ---
const REFRESH_COOLDOWN_SECONDS = 60;
const MAX_DAILY_REFRESHES = 5;
const LOCKOUT_DURATION_MS = 10 * 60 * 1000; // 10 minutes

// --- Shared Types & Helpers ---

type ViewState = 'standings' | 'popular' | 'insights' | 'entities' | 'p22' | 'executive';

const VIEWS: Segment<ViewState>[] = [
    { value: 'standings', label: 'Standings' },
    { value: 'executive', label: 'Battle Zone' },
    { value: 'popular',   label: 'Popular' },
    { value: 'entities',  label: 'Driver & Team Points' },
    { value: 'insights',  label: 'Insights' },
    { value: 'p22',       label: 'P22' },
];

const isCategory = (v: string | null): v is Category =>
  v === 'gp' || v === 'quali' || v === 'sprint' || v === 'fl';

const isViewState = (v: string | null): v is ViewState =>
    !!v && VIEWS.some(s => s.value === v);

type ProcessedUser = User;

interface RefreshPolicy {
    count: number;
    lastRefresh: number;
    dayStart: number;
    lockedUntil: number;
}

interface LeaderboardPageProps {
  currentUser: User | null;
  /** The reader's own season picks, for the Popular view's alignment stat. */
  seasonPicks: { [eventId: string]: PickSelection };
  raceResults: RaceResults;
  pointsSystem: PointsSystem;
  allDrivers: Driver[];
  allConstructors: Constructor[];
  events: Event[];
  leaderboardCache: LeaderboardCache | null;
  refreshLeaderboard: () => Promise<void>;
  resetToken?: number; // New prop to trigger menu reset
  cancelledEventIds: Set<string>;
}

const getEntityName = (id: string, allDrivers: Driver[], allConstructors: Constructor[]) => {
    return allDrivers.find(d => d.id === id)?.name || allConstructors.find(c => c.id === id)?.name || id;
};

// --- Sub-Components ---

const RefreshControl: React.FC<{ 
    onClick: () => void; 
    isRefreshing: boolean; 
    cooldown: number;
    status: 'idle' | 'success' | 'error';
    dailyCount: number;
}> = ({ onClick, isRefreshing, cooldown, status, dailyCount }) => {
    
    const formatCooldown = (secs: number) => {
        if (secs < 60) return `${secs}s`;
        const h = Math.floor(secs / 3600);
        const m = Math.floor((secs % 3600) / 60);
        const s = secs % 60;
        if (h > 0) return `${h}h ${m}m`;
        return `${m}m ${s}s`;
    };

    const isLocked = cooldown > 610; // Consider it a "Lock" if wait is > 1 hour
    const remainingDaily = Math.max(0, MAX_DAILY_REFRESHES - dailyCount);

    return (
        <div className="relative flex items-center justify-center">
            {status !== 'idle' && (
                <div className={`
                    absolute right-full mr-3 whitespace-nowrap px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider shadow-lg animate-fade-in
                    ${status === 'success' ? 'bg-green-500 text-carbon-black' : 'bg-red-500 text-on-primary'}
                `}>
                    {status === 'success' ? 'Data Updated ✓' : 'Update Failed ✕'}
                </div>
            )}

            <button 
                onClick={onClick}
                disabled={isRefreshing || cooldown > 0}
                className={`
                    flex items-center justify-center gap-2 p-2 glass-pill rounded-full transition-all duration-200 min-w-[100px]
                    ${(isRefreshing || cooldown > 0)
                        ? 'text-highlight-silver/50 cursor-not-allowed'
                        : 'glass-interactive text-highlight-silver hover:text-pure-white hover:border-primary-red'
                    }
                `}
                title={cooldown > 0 ? (isLocked ? "Daily Limit Reached" : "Cooling Down") : `${remainingDaily} refreshes remaining today`}
            >
                {cooldown > 0 ? (
                    <div className="flex flex-col items-center justify-center leading-none px-2 py-0.5">
                        {isLocked && <span className="text-[8px] font-black uppercase tracking-widest text-red-500 mb-0.5">LOCKED</span>}
                        <span className={`font-mono font-bold text-center ${isLocked ? 'text-xs text-pure-white' : 'text-xs'}`}>
                            {formatCooldown(cooldown)}
                        </span>
                    </div>
                ) : (
                    <div className="flex items-center gap-2 px-2">
                        <svg xmlns="http://www.w3.org/2000/svg" className={`h-5 w-5 ${isRefreshing ? 'animate-spin text-primary-red' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                        <span className="text-sm font-bold uppercase">Refresh</span>
                        <span className="text-[9px] border border-pure-white/15 px-1.5 py-0.5 rounded-full text-highlight-silver ml-1 font-mono">
                            {remainingDaily}
                        </span>
                    </div>
                )}
            </button>
        </div>
    );
};

// --- Views ---

const StandingsView: React.FC<{ 
    users: ProcessedUser[]; 
    currentUser: User | null;
    hasMore: boolean;
    onFetchMore: () => void;
    isPaging: boolean;
    onSelectUser: (user: ProcessedUser) => void;
}> = ({ users, currentUser, hasMore, onFetchMore, isPaging, onSelectUser }) => {
    
    return (
        // No overflow-hidden here: it cut the panel's lift shadow off square below the rounded corners.
        <div className="flex flex-col md:h-full animate-fade-in pb-safe">
            {/* A plain Tile, like Home's Last Grand Prix. Not TILE_DENSE: in Clear the dense tint (0.58) hid
                the light field on the page members look at most. Not a lens either: across a tile this tall
                the refraction warped the orbs into large dark blobs behind the rows. */}
            <Tile padding="none" className="flex flex-col md:h-full overflow-hidden">
                <div className="md:flex-1 md:overflow-y-auto custom-scrollbar p-4 md:min-h-0 pb-24 md:pb-4">
                    <RaceChart users={users} currentUser={currentUser} hasMore={hasMore} onFetchMore={onFetchMore} isPaging={isPaging} onSelectUser={onSelectUser} />
                </div>
            </Tile>
        </div>
    );
};

const ViewLoadingFallback: React.FC = () => (
  <div className="w-full min-h-[40vh] flex items-center justify-center">
    <div className="w-10 h-10 rounded-full border-2 border-accent-gray border-t-primary-red animate-spin" />
  </div>
);

const LeaderboardPage: React.FC<LeaderboardPageProps> = ({ 
    currentUser, 
    seasonPicks,
    raceResults, 
    pointsSystem, 
    allDrivers, 
    allConstructors, 
    events, 
    leaderboardCache, 
    refreshLeaderboard,
    resetToken,
    cancelledEventIds
}) => {
  // The view and the rules drawer both live in the URL, so a specific view is linkable.
  const [searchParams, setSearchParams] = useSearchParams();
  // The classification comes first: a bare /standings lands on the race track, and Battle
  // Zone sits one segment over for the reader who wants the gaps rather than the order.
  const view: ViewState = isViewState(searchParams.get('view')) ? searchParams.get('view') as ViewState : 'standings';
  const rulesOpen = searchParams.get('rules') === '1';
  // Category tiles on Home and Profile link straight to their own slice of Insights.
  const catParam = searchParams.get('cat');
  const insightsCategory = isCategory(catParam) ? catParam : undefined;

  const setParam = (key: string, value: string | null) => {
      const next = new URLSearchParams(searchParams);
      if (value === null) next.delete(key); else next.set(key, value);
      setSearchParams(next, { replace: true });
  };
  const setView = (v: ViewState) => setParam('view', v);

  // The Hall of Fame moved to the League page; old /standings?view=hall links follow it there.
  const navigate = useNavigate();
  const hallSeason = searchParams.get('view') === 'hall' ? (searchParams.get('season') ?? '') : null;
  useEffect(() => {
    if (hallSeason === null) return;
    navigate(`/league?view=hall${hallSeason ? `&season=${encodeURIComponent(hallSeason)}` : ''}`, { replace: true });
  }, [hallSeason, navigate]);
  const [processedUsers, setProcessedUsers] = useState<ProcessedUser[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isPaging, setIsPaging] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [lastVisible, setLastVisible] = useState<any>(null);
  const [hasMore, setHasMore] = useState(true);
  
  // New: Global league picks for popularity calculation
  const [pickTrends, setPickTrends] = useState<PickTrends | null>(null);
  const [isFetchingGlobalPicks, setIsFetchingGlobalPicks] = useState(false);

  // New: Modal User State
  const [selectedUserProfile, setSelectedUserProfile] = useState<ProcessedUser | null>(null);
  const [modalPicks, setModalPicks] = useState<any>(null);
  const [isLoadingPicks, setIsLoadingPicks] = useState(false);
  
  const pageRef = useRef<HTMLDivElement>(null);

  // Initialize from storage or default
  const [refreshPolicy, setRefreshPolicy] = useState<RefreshPolicy>(() => {
        const saved = localStorage.getItem('lb_refresh_policy');
        return saved ? JSON.parse(saved) : { count: 0, lastRefresh: 0, dayStart: Date.now(), lockedUntil: 0 };
  });

    // Fix: When the view changes, find the main scrolling container and scroll it to the top.
    useEffect(() => {
        if (pageRef.current) {
            let scrollParent = pageRef.current.parentElement;
            while (scrollParent) {
                const { overflowY } = window.getComputedStyle(scrollParent);
                if (overflowY === 'auto' || overflowY === 'scroll') {
                    scrollParent.scrollTop = 0;
                    return;
                }
                scrollParent = scrollParent.parentElement;
            }
            // Fallback for body/window scrolling
            window.scrollTo(0, 0);
        }
    }, [view]);

  // Calculate initial cooldown/lockout time
  const calculateRemainingTime = useCallback(() => {
        const now = Date.now();
        if (refreshPolicy.lockedUntil > now) {
            return Math.ceil((refreshPolicy.lockedUntil - now) / 1000);
        }
        const elapsed = (now - refreshPolicy.lastRefresh) / 1000;
        if (elapsed < REFRESH_COOLDOWN_SECONDS) {
            return Math.ceil(REFRESH_COOLDOWN_SECONDS - elapsed);
        }
        return 0;
  }, [refreshPolicy]);

  const [cooldownTime, setCooldownTime] = useState(calculateRemainingTime());

  // Check for daily reset on mount/focus to ensure UI is up to date
  useEffect(() => {
      const checkPolicyIntegrity = () => {
          const now = Date.now();
          const stored = localStorage.getItem('lb_refresh_policy');
          if (stored) {
              const p = JSON.parse(stored);
              
              // Condition 1: Day has passed (24h window)
              if (now - p.dayStart > 24 * 60 * 60 * 1000) {
                  const newP = { count: 0, lastRefresh: 0, dayStart: now, lockedUntil: 0 };
                  localStorage.setItem('lb_refresh_policy', JSON.stringify(newP));
                  setRefreshPolicy(newP);
                  setCooldownTime(0);
                  return;
              }

              // Condition 2: Lockout has expired but day hasn't reset (Edge case correction)
              if (p.lockedUntil > 0 && now > p.lockedUntil) {
                   const newP = { ...p, lockedUntil: 0 };
                   localStorage.setItem('lb_refresh_policy', JSON.stringify(newP));
                   setRefreshPolicy(newP);
                   setCooldownTime(0);
              }
          }
      };

      checkPolicyIntegrity();
      window.addEventListener('focus', checkPolicyIntegrity);
      return () => window.removeEventListener('focus', checkPolicyIntegrity);
  }, []);

  // Fetch Picks on Modal Open if needed
  useEffect(() => {
    // A read still in flight when the modal closes or moves to another member must not land: it
    // would put the first member's lineups under the second member's name.
    let live = true;
    if (selectedUserProfile) {
        // Check cache first
        const cached = leaderboardCache?.allPicks?.[selectedUserProfile.id];
        // Ensure cached is not just an empty object if user actually has picks (but cache might be partial)
        // For simplicity, if cache exists and source is 'private_fallback', we trust it. 
        // If source is 'public', allPicks is usually empty, so we must fetch.
        
        // However, fetching a single user doc is cheap.
        if (cached && Object.keys(cached).length > 0) {
            setModalPicks(cached);
            setIsLoadingPicks(false);
        } else {
            setModalPicks(null);
            setIsLoadingPicks(true);
            getUserPicks(selectedUserProfile.id).then(picks => {
                if (!live) return;
                setModalPicks(picks);
                setIsLoadingPicks(false);
            }).catch(err => {
                console.error("Failed to fetch user picks", err);
                if (live) setIsLoadingPicks(false);
            });
        }
    } else {
        setModalPicks(null);
        setIsLoadingPicks(false);
    }
    return () => { live = false; };
  }, [selectedUserProfile, leaderboardCache]);

  useEffect(() => {
    if (!selectedUserProfile) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelectedUserProfile(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selectedUserProfile]);

  // [S1A-03] Extract scoring transformations out of React Effects
  const loadProcessedData = useCallback((usersBatch: User[], isMore = false) => {
      const processedBatch = processLeaderboardStats(usersBatch, currentUser);
      if (isMore) {
          setProcessedUsers(prev => [...prev, ...processedBatch]);
      } else {
          setProcessedUsers(processedBatch);
      }
  }, [currentUser]);

  // Timer Effect
  useEffect(() => {
      if (cooldownTime <= 0) return;
      const timer = setInterval(() => {
          setCooldownTime(prev => {
              if (prev <= 1) {
                  // Timer finished. 
                  const stored = localStorage.getItem('lb_refresh_policy');
                  if (stored) {
                      const p = JSON.parse(stored);
                      if (p.lockedUntil > 0 && Date.now() > p.lockedUntil) {
                          const resetP = { ...p, lockedUntil: 0, count: 0, dayStart: Date.now() };
                          localStorage.setItem('lb_refresh_policy', JSON.stringify(resetP));
                          setRefreshPolicy(resetP);
                      }
                  }
                  return 0;
              }
              return prev - 1;
          });
      }, 1000);
      return () => clearInterval(timer);
  }, [cooldownTime]);

  // Tapping Standings while already on it returns to the default view.
  useEffect(() => {
    if (resetToken) {
      setView('standings');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetToken]);

  // Initial Data Load
  useEffect(() => {
      if (!leaderboardCache) {
          refreshLeaderboard();
      } else {
          loadProcessedData(leaderboardCache.users);
          setHasMore(leaderboardCache.users.length === DEFAULT_PAGE_SIZE);
      }
  }, [leaderboardCache]); // Only re-run when cache itself changes

  // Global Picks Fetch Effect for Popularity View
  useEffect(() => {
    if (view === 'popular' && !pickTrends && !isFetchingGlobalPicks) {
        setIsFetchingGlobalPicks(true);
        getPickTrends()
            .then(trends => {
                setPickTrends(trends);
                setIsFetchingGlobalPicks(false);
            })
            .catch(err => {
                console.error("Failed to fetch pick trends:", err);
                setPickTrends({ events: {} });
                setIsFetchingGlobalPicks(false);
            });
    }
  }, [view, pickTrends, isFetchingGlobalPicks]);

  // [S1A-03] Handle external system updates (scoring rules/results changes)
  // We process with a slight delay to ensure UI stays responsive during rapid changes
  useEffect(() => {
    if (leaderboardCache) {
        const timeout = setTimeout(() => {
            loadProcessedData(leaderboardCache.users);
        }, 300);
        return () => clearTimeout(timeout);
    }
  }, [raceResults, pointsSystem, allDrivers, currentUser, loadProcessedData]);

  const handleFetchMore = async () => {
    if (isPaging || !hasMore) return;
    setIsPaging(true);
    try {
        const { users, lastDoc } = await getAllUsersAndPicks(DEFAULT_PAGE_SIZE, lastVisible || (leaderboardCache as any)?.lastDoc);
        loadProcessedData(users, true);
        setLastVisible(lastDoc);
        setHasMore(users.length === DEFAULT_PAGE_SIZE);
    } catch (e) {
        console.error(e);
    } finally {
        setIsPaging(false);
    }
  };

  const handleManualRefresh = async () => {
      // 1. Check Cooldown & Lock Status
      if (cooldownTime > 0 || isRefreshing) return;

      const now = Date.now();
      
      // 2. Check Daily Reset Logic
      let currentPolicy = { ...refreshPolicy };
      // If last reset was more than 24h ago, reset count
      if (now - currentPolicy.dayStart > 24 * 60 * 60 * 1000) {
          currentPolicy = { count: 0, lastRefresh: 0, dayStart: now, lockedUntil: 0 };
      }

      // 3. Check Daily Limit
      if (currentPolicy.count >= MAX_DAILY_REFRESHES) {
          // Lock User Out
          const lockedUntil = now + LOCKOUT_DURATION_MS;
          const newPolicy = { ...currentPolicy, lockedUntil };
          setRefreshPolicy(newPolicy);
          localStorage.setItem('lb_refresh_policy', JSON.stringify(newPolicy));
          setCooldownTime(Math.ceil(LOCKOUT_DURATION_MS / 1000));
          return;
      }

      setIsRefreshing(true);
      setRefreshStatus('idle');
      try {
          await refreshLeaderboard();
          // If on popular view, also refresh global picks
          if (view === 'popular') {
              setIsFetchingGlobalPicks(true);
              setPickTrends(await getPickTrends());
              setIsFetchingGlobalPicks(false);
          }
          setRefreshStatus('success');
          
          // 4. Update Policy on Success
          const newCount = currentPolicy.count + 1;
          let newLockedUntil = 0;
          let newCooldown = REFRESH_COOLDOWN_SECONDS;

          // If this hit the limit, lock them out immediately for next time
          if (newCount >= MAX_DAILY_REFRESHES) {
              newLockedUntil = now + LOCKOUT_DURATION_MS;
              newCooldown = Math.ceil(LOCKOUT_DURATION_MS / 1000);
          }

          const newPolicy = {
              ...currentPolicy,
              count: newCount,
              lastRefresh: now,
              lockedUntil: newLockedUntil
          };
          
          setRefreshPolicy(newPolicy);
          localStorage.setItem('lb_refresh_policy', JSON.stringify(newPolicy));
          setCooldownTime(newCooldown);

          setLastVisible(null);
          setTimeout(() => setRefreshStatus('idle'), 3000);
      } catch (e) {
          console.error(e);
          setRefreshStatus('error');
          setTimeout(() => setRefreshStatus('idle'), 3000);
      } finally {
          setIsRefreshing(false);
      }
  };

  const isLoading = !leaderboardCache && processedUsers.length === 0;

  // Inside the scope, so the placeholders are glass as well.
  if (isLoading) return <PageShell bare className={PAGE_ROOT}><ListSkeleton rows={10} /></PageShell>;

  // Scoring rules belong beside the numbers they explain, not on a page of their own.
  const rulesAction = (
      <button
          onClick={() => setParam('rules', '1')}
          className="flex items-center gap-2 text-highlight-silver hover:text-pure-white transition-colors glass-pill glass-interactive px-4 py-2 rounded-full"
      >
          <TrophyIcon className="w-4 h-4" />
          <span className="text-sm font-bold">Scoring rules</span>
      </button>
  );

  const getHeaderProps = () => {
      switch (view) {
          case 'executive': return { title: "BATTLE ZONE", icon: F1CarIcon };
          case 'standings': return { title: "LEAGUE STANDINGS", icon: LeaderboardIcon };
          case 'popular': return { title: "POPULAR PICKS", icon: TrendingUpIcon };
          case 'entities': return { title: "DRIVER & TEAM POINTS", icon: TeamIcon };
          case 'insights': return { title: "PERFORMANCE INSIGHTS", icon: LightbulbIcon };
          case 'p22': return { title: "P22 TRACKER", icon: TrashIcon };
          default: return { title: "LEADERBOARDS", icon: LeaderboardIcon };
      }
  };

  const headerProps = getHeaderProps();

  // Merge current user data if self-inspecting to show PII
  const userToDisplay = (currentUser && selectedUserProfile && currentUser.id === selectedUserProfile.id) 
    ? { ...selectedUserProfile, ...currentUser } 
    : selectedUserProfile;

  return (
      <PageShell bare ref={pageRef} className={PAGE_ROOT}>
          <div className="flex-none">
              <PageHeader 
                  title={headerProps.title} 
                  icon={headerProps.icon} 
                  leftAction={rulesAction}
                  rightAction={<RefreshControl onClick={handleManualRefresh} isRefreshing={isRefreshing} cooldown={cooldownTime} status={refreshStatus} dailyCount={refreshPolicy.count}/>}
              />
          </div>

          <div className="flex-none px-2 md:px-0 pb-3">
              <SegmentedControl
                  segments={VIEWS}
                  value={view}
                  onChange={v => setView(v)}
                  scrollable
                  collapseOnMobile
                  ariaLabel="Standings view"
                  size="sm"
              />
          </div>

          <div className="md:flex-1 md:overflow-hidden px-2 md:px-0 pb-4">
            {view === 'executive' && <Suspense fallback={<ViewLoadingFallback />}><ExecutiveDashboardView users={processedUsers} currentUser={currentUser} onSelectUser={setSelectedUserProfile} /></Suspense>}
            {view === 'standings' && <StandingsView users={processedUsers} currentUser={currentUser} hasMore={hasMore} onFetchMore={handleFetchMore} isPaging={isPaging} onSelectUser={setSelectedUserProfile} />}
            {view === 'popular' && <TrendsView trends={pickTrends ?? { events: {} }} ownPicks={currentUser ? seasonPicks : null} allDrivers={allDrivers} allConstructors={allConstructors} events={events} isLoading={isFetchingGlobalPicks || !pickTrends} />}
            {view === 'insights' && <InsightsView users={processedUsers} currentUser={currentUser} initialCategory={insightsCategory} />}
            {view === 'entities' && <EntityPointsView raceResults={raceResults} pointsSystem={pointsSystem} allDrivers={allDrivers} allConstructors={allConstructors} events={events} />}
            {view === 'p22' && <P22View users={processedUsers} currentUser={currentUser} />}
          </div>

          <Drawer
            isOpen={rulesOpen}
            onClose={() => setParam('rules', null)}
            title="Scoring Rules"
            subtitle="How every point on this page is earned"
          >
            <PointsTransparency
              embedded
              pointsSystem={pointsSystem}
              allDrivers={allDrivers}
              allConstructors={allConstructors}
              setActivePage={() => setParam('rules', null)}
            />
          </Drawer>

          {/* User Profile Modal */}
          {selectedUserProfile && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center glass-scrim p-4 animate-fade-in" onClick={() => setSelectedUserProfile(null)} role="dialog" aria-modal="true" aria-labelledby="team-inspection-title">
                <div className="glass-raised rounded-3xl w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col relative" onClick={e => e.stopPropagation()}>
                    {/* Header - Centered with Red Icon */}
                    <div className="relative flex items-center justify-center p-4 border-b border-pure-white/10">
                        <div className="flex items-center gap-3 px-12">
                            <div className="bg-primary-red/20 p-2 rounded-full border border-primary-red/50 shadow-[0_0_10px_rgba(218,41,28,0.3)]">
                                <F1CarIcon className="w-5 h-5 text-primary-red" />
                            </div>
                            <h2 id="team-inspection-title" className="text-xl md:text-2xl font-black text-pure-white uppercase italic tracking-wider">
                                Team Inspection
                            </h2>
                        </div>
                        <button 
                            type="button"
                            aria-label="Close"
                            onClick={() => setSelectedUserProfile(null)} 
                            className="absolute right-4 top-1/2 -translate-y-1/2 p-2 glass-pill glass-interactive rounded-full text-highlight-silver hover:text-pure-white transition-colors"
                        >
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                    </div>
                    
                    {/* Content */}
                    <div className="flex-1 overflow-y-auto custom-scrollbar p-4 md:p-6">
                        {isLoadingPicks ? (
                            <ProfileSkeleton />
                        ) : (
                            <ProfilePage 
                                user={userToDisplay!}
                                seasonPicks={modalPicks || {}}
                                raceResults={raceResults}
                                pointsSystem={pointsSystem}
                                allDrivers={allDrivers}
                                allConstructors={allConstructors}
                                events={events}
                                isPublicView={true}
                                cancelledEventIds={cancelledEventIds}
                            />
                        )}
                    </div>
                </div>
            </div>
          )}
      </PageShell>
  );
};

export default LeaderboardPage;
