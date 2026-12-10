

// Fix: Implement the main App component to provide structure, state management, and navigation.
import React, { useState, useEffect, useMemo, useRef, useCallback, Suspense, lazy } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import ReactDOM from 'react-dom/client';
import AuthScreen from './components/AuthScreen.tsx';
const ProfilePage = lazy(() => import('./components/ProfilePage.tsx'));
const DevUiGallery = lazy(() => import('./components/DevUiGallery.tsx'));
const RacePage = lazy(() => import('./components/RacePage.tsx'));
const LeaderboardPage = lazy(() => import('./components/LeaderboardPage.tsx'));
import Dashboard from './components/Dashboard.tsx';
const AdminPage = lazy(() => import('./components/AdminPage.tsx'));
const ResultsManagerPage = lazy(() => import('./components/ResultsManagerPage.tsx'));
const ManageUsersPage = lazy(() => import('./components/ManageUsersPage.tsx'));
const ManageEntitiesPage = lazy(() => import('./components/ManageEntitiesPage.tsx'));
const ManageSchedulePage = lazy(() => import('./components/ManageSchedulePage.tsx'));
const ScoringSettingsPage = lazy(() => import('./components/ScoringSettingsPage.tsx'));
const AdminInvitationPage = lazy(() => import('./components/AdminInvitationPage.tsx'));
const DatabaseManagerPage = lazy(() => import('./components/DatabaseManagerPage.tsx'));
const AdminAnnouncementsPage = lazy(() => import('./components/AdminAnnouncementsPage.tsx'));
const SeasonControlPage = lazy(() => import('./components/admin/SeasonControlPage.tsx'));
import LeagueHubPage from './components/LeagueHubPage.tsx';
import SessionWarningModal from './components/SessionWarningModal.tsx';
import ErrorBoundary from './components/ErrorBoundary.tsx';
import { User, PickSelection, RaceResults, PointsSystem, Driver, Constructor, ScoringSettingsDoc, EventSchedule, LeaderboardCache, CancelledEventsState, Event } from './types.ts';
import { HomeIcon } from './components/icons/HomeIcon.tsx';
import { DonationIcon } from './components/icons/DonationIcon.tsx';
import { PicksIcon } from './components/icons/PicksIcon.tsx';
import { ProfileIcon } from './components/icons/ProfileIcon.tsx';
import { LeaderboardIcon } from './components/icons/LeaderboardIcon.tsx';
import { F1CarIcon } from './components/icons/F1CarIcon.tsx';
import { AdminIcon } from './components/icons/AdminIcon.tsx';
import { TrophyIcon } from './components/icons/TrophyIcon.tsx';
import { TrackIcon } from './components/icons/TrackIcon.tsx';
import { GarageIcon } from './components/icons/GarageIcon.tsx';
import { CalendarIcon } from './components/icons/CalendarIcon.tsx';
import { LeagueIcon } from './components/icons/LeagueIcon.tsx';
import { ChevronDownIcon } from './components/icons/ChevronDownIcon.tsx';
import { RACE_RESULTS, DEFAULT_POINTS_SYSTEM, DRIVERS, CONSTRUCTORS } from './constants.ts';
import {
  pathForPage, pageForPath, DEV_UI_PATH, REDIRECTS,
  isAdminTool, LOCKED_ADMIN_TOOLS, type AdminDestination,
} from './routes.ts';
import { copyright } from './brand.ts';
import { BrandMark } from './components/ui/BrandMark.tsx';
import { ThemeToggle } from './components/ui/ThemeToggle.tsx';
import { ThemeSwitch } from './components/ui/ThemeSwitch.tsx';
import { auth, db } from './services/firebase.ts';
import { onAuthStateChanged } from '@firebase/auth';
import { onSnapshot, doc } from '@firebase/firestore';
import { getUserProfile, getUserPicks, saveFormLocks, saveRaceResults, saveEventRaceResults, saveScoringSettings, saveLeagueEntities, getEventSchedules, getAllUsersAndPicks, DEFAULT_PAGE_SIZE, onCancelledEvents } from './services/firestoreService.ts';
import { submitPicks } from './services/callableService.ts';
import { submitPicksErrorMessage } from './services/submitPicksErrors.ts';
import { calculateScoreRollup } from './services/scoringService.ts';
import { parseSeasonConfig, parseSeasonCalendar, type SeasonConfig } from './services/seasonConfig.ts';
import { SeasonProvider } from './contexts/SeasonContext.tsx';
import { useSessionGuard } from './hooks/useSessionGuard.ts';
import { AppSkeleton } from './components/LoadingSkeleton.tsx';
import { useToast } from './contexts/ToastContext.tsx';
import { useMaintenanceMode } from './hooks/useMaintenanceMode.ts';
import RedFlagScreen from './components/RedFlagScreen.tsx';
import { useResultsAnnouncement } from './hooks/useResultsAnnouncement.ts';
import { useGeneralAnnouncement } from './hooks/useGeneralAnnouncement.ts';
import ResultsAnnouncementBanner from './components/ResultsAnnouncementBanner.tsx';
import GeneralAnnouncementBanner from './components/GeneralAnnouncementBanner.tsx';
import AdminMaintenanceBanner from './components/AdminMaintenanceBanner.tsx';


export type Page = 'home' | 'race' | 'picks' | 'leaderboard' | 'profile' | 'admin' | 'gp-results' | 'duesPayment' | 'league-hub';


// New SideNavItem component for desktop sidebar
interface SideNavItemProps {
  icon: React.FC<React.SVGProps<SVGSVGElement>>;
  label: string;
  page: Page;
  activePage: Page;
  setActivePage: (page: Page) => void;
  isParentActive?: boolean;
}

const SideNavItem: React.FC<SideNavItemProps> = ({ icon: Icon, label, page, activePage, setActivePage, isParentActive }) => {
  const isActive = isParentActive !== undefined ? isParentActive : activePage === page;
  return (
    <button
      onClick={() => setActivePage(page)}
      className={`flex items-center gap-4 px-3 py-3 rounded-lg transition-colors duration-200 w-full text-left ${
        isActive
          ? 'bg-accent-gray text-pure-white font-semibold'
          : 'text-highlight-silver hover:bg-accent-gray/50 hover:text-pure-white'
      }`}
    >
      <Icon className={`w-8 h-8 shrink-0 ${isActive ? 'text-primary-red' : ''}`} />
      <span className="text-base font-medium">{label}</span>
    </button>
  );
};

