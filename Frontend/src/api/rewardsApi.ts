import api from './axiosConfig';
import type { AchievementRarity } from '../types';
import type { NextTitle } from './upNextApi';

/** The minutes of a day or of a week. */
export interface RecordTime {
  from: string;
  to: string;
  minutes: number;
}

/** A reading session with its speed. */
export interface RecordSession {
  logId: string;
  day: string;
  charsPerHour: number;
  minutes: number;
  media: NextTitle | null;
  description: string;
}

/** A record with the one that it beat. */
type Beaten<T> = (T & { before: T | null }) | null;

export interface SideRecords {
  day: Beaten<RecordTime>;
  week: Beaten<RecordTime>;
}

export type LanguageRecords = SideRecords & { speed: Beaten<RecordSession> };

/** Keep it equal to Server/src/records.rs. */
export interface PersonalRecords {
  languages: SideRecords;
  stem: SideRecords;
  both: SideRecords;
  byLanguage: Record<string, LanguageRecords>;
}

/** Something new to celebrate. Keep it equal to Server/src/rewards.rs. */
export type Reward =
  | { kind: 'record'; record: 'speed'; language: string; now: RecordSession; before: RecordSession | null }
  | { kind: 'record'; record: 'day' | 'week'; now: RecordTime; before: RecordTime | null }
  | Milestone
  | { kind: 'achievement'; key: string; rarity: AchievementRarity };

/** A round total. Keep it equal to Server/src/milestones.rs. */
export type Milestone = { kind: 'milestone'; id: string; amount: number } & (
  | { total: 'chars'; language: string }
  | { total: 'title'; media: NextTitle | null }
  | { total: 'exercises' }
  | { total: 'stem' }
);

export async function getRecordsFn() {
  return (await api.get<PersonalRecords>('study/records')).data;
}

/** Gives each new reward once. */
export async function checkRewardsFn() {
  return (await api.post<Reward[]>('study/rewards')).data;
}
