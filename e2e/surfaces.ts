import type { Locator, Page } from '@playwright/test';
import { openAccountMenu, openEditProfile, openLineupReview, openOptionSheet } from './lib/capture-steps.ts';

export type Role = 'member' | 'admin' | 'anon';

export type Surface = {
  id: string;            // kebab-case, unique; used in file names
  path: string;          // URL path and query, starting with '/'
  role: Role;
  entries: string[];     // repo-relative components; selection follows their imports
  ready?: (page: Page) => Locator;   // an element to wait for after the default settle
  steps?: (page: Page) => Promise<void>;  // clicks after sign-in, before ready; must never confirm or save
  mask?: (page: Page) => Locator[];  // regions that differ between two runs of identical code (say why)
  overflowAllowancePx?: number;      // a known app overflow, tolerated up to this width until fixed (say why)
};

// Mirrors of app values; lib/surfaces.test.ts fails when either drifts from the app source.
export const STANDINGS_VIEWS = ['standings', 'executive', 'popular', 'entities', 'insights', 'p22'] as const;
export const ADMIN_TOOLS = ['results', 'manage-users', 'scoring', 'entities', 'schedule', 'invitations', 'database', 'announcements', 'season'] as const;

const ADMIN_TOOL_ENTRY: Record<(typeof ADMIN_TOOLS)[number], string> = {
  results: 'components/ResultsManagerPage.tsx',
  'manage-users': 'components/ManageUsersPage.tsx',
  scoring: 'components/ScoringSettingsPage.tsx',
  entities: 'components/ManageEntitiesPage.tsx',
  schedule: 'components/ManageSchedulePage.tsx',
  invitations: 'components/AdminInvitationPage.tsx',
  database: 'components/DatabaseManagerPage.tsx',
  announcements: 'components/AdminAnnouncementsPage.tsx',
  season: 'components/admin/SeasonControlPage.tsx',
};

const RACE = 'components/RacePage.tsx';
const STANDINGS = 'components/LeaderboardPage.tsx';
const LEAGUE = 'components/LeagueHubPage.tsx';
// The season archived on staging. The Hall of Fame lists it, and `&season=` opens its detail.
const ARCHIVED_SEASON = '2026';
// The P22 card replaces a placeholder the default settle does not know. In the list it arrives with
// a second read of the standings, and in the detail with the final standings themselves.
const p22Award = (p: Page): Locator => p.getByText('The P22 Award · Wooden spoon').first();

export const SURFACES: Surface[] = [
  { id: 'signin', path: '/', role: 'anon', entries: ['components/AuthScreen.tsx'] },
  { id: 'home', path: '/', role: 'member', entries: ['components/Dashboard.tsx'] },
  { id: 'race-picks', path: '/race?view=picks', role: 'member', entries: [RACE] },
  { id: 'race-weekend', path: '/race?view=weekend', role: 'member', entries: [RACE] },
  { id: 'race-results', path: '/race?view=results', role: 'member', entries: [RACE] },
  { id: 'race-picks-sheet', path: '/race?view=picks', role: 'member', entries: [RACE], steps: openOptionSheet, ready: (p) => p.getByRole('dialog') },
  { id: 'race-picks-review', path: '/race?view=picks', role: 'member', entries: [RACE], steps: openLineupReview, ready: (p) => p.getByRole('dialog').filter({ hasText: 'Review Lineup' }) },
  ...STANDINGS_VIEWS.map((v): Surface => ({
    id: v === 'standings' ? 'standings' : `standings-${v}`,
    path: v === 'standings' ? '/standings' : `/standings?view=${v}`,
    role: 'member',
    entries: [STANDINGS],
    ...(v === 'popular' ? { ready: (p: Page) => p.getByRole('heading', { name: 'Trends', level: 2 }) } : {}),
    // PageHeader's h1 is whitespace-nowrap, and "PERFORMANCE INSIGHTS" is 7px wider than a 390px
    // screen, so the main scroller swipes sideways on mobile. Remove once the header can wrap.
    ...(v === 'insights' ? { overflowAllowancePx: 7 } : {}),
  })),
  { id: 'standings-rules', path: '/standings?rules=1', role: 'member', entries: [STANDINGS] },
  { id: 'league', path: '/league', role: 'member', entries: [LEAGUE] },
  { id: 'league-dues', path: '/league?dues=1', role: 'member', entries: [LEAGUE] },
  { id: 'league-hall', path: '/league?view=hall', role: 'member', entries: [LEAGUE], ready: p22Award },
  { id: 'league-hall-season', path: `/league?view=hall&season=${ARCHIVED_SEASON}`, role: 'member', entries: [LEAGUE], ready: p22Award },
  { id: 'profile', path: '/profile', role: 'member', entries: ['components/ProfilePage.tsx'] },
  { id: 'profile-account-menu', path: '/profile', role: 'member', entries: ['components/ProfilePage.tsx'], steps: openAccountMenu, ready: (p) => p.getByRole('button', { name: 'Edit Details', exact: true }) },
  { id: 'profile-edit', path: '/profile', role: 'member', entries: ['components/ProfilePage.tsx'], steps: openEditProfile, ready: (p) => p.getByText('Display Name (Max 20)', { exact: true }) },
  { id: 'admin', path: '/admin', role: 'admin', entries: ['components/AdminPage.tsx'] },
  ...ADMIN_TOOLS.map((t): Surface => ({ id: `admin-${t}`, path: `/admin?tool=${t}`, role: 'admin', entries: [ADMIN_TOOL_ENTRY[t]] })),
];