/** Shown while a lazily-loaded surface's chunk is in flight. */
const PageLoadingFallback: React.FC = () => (
  <div className="w-full h-full min-h-[50vh] flex items-center justify-center">
    <div className="w-10 h-10 rounded-full border-2 border-accent-gray border-t-primary-red animate-spin" />
  </div>
);

const isUserAdmin = (user: User | null) => {
    return !!user?.isAdmin;
};

const getUserRealName = (user: User | null) => {
    if (!user) return '';
    if (user.firstName || user.lastName) {
        return `${user.firstName || ''} ${user.lastName || ''}`.trim();
    }
    return user.displayName;
};

// New SideNav component for desktop view
const SideNav: React.FC<{ user: User | null; activePage: Page; navigateToPage: (page: Page) => void; handleLogout: () => void; livePoints: number }> = ({ user, activePage, navigateToPage, handleLogout, livePoints }) => {
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    // Close dropdown on click outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    return (
        <aside className="hidden md:flex flex-col w-72 bg-carbon-black border-r border-accent-gray p-4 shrink-0 h-screen overflow-y-auto custom-scrollbar">
            {/* Header / User Dropdown */}
            <div className="relative mb-4" ref={dropdownRef}>
                <button 
                    onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                    className={`flex items-center gap-3 w-full p-2 rounded-xl transition-all duration-200 border ${
                        isDropdownOpen 
                        ? 'bg-accent-gray/40 border-pure-white/10' 
                        : 'hover:bg-accent-gray/20 border-transparent'
                    }`}
                >
                   <F1CarIcon className="w-10 h-10 text-primary-red shrink-0" />
                   <div className="flex flex-col overflow-hidden text-left flex-1">
                       <span className="font-bold text-lg truncate leading-tight text-pure-white group-hover:text-primary-red transition-colors">{getUserRealName(user)}</span>
                       {user && (
                           <span className="text-[13px] text-highlight-silver font-mono mt-0.5">
                               #{user.rank || '-'} • {livePoints} pts
                           </span>
                       )}
                   </div>
                   <ChevronDownIcon className={`w-4 h-4 text-highlight-silver transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`} />
                </button>

                {/* Dropdown Menu */}
                {isDropdownOpen && (
                    <div className="absolute top-full left-0 right-0 mt-2 bg-carbon-black border border-pure-white/10 rounded-xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.8)] z-50 overflow-hidden animate-fade-in-down origin-top">
                        <div className="p-1">
                            <button 
                                onClick={() => { navigateToPage('profile'); setIsDropdownOpen(false); }}
                                className="w-full text-left px-4 py-3 text-sm font-semibold text-pure-white hover:bg-pure-white/10 rounded-lg flex items-center gap-3 transition-colors"
                            >
                                <ProfileIcon className="w-4 h-4 text-highlight-silver" />
                                Profile
                            </button>
                            <button 
                                onClick={() => { navigateToPage('league-hub'); setIsDropdownOpen(false); }}
                                className="w-full text-left px-4 py-3 text-sm font-semibold text-pure-white hover:bg-pure-white/10 rounded-lg flex items-center gap-3 transition-colors"
                            >
                                <LeagueIcon className="w-4 h-4 text-highlight-silver" />
                                League Hub
                            </button>
                            
                            <div className="h-px bg-pure-white/10 my-1 mx-2"></div>
                            
                            <button 
                                onClick={() => { handleLogout(); setIsDropdownOpen(false); }}
                                className="w-full text-left px-4 py-3 text-sm font-bold text-primary-red hover:bg-primary-red/10 rounded-lg flex items-center gap-3 transition-colors"
                            >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"></path></svg>
                                Log Out
                            </button>
                        </div>
                    </div>
                )}
            </div>

            <nav className="grow space-y-1">
                <SideNavItem icon={HomeIcon} label="Home" page="home" activePage={activePage} setActivePage={navigateToPage} />
                <SideNavItem
                    icon={PicksIcon}
                    label="Race"
                    page="race"
                    activePage={activePage}
                    setActivePage={navigateToPage}
                />
                <SideNavItem icon={LeaderboardIcon} label="Standings" page="leaderboard" activePage={activePage} setActivePage={navigateToPage} />

                {/* League holds the grid, membership, donations and support — Gate 11 folded them in. */}
                <SideNavItem 
                    icon={LeagueIcon} 
                    label="League" 
                    page="league-hub" 
                    activePage={activePage} 
                    setActivePage={navigateToPage} 
                />
                <SideNavItem icon={ProfileIcon} label="Profile" page="profile" activePage={activePage} setActivePage={navigateToPage} />

                {isUserAdmin(user) && (
                  <SideNavItem icon={AdminIcon} label="Admin" page="admin" activePage={activePage} setActivePage={navigateToPage} />
                )}

                {/* Sits under the last nav item — Admin for admins, Profile for everyone else —
                    rather than inside the account dropdown, so the current theme is visible
                    without opening anything. */}
                <div className="px-1 pt-3">
                  <ThemeSwitch />
                </div>
            </nav>
             
             <div className="mt-auto shrink-0 pt-4 pb-2">
                 {/* Copyright Section - Moved Here for Desktop Persistence */}
                 <div className="text-center opacity-30 pb-4">
                    <F1CarIcon className="w-8 h-8 mx-auto mb-2 text-pure-white" />
                    <p className="text-[10px] text-highlight-silver uppercase tracking-widest">{copyright()}</p>
                 </div>
             </div>
        </aside>
    );
};


