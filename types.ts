
import type { Timestamp } from '@firebase/firestore';

export enum EntityClass {
  A = 'A',
  B = 'B'
}

export interface Constructor {
  id: string;
  name: string;
  class: EntityClass;
  isActive: boolean;
  color: string;
}

export interface Driver {
  id: string;
  name: string;
  constructorId: string;
  class: EntityClass;
  isActive: boolean;
}

export interface Event {
  id: string;
  round: number;
  name: string;
  country: string;
  location: string;
  circuit: string;
  hasSprint: boolean;
  lockAtUtc: string;
  softDeadlineUtc: string;
  /**
   * When the Grand Prix itself runs, folded in from the imported schedule. `lockAtUtc` is the
   * picks deadline (qualifying, normally a day earlier), so it cannot stand in for the race.
   */
  raceAtUtc?: string;
}

export interface User {
  id: string;
  email: string;
  displayName: string;
  firstName?: string;
  lastName?: string;
  isAdmin?: boolean;
  duesPaidStatus?: 'Paid' | 'Unpaid';
  rank?: number;
  totalPoints?: number;
  breakdown?: {
      gp: number;
      sprint: number;
      quali: number;
      fl: number;
      p22: number;
  };
  displayRank?: number; // Client-side calc
  dismissedAnnouncements?: string[];
  createdAt?: unknown; // Timestamp; only on users/{uid}, never on public_users
}

export interface PickSelection {
  aTeams: (string | null)[];
  bTeam: string | null;
  aDrivers: (string | null)[];
  bDrivers: (string | null)[];
  fastestLap: string | null;
  penalty?: number;
  penaltyReason?: string;
  /** Server time of the member's own last save. Null until acked; absent before Nov 2026. */
  submittedAt?: Timestamp | null;
}

export interface EventResult {
  grandPrixFinish?: (string | null)[];
  sprintFinish?: (string | null)[];
  gpQualifying?: (string | null)[];
  sprintQualifying?: (string | null)[];
  fastestLap: string | null;
  p22Driver: string | null;
  driverTeams?: { [driverId: string]: string };
  scoringSnapshot?: PointsSystem;
}

export interface RaceResults {
  [eventId: string]: EventResult;
}

/** app_state/pick_trends: league-wide pick counts per event with results, written by the server recalc. */
export interface PickTrends {
  events: { [eventId: string]: { teams: Record<string, number>; drivers: Record<string, number> } };
}

export interface PointsSystem {
  grandPrixFinish: number[];
  sprintFinish: number[];
  fastestLap: number;
  gpQualifying: number[];
  sprintQualifying: number[];
}

export interface ScoringProfile {
    id: string;
    name: string;
    config: PointsSystem;
}

export interface ScoringSettingsDoc {
    activeProfileId: string;
    profiles: ScoringProfile[];
}

export interface EventSchedule {
    eventId: string;
    name?: string;
    hasSprint?: boolean;
    fp1?: string;
    fp2?: string;
    fp3?: string;
    qualifying?: string;
    sprintQualifying?: string;
    sprint?: string;
    race?: string;
    customLockAt?: string;
}

export interface InvitationCode {
    code: string;
    status: 'active' | 'reserved' | 'used';
    createdAt: any; // Timestamp
    usedAt?: any; // Timestamp
    usedByEmail?: string;
    reservedAt?: any; // Timestamp
    reservedFor?: string; // Admin manual reservation note
    reservedEmail?: string; // Set when a sign-up asks for a verification code; the invite is locked to it
}

export interface AdminLogEntry {
    id: string;
    adminId: string;
    adminName: string;
    eventId: string;
    eventName: string;
    action: string;
    changes: string;
    timestamp?: any;
}

/**
 * A selection budget is per (entity, class), not per entity. A driver who changes class
 * mid-season carries a separate allowance in each class he has raced in.
 *
 * The class a pick was made under is not stored explicitly — the slot array the id sits in
 * records it. `aTeams`/`aDrivers` mean "picked while Class A", `bTeam`/`bDrivers` mean
 * "picked while Class B", and nothing ever rewrites those arrays when an entity's class
 * changes. Anything that normalises a stored pick into the entity's *current* class would
 * destroy the only record of what it actually spent.
 */
export type ClassUsage = Record<EntityClass, number>;

export interface UsageRollup {
    teams: { [id: string]: ClassUsage };
    drivers: { [id: string]: ClassUsage };
}

export interface EventPointsBreakdown {
    totalPoints: number;
    grandPrixPoints: number;
    sprintPoints: number;
    fastestLapPoints: number;
    gpQualifyingPoints: number;
    sprintQualifyingPoints: number;
    penaltyPoints: number;
    p22Count: number;
}

export interface LeaderboardCache {
    users: User[];
    allPicks: { [userId: string]: { [eventId: string]: PickSelection } };
    source: 'public' | 'private_fallback';
    lastUpdated: number;
    lastDoc?: any;
}

export interface LeagueConfig {
    duesAmount: number;
}

export interface ResultsAnnouncementState {
   active: boolean;
   announcementId: string;
   eventId: string;
   eventName: string;
   message?: string;
   triggeredAt: any; // Firestore Timestamp
   triggeredBy: string;
   expiresAt: any; // Firestore Timestamp
}

export interface MaintenanceState {
    enabled: boolean;
    message?: string;
    enabled_by?: string;
    enabled_at?: any;
}

export interface CancelledEventsState {
    events: { [eventId: string]: { cancelledAt: any; cancelledBy: string; reason?: string } };
}

export interface GeneralAnnouncementState {
    active: boolean;
    announcementId: string;
    message: string;
    triggeredAt: any; // Firestore Timestamp
    triggeredBy: string;
    expiresAt: any; // Firestore Timestamp
}