const App: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  /**
   * True as soon as Firebase reports a signed-in user, before the profile document has
   * loaded. `isAuthenticated` deliberately waits for the profile; the league cache must
   * not, because it reads nothing user-specific.
   */
  const [hasSession, setHasSession] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [transitionVariant, setTransitionVariant] = useState(1);
  // Whether Firebase has told us yet if there is a session. Until it has, neither the app nor
  // the auth screen is the right answer, so nothing but the skeleton may render.
  const [authResolved, setAuthResolved] = useState(false);
  // A signed-in session whose profile document has not arrived within the grace period. The
  // loading gate stays shut — a slow profile is not a missing session — but the skeleton gains
  // a way out, so a signup that died half-written is not an eternal wait.
  const [profileStalled, setProfileStalled] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  // Gate 2: the URL is the source of truth for which surface is showing. Everything
  // downstream still receives `navigateToPage` under the old `setActivePage` prop name,
  // so no child component had to change.
  const activePage = pageForPath(location.pathname);
  const [targetEventId, setTargetEventId] = useState<string | null>(null);
  // Gate admin-1: which admin tool is open lives in the URL as /admin?tool=<name>, so Back,
  // reload and shared links all work. `dashboard` is the absence of the param. Children still
  // receive a function called `setAdminSubPage` with the same shape, so none of them changed.
  const adminToolParam = new URLSearchParams(location.search).get('tool');
  const adminSubPage: AdminDestination = isAdminTool(adminToolParam) ? adminToolParam : 'dashboard';
  const setAdminSubPage = (tool: AdminDestination) => {
    navigate(tool === 'dashboard' ? '/admin' : `/admin?tool=${tool}`);
  };
  const [seasonPicks, setSeasonPicks] = useState<{ [eventId: string]: PickSelection }>({});
  const [raceResults, setRaceResults] = useState<RaceResults>({});
  const [formLocks, setFormLocks] = useState<{ [eventId: string]: boolean }>({});
  const [eventSchedules, setEventSchedules] = useState<{ [eventId: string]: EventSchedule }>({});
  // The season calendar ships with empty lock times, so until this snapshot lands every event looks past.
  const [schedulesLoaded, setSchedulesLoaded] = useState(false);
  const [cancelledEvents, setCancelledEvents] = useState<CancelledEventsState | null>(null);
  // 'loading' until the first snapshot; null when the document is missing or malformed.
  const [seasonConfig, setSeasonConfig] = useState<SeasonConfig | null | 'loading'>('loading');
  const [calendarEvents, setCalendarEvents] = useState<Event[] | null | 'loading'>('loading');
  const [leaderboardResetToken, setLeaderboardResetToken] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  
  const { showToast } = useToast();
  
  // Maintenance Hook
  const { maintenance, loading: maintenanceLoading } = useMaintenanceMode();

  // Announcement Hooks
  const { announcement: resultsAnnouncement, shouldShow: showResultsBanner } = useResultsAnnouncement(user);
  const { announcement: generalAnnouncement, shouldShow: showGeneralBanner } = useGeneralAnnouncement(user);

  // League and Standings both scroll inside themselves on desktop. The four page names
  // Gate 11 retired into League are gone from here — `pageForPath` can no longer return them.
  const lockedDesktopPages: Page[] = [
      'leaderboard',
      'league-hub',
  ];

  /**
   * Only the Weekend calendar is locked. SchedulePage's calendar expects a fixed-height
   * parent and scrolls internally, while Picks sizes itself and Results renders the event
   * details as an ordinary block — both need the page to scroll normally.
   */
  const raceView = new URLSearchParams(location.search).get('view');
  const isLockedRaceView = activePage === 'race' && raceView === 'weekend';
  
  // FIX: Removed 'dashboard' from the locked layout logic to ensure the Admin Dashboard is scrollable.
  // Other data-heavy tables remain locked as they have internal scroll mechanisms.
  const isLockedLayout = lockedDesktopPages.includes(activePage) || isLockedRaceView || (
      activePage === 'admin' &&
      adminSubPage !== 'dashboard' &&
      LOCKED_ADMIN_TOOLS.includes(adminSubPage)
  );

  // Data Cache for Leaderboard to prevent redundant fetches on tab switch
  const [leaderboardCache, setLeaderboardCache] = useState<LeaderboardCache | null>(null);

  // Caches for the user profile snapshots to avoid race conditions and stale closures
  const publicProfileDataRef = useRef<{ rank?: number; totalPoints?: number } | null>(null);
  const userProfileDataRef = useRef<User | null>(null);
  /**
   * What the last `onAuthStateChanged` callback saw. The login celebration is for people who
   * actually just signed in, so it plays only on 'signed-out' → signed in. A session restored
   * on reload arrives as 'pending' → signed in and gets no overlay.
   *
   * A ref, not state: the auth effect has empty deps and must not resubscribe. Starting at
   * 'pending' is also what makes StrictMode's dev double-mount behave — the second subscribe
   * already reads 'signed-in', so it does not celebrate again.
   */
  const prevAuthRef = useRef<'pending' | 'signed-out' | 'signed-in'>('pending');
  // The champion confetti a real sign-in is owed. A ref, so claiming it re-renders nothing.
  const celebrationOwedRef = useRef(false);
  const takeCelebration = useCallback(() => {
      const owed = celebrationOwedRef.current;
      celebrationOwedRef.current = false;
      return owed;
  }, []);

  // Implement Session Security
  const onSessionExpired = useCallback(() => {
      showToast("Your session has expired. Please log in again.", 'info');
  }, [showToast]);
  const { showWarning, idleExpiryTime, continueSession, logout: sessionLogout } = useSessionGuard(user, onSessionExpired);

  // Scoring State
  const defaultSettings: ScoringSettingsDoc = {
      activeProfileId: 'default',
      profiles: [{ id: 'default', name: 'Default System', config: DEFAULT_POINTS_SYSTEM }]
  };
  const [scoringSettings, setScoringSettings] = useState<ScoringSettingsDoc>(defaultSettings);
  
  // Derived state for the currently active points system
  const activePointsSystem = useMemo(() => {
      const profile = scoringSettings.profiles.find(p => p.id === scoringSettings.activeProfileId);
      return profile ? profile.config : DEFAULT_POINTS_SYSTEM;
  }, [scoringSettings]);

  const cancelledEventIds = useMemo(() => {
      if (!cancelledEvents?.events) return new Set<string>();
      return new Set(Object.keys(cancelledEvents.events));
  }, [cancelledEvents]);

  // Dynamic Entities State
  const [allDrivers, setAllDrivers] = useState<Driver[]>(DRIVERS);
  const [allConstructors, setAllConstructors] = useState<Constructor[]>(CONSTRUCTORS);

  // Dynamic Events State - Merge static constants with DB overrides
  const mergedEvents = useMemo(() => {
      if (!Array.isArray(calendarEvents)) return [];
      return calendarEvents.map(e => {
          const sched = eventSchedules[e.id];
          const hasSprint = sched?.hasSprint !== undefined ? sched.hasSprint : e.hasSprint;
          
          // CRITICAL: Determine lock time based on the imported schedule data
          // Preference: customLockAt > sprintQualifying (if sprint) > qualifying
          let lockAt = e.lockAtUtc;
          if (sched) {
              lockAt = sched.customLockAt || (hasSprint ? (sched.sprintQualifying || sched.qualifying) : sched.qualifying) || e.lockAtUtc;
          }

          return {
              ...e,
              name: sched?.name || e.name,
              hasSprint,
              lockAtUtc: lockAt,
              softDeadlineUtc: lockAt, // Sync for now
              // The race itself, which is what "upcoming" is judged against. Falls back to the
              // lock time for events whose schedule has not been imported yet.
              raceAtUtc: sched?.race || lockAt
          };
      });
  }, [calendarEvents, eventSchedules]);

  // Calculate live points for the current user to ensure SideNav is always up to date
  const currentTotalPoints = useMemo(() => {
      if (!user || !seasonConfig || seasonConfig === 'loading') return 0;
      return calculateScoreRollup(seasonPicks, raceResults, activePointsSystem, allDrivers, seasonConfig.scoredEventIds, cancelledEventIds).totalPoints;
  }, [seasonPicks, raceResults, activePointsSystem, allDrivers, user, seasonConfig, cancelledEventIds]);

  // Centralized Data Fetch for Leaderboard (Standard Batch)
  const loadLeaderboard = useCallback(async (): Promise<boolean> => {
      try {
          const { users, allPicks, lastDoc, source } = await getAllUsersAndPicks();
          setLeaderboardCache({
              users,
              allPicks,
              source,
              lastUpdated: Date.now(),
              lastDoc // Store for further pagination if needed
          } as any);
          return true;
      } catch (e) {
          console.error("Failed to fetch leaderboard data", e);
          return false;
      }
  }, []);
  const fetchLeaderboardData = useCallback(async () => { await loadLeaderboard(); }, [loadLeaderboard]);

  /**
   * Warm the league cache as soon as someone is signed in. It is a single paged read of
   * `public_users` with the totals already baked in, and it is what Home's standings list and
   * the category rank tiles read from — none of which should be waiting on a trip to the
   * Standings page first.
   *
   * It retries because a one-shot read rejects outright while the client is offline, and
   * nothing else would ever ask again: Home and Standings would sit on their skeletons [PROD-09].
   */
  useEffect(() => {
    if (!hasSession || leaderboardCache) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const attempt = async (retryIn: number) => {
      if (await loadLeaderboard() || cancelled) return;
      timer = setTimeout(() => attempt(Math.min(retryIn * 2, 30000)), retryIn);
    };
    attempt(2000);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [hasSession, leaderboardCache, loadLeaderboard]);

  // The league cache is a one-off read, so a season step (conclude, start new season, open)
  // would leave every open tab showing the old season's standings on Home until someone
  // visited Standings. Drop it whenever the season's id or status changes; the warm-up effect
  // above refetches and the Standings page reloads from the new cache.
  const seasonKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (seasonConfig === 'loading' || !seasonConfig) return;
    const key = `${seasonConfig.seasonId}:${seasonConfig.status}`;
    if (seasonKeyRef.current !== null && seasonKeyRef.current !== key) {
      setLeaderboardCache(null);
    }
    seasonKeyRef.current = key;
  }, [seasonConfig]);

  useEffect(() => {
    let unsubscribeResults = () => {};
    let unsubscribeLocks = () => {};
    let unsubscribeProfile = () => {};
    let unsubscribePicks = () => {}; // NEW: Separate listener for picks
    let unsubscribePoints = () => {};
    let unsubscribeSchedules = () => {};
    let unsubscribePublicProfile = () => {};
    let unsubscribeCancelled = () => {};
    let unsubscribeSeasonConfig = () => {};
    let unsubscribeCalendar = () => {};
    let unsubscribeEntities = () => {};

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      unsubscribeResults();
      unsubscribeLocks();
      unsubscribeProfile();
      unsubscribePicks();
      unsubscribePoints();
      unsubscribeSchedules();
      unsubscribePublicProfile();
      unsubscribeCancelled();
      unsubscribeSeasonConfig();
      unsubscribeCalendar();
      unsubscribeEntities();

      // Clear caches on auth change
      publicProfileDataRef.current = null;
      userProfileDataRef.current = null;

      setAuthResolved(true);

      if (firebaseUser) {
        // Only a real sign-in gets the celebration. A restored session on reload comes through
        // here too, and playing the overlay for it cost every reload 2.2 seconds.
        const isFreshSignIn = prevAuthRef.current === 'signed-out';
        prevAuthRef.current = 'signed-in';

        if (isFreshSignIn) {
            setTransitionVariant(Math.floor(Math.random() * 3) + 1); // Randomize Variant 1-3
            setIsTransitioning(true);
            celebrationOwedRef.current = true;
        }
        setIsLoading(true);
        // Before the profile arrives, so the league cache fetch runs alongside it.
        setHasSession(true);

        setProfileStalled(false);
        // Grace period for the profile document. This used to release the loading gate, which
        // dropped a valid session on the auth screen whenever Firestore was slow — and the
        // profile listener, still attached, then logged them straight back in. Now it only
        // offers retry / sign-out; the listener below still lets them in the moment it lands.
        const safetyTimeout = setTimeout(() => {
            setIsTransitioning(false);
            setProfileStalled(true);
        }, 10000);

        // Listener 1: User Profile (Details).
        const profileRef = doc(db, 'users', firebaseUser.uid);
        unsubscribeProfile = onSnapshot(profileRef, async (profileSnap) => {
          if (profileSnap.exists()) {
            // Admin is the token's custom claim, never the profile field: a member can write their
            // own profile. The field is only a mirror, so when the two disagree the token is stale
            // (a role was just granted or revoked) and one forced refresh brings it up to date.
            const mirroredAdmin = profileSnap.data().isAdmin === true;
            let isAdmin = false;
            try {
              let claims = (await firebaseUser.getIdTokenResult()).claims;
              if ((claims.admin === true) !== mirroredAdmin) {
                claims = (await firebaseUser.getIdTokenResult(true)).claims;
              }
              isAdmin = claims.admin === true;
            } catch (error) {
              // An expired token cannot be refreshed offline. Letting that reject here would leave
              // the app on its skeleton [PROD-09]; a member view until the next snapshot is safe.
              console.warn('Could not read the admin claim; continuing as a member.', error);
            }
            // The awaits above yield: do not resurrect a session that signed out meanwhile.
            if (auth.currentUser?.uid !== firebaseUser.uid) return;
            const userProfile = { id: firebaseUser.uid, ...profileSnap.data(), isAdmin } as User;
            userProfileDataRef.current = userProfile;
            
            const publicData = publicProfileDataRef.current;
            setUser({
                ...userProfile,
                rank: publicData ? publicData.rank : undefined,
                totalPoints: publicData ? publicData.totalPoints : undefined
            });
            
            // Only set authenticated once profile is loaded
            setIsAuthenticated(true);
            setIsLoading(false);
            setProfileStalled(false);
            
            clearTimeout(safetyTimeout);
            setTimeout(() => setIsTransitioning(false), 2200);
          }
          // No `else`: registerMember writes the profile before the client signs in, but a first
          // snapshot can still arrive empty from cache; the listener fires again when the server
          // copy lands, and the grace period above offers the way out when it never does.
        });

        // A listener, not a one-shot read: getDoc rejects while the client is offline, and when
        // it was awaited here that rejection ended this callback before any listener below was
        // attached, leaving the app on its skeleton [PROD-09].
        const entitiesRef = doc(db, 'app_state', 'entities');
        unsubscribeEntities = onSnapshot(entitiesRef, (docSnap) => {
            const { fromCache } = docSnap.metadata;
            if (docSnap.exists()) {
                const entities = docSnap.data() as { drivers: Driver[], constructors: Constructor[] };
                setAllDrivers(entities.drivers);
                setAllConstructors(entities.constructors);
            } else if (!fromCache) {
                saveLeagueEntities(DRIVERS, CONSTRUCTORS);
            }
        }, (error) => console.error("Firestore listener error (entities):", error));

        const schedulesRef = doc(db, 'app_state', 'event_schedules');
        unsubscribeSchedules = onSnapshot(schedulesRef, (docSnap) => {
            if (docSnap.exists()) {
                setEventSchedules(docSnap.data() as { [eventId: string]: EventSchedule });
            }
            setSchedulesLoaded(true);
        });

        const resultsRef = doc(db, 'app_state', 'race_results');
        unsubscribeResults = onSnapshot(resultsRef, (docSnap) => {
          if (docSnap.exists() && Object.keys(docSnap.data()).length > 0) {
            setRaceResults(docSnap.data() as RaceResults);
          } else if (!docSnap.metadata.fromCache) {
            // A client that starts offline gets a fromCache snapshot saying the doc does not
            // exist. Seeding from that queues a write that lands on reconnect over live data.
            saveRaceResults(RACE_RESULTS);
          }
        });

        const locksRef = doc(db, 'app_state', 'form_locks');
        unsubscribeLocks = onSnapshot(locksRef, (docSnap) => {
            const { fromCache } = docSnap.metadata;
            if (docSnap.exists()) {
                setFormLocks(docSnap.data());
            } else if (!fromCache) {
                saveFormLocks({});
            }
        });

        const pointsRef = doc(db, 'app_state', 'scoring_config');
        unsubscribePoints = onSnapshot(pointsRef, (docSnap) => {
            const { fromCache } = docSnap.metadata;
            if (docSnap.exists()) {
                const data = docSnap.data();
                if (data.profiles && Array.isArray(data.profiles)) {
                    setScoringSettings(data as ScoringSettingsDoc);
                } else {
                    const migratedSettings: ScoringSettingsDoc = {
                        activeProfileId: 'legacy',
                        profiles: [{ id: 'legacy', name: 'Legacy Config', config: data as PointsSystem }]
                    };
                    setScoringSettings(migratedSettings);
                }
            } else if (!fromCache) {
                saveScoringSettings(defaultSettings);
            }
        });

        const publicProfileRef = doc(db, 'public_users', firebaseUser.uid);
        unsubscribePublicProfile = onSnapshot(publicProfileRef, (snap) => {
            if (snap.exists()) {
                const data = snap.data();
                const safeRank = (typeof data.rank === 'number' && data.rank !== 999)
                    ? data.rank
                    : undefined;
                publicProfileDataRef.current = { rank: safeRank, totalPoints: data.totalPoints };
                
                setUser(prev => {
                    const currentProfile = userProfileDataRef.current || prev;
                    if (currentProfile && currentProfile.id === firebaseUser.uid) {
                        return {
                            ...currentProfile,
                            rank: safeRank,
                            totalPoints: data.totalPoints
                        };
                    }
                    return prev;
                });
            }
        });

        const cancelledRef = doc(db, 'app_state', 'cancelled_events');
        unsubscribeCancelled = onSnapshot(cancelledRef, (docSnap) => {
            if (docSnap.exists()) {
                setCancelledEvents(docSnap.data() as CancelledEventsState);
            } else {
                setCancelledEvents(null);
            }
        }, (error) => console.error("Firestore listener error (cancelled_events):", error));

        const seasonConfigRef = doc(db, 'season_config', 'current');
        unsubscribeSeasonConfig = onSnapshot(seasonConfigRef, (docSnap) => {
            const parsed = docSnap.exists() ? parseSeasonConfig(docSnap.data()) : null;
            if (!parsed) console.error('season_config/current is missing or malformed.');
            setSeasonConfig(parsed);
        }, (error) => {
            // A refused read must end the skeleton too, or the app hangs on it forever.
            console.error("Firestore listener error (season_config):", error);
            setSeasonConfig(null);
        });

        const calendarRef = doc(db, 'app_state', 'season_calendar');
        unsubscribeCalendar = onSnapshot(calendarRef, (docSnap) => {
            const parsed = docSnap.exists() ? parseSeasonCalendar(docSnap.data()) : null;
            if (!parsed) console.error('app_state/season_calendar is missing or malformed.');
            setCalendarEvents(parsed);
        }, (error) => {
            console.error("Firestore listener error (season_calendar):", error);
            setCalendarEvents(null);
        });

        // Listener 2: User Picks (Realtime Penalties/Selections)
        const picksRef = doc(db, 'userPicks', firebaseUser.uid);
        unsubscribePicks = onSnapshot(picksRef, (picksSnap) => {
            if (picksSnap.exists()) {
                setSeasonPicks(picksSnap.data() as { [eventId: string]: PickSelection });
            }
        });

      } else {
        prevAuthRef.current = 'signed-out';
        celebrationOwedRef.current = false;
        setUser(null);
        setSeasonPicks({});
        setRaceResults({});
        setFormLocks({});
        setEventSchedules({});
        setSchedulesLoaded(false);
        setScoringSettings(defaultSettings);
        setLeaderboardCache(null);
        setAllDrivers(DRIVERS);
        setAllConstructors(CONSTRUCTORS);
        setCancelledEvents(null);
        setSeasonConfig('loading');
        setCalendarEvents('loading');
        setIsAuthenticated(false);
        setHasSession(false);
        setIsLoading(false);
        setIsTransitioning(false);
        setProfileStalled(false);
      }
    });
    
    return () => {
      unsubscribeAuth();
      unsubscribeResults();
      unsubscribeLocks();
      unsubscribeProfile();
      unsubscribePicks();
      unsubscribePoints();
      unsubscribeSchedules();
      unsubscribePublicProfile();
      unsubscribeCancelled();
      unsubscribeSeasonConfig();
      unsubscribeCalendar();
      unsubscribeEntities();
    };
  }, []);

  // Old links and open tabs land on the surface that absorbed them.
  useEffect(() => {
    const target = REDIRECTS[location.pathname];
    if (target) navigate(target, { replace: true });
  }, [location.pathname, navigate]);

  useEffect(() => {
    if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
    }
    window.scrollTo(0, 0);
  }, [location.pathname, adminSubPage]);

  // Rethrows so PicksForm only shows "locked in" once the server has accepted the lineup.
  const handlePicksSubmit = async (eventId: string, picks: PickSelection): Promise<void> => {
    if (!user) throw new Error('Not signed in');
    try {
      await submitPicks(eventId, picks);
      const eventName = mergedEvents.find(e => e.id === eventId)?.name ?? 'this event';
      showToast(`Picks for the ${eventName} are locked in.`, 'success');
    } catch (error) {
      console.error("Failed to submit picks:", error);
      showToast(submitPicksErrorMessage(error, navigator.onLine), 'error');
      throw error;
    }
  };
  
  const handleLogout = async () => {
    try {
      await sessionLogout();
    } catch (error) {
      console.error("Logout error", error);
    }
  };

  const handleResultsUpdate = async (eventId: string, results: any) => {
    try {
      await saveEventRaceResults(eventId, results, raceResults);
    } catch (error) {
      console.error("Failed to save race results:", error);
      throw error;
    }
  };
  
  const handleToggleFormLock = async (eventId: string) => {
    const originalLocks = { ...formLocks };
    const newLocks = { ...formLocks, [eventId]: !formLocks[eventId] };
    setFormLocks(newLocks); 

    try {
      await saveFormLocks(newLocks);
    } catch (error) {
      console.error("Failed to save form locks:", error);
      showToast(`Error: Could not update lock status for ${eventId}.`, 'error');
      setFormLocks(originalLocks);
    }
  };

  const handleEntitiesUpdate = (newDrivers: Driver[], newConstructors: Constructor[]) => {
    setAllDrivers(newDrivers);
    setAllConstructors(newConstructors);
  };

  const handleScheduleUpdate = async () => {
      const schedules = await getEventSchedules();
      setEventSchedules(schedules);
  };

  const navigateToPage = (page: Page, params?: { eventId?: string; search?: string }) => {
    if (page === 'leaderboard' && activePage === 'leaderboard') {
        setLeaderboardResetToken(prev => prev + 1);
    }

    if (params?.eventId) {
        setTargetEventId(params.eventId);
    } else {
        setTargetEventId(null);
    }
    // `search` targets a specific view within a page — the category tiles use it to land on
    // their own slice of Insights. It replaces any query the page would default to.
    navigate(params?.search ? `${pathForPage(page).split('?')[0]}?${params.search}` : pathForPage(page));
  };

  const renderPage = () => {
    // Primitive gallery: admin-only, never linked from the app's navigation.
    if (location.pathname === DEV_UI_PATH) {
      return isUserAdmin(user) ? <DevUiGallery /> : null;
    }
    switch (activePage) {
      case 'home':
        return <Dashboard 
            user={user} 
            setActivePage={navigateToPage} 
            raceResults={raceResults} 
            pointsSystem={activePointsSystem} 
            allDrivers={allDrivers} 
            allConstructors={allConstructors} 
            events={mergedEvents} 
            schedulesLoaded={schedulesLoaded}
            cancelledEventIds={cancelledEventIds}
            seasonPicks={seasonPicks}
            leaderboardCache={leaderboardCache}
            introPlaying={isTransitioning} takeCelebration={takeCelebration}
        />;
      case 'race':
        return <RacePage
            user={user}
            seasonPicks={seasonPicks}
            onPicksSubmit={handlePicksSubmit}
            formLocks={formLocks}
            pointsSystem={activePointsSystem}
            allDrivers={allDrivers}
            allConstructors={allConstructors}
            events={mergedEvents}
            cancelledEventIds={cancelledEventIds}
            schedules={eventSchedules}
            raceResults={raceResults}
            onRefresh={handleScheduleUpdate}
            setActivePage={navigateToPage}
            targetEventId={targetEventId}
        />;
      case 'leaderboard':
        return <LeaderboardPage 
            currentUser={user} 
            seasonPicks={seasonPicks}
            raceResults={raceResults} 
            pointsSystem={activePointsSystem} 
            allDrivers={allDrivers} 
            allConstructors={allConstructors} 
            events={mergedEvents}
            leaderboardCache={leaderboardCache}
            refreshLeaderboard={fetchLeaderboardData}
            resetToken={leaderboardResetToken}
            cancelledEventIds={cancelledEventIds}
        />;
      case 'league-hub':
        return <LeagueHubPage user={user} />;
      case 'profile':
        if(user) return <ProfilePage user={user} seasonPicks={seasonPicks} raceResults={raceResults} pointsSystem={activePointsSystem} allDrivers={allDrivers} allConstructors={allConstructors} setActivePage={navigateToPage} events={mergedEvents} cancelledEventIds={cancelledEventIds} leaderboardCache={leaderboardCache} />;
        return null;
      case 'admin':
        if (!isUserAdmin(user)) {
            return <Dashboard user={user} setActivePage={navigateToPage} raceResults={raceResults} pointsSystem={activePointsSystem} allDrivers={allDrivers} allConstructors={allConstructors} events={mergedEvents} schedulesLoaded={schedulesLoaded} cancelledEventIds={cancelledEventIds} seasonPicks={seasonPicks} leaderboardCache={leaderboardCache} introPlaying={isTransitioning} takeCelebration={takeCelebration} />;
        }
        switch (adminSubPage) {
            case 'dashboard':
                return <AdminPage setAdminSubPage={setAdminSubPage} user={user} events={mergedEvents} raceResults={raceResults} cancelledEventIds={cancelledEventIds} maintenanceOn={!!maintenance?.enabled} />;
            case 'results':
                return <ResultsManagerPage 
                          raceResults={raceResults} 
                          onResultsUpdate={handleResultsUpdate} 
                          setAdminSubPage={setAdminSubPage} 
                          allDrivers={allDrivers} 
                          allConstructors={allConstructors} 
                          formLocks={formLocks} 
                          onToggleLock={handleToggleFormLock} 
                          activePointsSystem={activePointsSystem} 
                          events={mergedEvents}
                          adminId={user?.id || ''}
                          adminName={user?.displayName || 'Admin'}
                          cancelledEventIds={cancelledEventIds}
                       />;
            case 'manage-users':
                return <ManageUsersPage setAdminSubPage={setAdminSubPage} raceResults={raceResults} pointsSystem={activePointsSystem} allDrivers={allDrivers} allConstructors={allConstructors} events={mergedEvents} cancelledEventIds={cancelledEventIds} />;
            case 'scoring':
                return <ScoringSettingsPage settings={scoringSettings} setAdminSubPage={setAdminSubPage} />;
            case 'entities':
                return <ManageEntitiesPage setAdminSubPage={setAdminSubPage} currentDrivers={allDrivers} currentConstructors={allConstructors} onUpdateEntities={handleEntitiesUpdate} />;
            case 'schedule':
                return <ManageSchedulePage setAdminSubPage={setAdminSubPage} events={calendarEvents as Event[]} existingSchedules={eventSchedules} onScheduleUpdate={handleScheduleUpdate} />;
            case 'invitations':
                return <AdminInvitationPage setAdminSubPage={setAdminSubPage} user={user} />;
            case 'database':
                return <DatabaseManagerPage setAdminSubPage={setAdminSubPage} />;
            case 'season':
                return <SeasonControlPage setAdminSubPage={setAdminSubPage} />;
            case 'announcements':
                return <AdminAnnouncementsPage setAdminSubPage={setAdminSubPage} user={user} events={mergedEvents} raceResults={raceResults} cancelledEventIds={cancelledEventIds} />;
            default:
                return <AdminPage setAdminSubPage={setAdminSubPage} user={user} events={mergedEvents} raceResults={raceResults} cancelledEventIds={cancelledEventIds} maintenanceOn={!!maintenance?.enabled} />;
        }
      default:
        return <Dashboard user={user} setActivePage={navigateToPage} raceResults={raceResults} pointsSystem={activePointsSystem} allDrivers={allDrivers} allConstructors={allConstructors} events={mergedEvents} schedulesLoaded={schedulesLoaded} cancelledEventIds={cancelledEventIds} seasonPicks={seasonPicks} leaderboardCache={leaderboardCache} introPlaying={isTransitioning} takeCelebration={takeCelebration} />;
    }
  };
  
  // Nothing renders until Firebase says whether there is a session. Painting the auth screen
  // on a maybe is what used to flash the sign-in form on every reload.
  if (!authResolved || maintenanceLoading) {
    return <AppSkeleton />;
  }

  // Signed in, but the profile document is still in flight — skeleton, never the auth screen.
  // Past the grace period the skeleton stays, with a way out on top of it.
  if (auth.currentUser && isLoading) {
    if (!profileStalled) return <AppSkeleton />;
    return (
      <>
        <AppSkeleton />
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-carbon-black/60 p-4">
          <div role="alertdialog" aria-labelledby="profile-stalled-title" className="w-full max-w-sm rounded-2xl border border-pure-white/10 bg-accent-gray/40 backdrop-blur-md p-6 text-center">
            <h2 id="profile-stalled-title" className="text-lg font-black uppercase italic text-pure-white">Still connecting…</h2>
            <p className="mt-2 text-sm text-highlight-silver">Your profile is taking longer than usual to load. You can keep waiting, retry, or sign out.</p>
            <div className="mt-6 flex flex-col gap-3">
              <button type="button" onClick={() => window.location.reload()} className="w-full bg-primary-red hover:opacity-90 text-pure-white font-bold py-3 px-4 rounded-lg shadow-lg shadow-primary-red/20">Retry</button>
              <button type="button" onClick={handleLogout} className="w-full border border-pure-white/10 hover:bg-pure-white/5 text-ghost-white font-bold py-3 px-4 rounded-lg">Sign out</button>
            </div>
          </div>
        </div>
      </>
    );
  }

  // Maintenance Mode Check
  if (maintenance?.enabled && user && !user.isAdmin) {
      return <RedFlagScreen message={maintenance.message} />;
  }

  // The season documents define what exists at all; without them there is nothing to show.
  if (isAuthenticated && (seasonConfig === 'loading' || calendarEvents === 'loading')) {
    return <AppSkeleton />;
  }
  if (isAuthenticated && (!seasonConfig || !calendarEvents)) {
    return <RedFlagScreen message="The season calendar is unavailable. The league admins have been notified." />;
  }

  const appContent = (
    <div className="fixed inset-0 bg-carbon-black text-ghost-white flex flex-col md:flex-row overflow-hidden">
      <SideNav user={user} activePage={activePage} navigateToPage={navigateToPage} handleLogout={handleLogout} livePoints={currentTotalPoints} />
      
      <div className="flex-1 flex flex-col h-full relative overflow-hidden">
        
        {/* Admin Maintenance Banner */}
        {maintenance?.enabled && user?.isAdmin && (
            <div className="sticky top-0 z-[100]">
                <AdminMaintenanceBanner adminId={user.id} />
            </div>
        )}

        {showResultsBanner && resultsAnnouncement && user && (
            <div className="sticky top-0 z-[99]">
                <ResultsAnnouncementBanner 
                    announcement={resultsAnnouncement} 
                    userId={user.id}
                    setActivePage={navigateToPage as any} // Cast to allow specific page type
                />
            </div>
        )}

        {showGeneralBanner && generalAnnouncement && user && (
            <div className="sticky top-0 z-[98]">
                <GeneralAnnouncementBanner 
                    announcement={generalAnnouncement} 
                    userId={user.id}
                />
            </div>
        )}

        <header className="relative py-4 px-6 grid grid-cols-3 items-center bg-carbon-black/50 backdrop-blur-sm border-b border-accent-gray md:hidden shrink-0 z-50">
         {user ? (
           <>
             <div className="flex items-center gap-3 justify-self-start">
               <div onClick={() => navigateToPage('home')} className="cursor-pointer">
                 <F1CarIcon className="w-10 h-10 text-primary-red" aria-hidden="true" />
               </div>
               {/* Admins carry an extra gear icon on the right, which pushed the toggle into the name on narrow phones. */}
               {isUserAdmin(user) && <ThemeToggle />}
             </div>
             <div className="text-center justify-self-center">
                <span className="font-semibold text-lg truncate">{getUserRealName(user)}</span>
             </div>
             <div className="flex items-center gap-3 justify-self-end">
               {!isUserAdmin(user) && <ThemeToggle />}
               {isUserAdmin(user) && (
                 <button
                   onClick={() => navigateToPage('admin')}
                   aria-label="Admin"
                   className={`transition-colors ${activePage === 'admin' ? 'text-primary-red' : 'text-highlight-silver hover:text-primary-red'}`}
                 >
                   <AdminIcon className="w-6 h-6" />
                 </button>
               )}
               <button onClick={handleLogout} className="text-sm font-medium text-highlight-silver hover:text-primary-red transition-colors">
                 Log Out
               </button>
             </div>
           </>
         ) : (
           <div onClick={() => navigateToPage('home')} className="flex items-center gap-2 cursor-pointer col-span-3 justify-center">
             <BrandMark size="md" />
           </div>
         )}
        </header>

        <div 
            ref={scrollContainerRef} 
            className={`relative flex-1 overflow-y-auto pb-[calc(6rem+env(safe-area-inset-bottom))] ${isLockedLayout ? 'md:overflow-hidden md:pb-0' : 'md:pb-8'}`}
        >
            <div className="absolute inset-0 bg-carbon-fiber opacity-10 pointer-events-none fixed"></div>
            
            <main className={`relative p-4 md:p-8 ${isLockedLayout ? 'h-full' : 'min-h-full'}`}>
                <ErrorBoundary 
                  onReset={() => {
                    navigateToPage('home');
                    window.location.reload();
                  }}
                >
                    <Suspense fallback={<PageLoadingFallback />}>
                      {renderPage()}
                    </Suspense>
                </ErrorBoundary>
            </main>
        </div>

        <nav className="absolute bottom-0 left-0 right-0 bg-carbon-black/90 backdrop-blur-lg border-t border-accent-gray/50 grid grid-cols-5 md:hidden z-50 pb-safe">
            <NavItem icon={HomeIcon} label="Home" page="home" activePage={activePage} setActivePage={navigateToPage} />
            <NavItem icon={PicksIcon} label="Race" page="race" activePage={activePage} setActivePage={navigateToPage} />
            <NavItem icon={LeaderboardIcon} label="Standings" page="leaderboard" activePage={activePage} setActivePage={navigateToPage} />
            <NavItem icon={LeagueIcon} label="League" page="league-hub" activePage={activePage} setActivePage={navigateToPage} />
            <NavItem icon={ProfileIcon} label="Profile" page="profile" activePage={activePage} setActivePage={navigateToPage} />
        </nav>

        <SessionWarningModal 
            isOpen={showWarning} 
            expiryTime={idleExpiryTime} 
            onContinue={continueSession} 
            onLogout={handleLogout} 
        />
      </div>

      {/* Full Page Transition Overlay (Logging In) */}
      {isTransitioning && (
          <div className="fixed inset-0 z-[1000] bg-carbon-black flex items-center justify-center p-8 animate-fade-in">
              <div className="absolute inset-0 bg-carbon-fiber opacity-20"></div>
              
              {/* Version 1: Race Comms (Red) */}
              {transitionVariant === 1 && (
                  <div className="relative flex flex-col items-center text-center">
                      <div className="bg-primary-red/10 p-12 rounded-full border border-primary-red/30 shadow-[0_0_100px_rgba(218,41,28,0.2)] mb-12">
                          <F1CarIcon className="w-32 h-32 text-primary-red animate-pulse" />
                      </div>
                      <h2 className="text-4xl font-black text-pure-white italic uppercase tracking-tighter mb-4 animate-peek-up">
                          Initiating Race Comms...
                      </h2>
                      <div className="w-64 h-1 bg-pure-white/5 rounded-full overflow-hidden">
                          <div className="h-full bg-primary-red animate-progress-fill rounded-full"></div>
                      </div>
                      <p className="text-highlight-silver text-xs font-mono uppercase tracking-[0.3em] mt-6 opacity-60">
                          Syncing telemetry data with league server
                      </p>
                  </div>
              )}

              {/* Version 2: Pit Stop (Yellow) */}
              {transitionVariant === 2 && (
                  <div className="relative flex flex-col items-center text-center">
                      <div className="bg-yellow-500/10 p-12 rounded-full border border-yellow-500/30 shadow-[0_0_100px_rgba(234,179,8,0.2)] mb-12">
                          <GarageIcon className="w-32 h-32 text-yellow-500 animate-pulse" />
                      </div>
                      <h2 className="text-4xl font-black text-pure-white italic uppercase tracking-tighter mb-4 animate-peek-up">
                          Box. Box. Box.
                      </h2>
                      <div className="w-64 h-1 bg-pure-white/5 rounded-full overflow-hidden">
                          <div className="h-full bg-yellow-500 animate-progress-fill rounded-full"></div>
                      </div>
                      <p className="text-highlight-silver text-xs font-mono uppercase tracking-[0.3em] mt-6 opacity-60">
                          Fitting Soft Tyres for the final stint
                      </p>
                  </div>
              )}

              {/* Version 3: Fast Lap / Strategy (Purple) */}
              {transitionVariant === 3 && (
                  <div className="relative flex flex-col items-center text-center">
                      <div className="bg-purple-500/10 p-12 rounded-full border border-purple-500/30 shadow-[0_0_100px_rgba(168,85,247,0.2)] mb-12">
                          <TrackIcon className="w-32 h-32 text-purple-500 animate-pulse" />
                      </div>
                      <h2 className="text-4xl font-black text-pure-white italic uppercase tracking-tighter mb-4 animate-peek-up">
                          Push. Push. P1 in sight...
                      </h2>
                      <div className="w-64 h-1 bg-pure-white/5 rounded-full overflow-hidden">
                          <div className="h-full bg-purple-500 animate-progress-fill rounded-full"></div>
                      </div>
                      <p className="text-highlight-silver text-xs font-mono uppercase tracking-[0.3em] mt-6 opacity-60">
                          Overtake mode engaged. Time to hunt them down!
                      </p>
                  </div>
              )}
          </div>
      )}
    </div>
  );

  const authFlow = (
    <div className="min-h-screen bg-carbon-black text-pure-white flex items-center justify-center p-4">
      <AuthScreen />
    </div>
  );
  
  return isAuthenticated && seasonConfig && seasonConfig !== 'loading'
    ? <SeasonProvider season={seasonConfig}>{appContent}</SeasonProvider>
    : authFlow;
};

interface NavItemProps {
  icon: React.FC<React.SVGProps<SVGSVGElement>>;
  label: string;
  page: Page;
  activePage: Page;
  setActivePage: (page: Page) => void;
  /** Keeps the tab lit for the retired destinations a surface absorbed. */
  isParentActive?: boolean;
}

const NavItem: React.FC<NavItemProps> = ({ icon: Icon, label, page, activePage, setActivePage, isParentActive }) => {
  const isActive = isParentActive !== undefined ? isParentActive : activePage === page;
  return (
    <button
      onClick={() => setActivePage(page)}
      className={`flex flex-col items-center justify-center w-full pt-3 pb-2 transition-colors duration-200 active:scale-95 ${isActive ? 'text-primary-red' : 'text-highlight-silver hover:text-pure-white'}`}
    >
      <Icon className="w-6 h-6 mb-1" />
      <span className="text-[10px] font-medium tracking-tight">{label}</span>
    </button>
  );
};


export default App;
