import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_BG_MUSIC_TRACK_ID,
  resolveBgMusicTrackId,
  type BgMusicTrackId,
} from '../constants/bgMusic';
import {
  DEFAULT_AI_AVATAR_ID,
  DEFAULT_PLAYER_AVATAR_ID,
  resolveAvatarId,
  type AvatarId,
} from '../constants/avatars';
import { EXPERT_TOP_POOL_EASY, EXPERT_TOP_POOL_HARD } from '../utils/aiLogic';
import { Language } from '../utils/i18n';

const SETTINGS_STORAGE_KEY = 'gomoku_settings_v1';

export const INTERMEDIATE_TOP_POOL_MIN = 1;
export const INTERMEDIATE_TOP_POOL_MAX = 5;
export const DEFAULT_INTERMEDIATE_TOP_POOL_SIZE = 4;
export const DEFAULT_EXPERT_TOP_POOL = EXPERT_TOP_POOL_EASY;
export const DEFAULT_TIMER_ENABLED = false;
export const DEFAULT_BG_MUSIC_ENABLED = false;
export const DEFAULT_BG_MUSIC_VOLUME = 0.2;
export const DEFAULT_LANGUAGE: Language = 'ko';
export const DEFAULT_CAREER_MODE_ENABLED = false;
export const DEFAULT_AUTO_RESTART_ENABLED = false;
export const AUTO_RESTART_DELAY_SEC = 5;

export interface UserSettings {
  userHandle: string;
  timerEnabled: boolean;
  intermediateTopPoolSize: number;
  expertTopPool: number;
  bgMusicEnabled: boolean;
  bgMusicVolume: number;
  bgMusicTrackId: BgMusicTrackId;
  language: Language;
  playerAvatarId: AvatarId;
  aiAvatarId: AvatarId;
  careerModeEnabled: boolean;
  autoRestartEnabled: boolean;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const normalizeIntermediateTopPoolSize = (value: unknown): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_INTERMEDIATE_TOP_POOL_SIZE;
  }

  return clamp(Math.floor(value), INTERMEDIATE_TOP_POOL_MIN, INTERMEDIATE_TOP_POOL_MAX);
};

const normalizeExpertTopPool = (value: unknown): number => {
  if (value !== 1 && value !== 2 && value !== 3) {
    return DEFAULT_EXPERT_TOP_POOL;
  }

  return value;
};

const normalizeUserHandle = (value: unknown): string => {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim().slice(0, 24);
};

const normalizeTimerEnabled = (value: unknown): boolean => {
  if (typeof value !== 'boolean') {
    return DEFAULT_TIMER_ENABLED;
  }

  return value;
};

const normalizeBgMusicEnabled = (value: unknown): boolean => {
  if (typeof value !== 'boolean') {
    return DEFAULT_BG_MUSIC_ENABLED;
  }
  return value;
};

const normalizeBgMusicVolume = (value: unknown): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_BG_MUSIC_VOLUME;
  }
  return Math.round(clamp(value, 0, 1) * 10) / 10;
};

const normalizeLanguage = (value: unknown): Language => {
  if (value === 'ko' || value === 'en') return value;
  return DEFAULT_LANGUAGE;
};

const normalizeCareerModeEnabled = (value: unknown): boolean => {
  if (typeof value !== 'boolean') {
    return DEFAULT_CAREER_MODE_ENABLED;
  }
  return value;
};

const normalizeAutoRestartEnabled = (value: unknown): boolean => {
  if (typeof value !== 'boolean') {
    return DEFAULT_AUTO_RESTART_ENABLED;
  }
  return value;
};

const normalizeSettings = (raw: unknown): UserSettings => {
  const source = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};

  return {
    userHandle: normalizeUserHandle(source.userHandle),
    timerEnabled: normalizeTimerEnabled(source.timerEnabled),
    intermediateTopPoolSize: normalizeIntermediateTopPoolSize(source.intermediateTopPoolSize),
    expertTopPool: clamp(normalizeExpertTopPool(source.expertTopPool), EXPERT_TOP_POOL_HARD, EXPERT_TOP_POOL_EASY),
    bgMusicEnabled: normalizeBgMusicEnabled(source.bgMusicEnabled),
    bgMusicVolume: normalizeBgMusicVolume(source.bgMusicVolume),
    bgMusicTrackId: resolveBgMusicTrackId(source.bgMusicTrackId),
    language: normalizeLanguage(source.language),
    playerAvatarId: resolveAvatarId(source.playerAvatarId, DEFAULT_PLAYER_AVATAR_ID),
    aiAvatarId: resolveAvatarId(source.aiAvatarId, DEFAULT_AI_AVATAR_ID),
    careerModeEnabled: normalizeCareerModeEnabled(source.careerModeEnabled),
    autoRestartEnabled: normalizeAutoRestartEnabled(source.autoRestartEnabled),
  };
};

export const defaultUserSettings = (): UserSettings => ({
  userHandle: '',
  timerEnabled: DEFAULT_TIMER_ENABLED,
  intermediateTopPoolSize: DEFAULT_INTERMEDIATE_TOP_POOL_SIZE,
  expertTopPool: DEFAULT_EXPERT_TOP_POOL,
  bgMusicEnabled: DEFAULT_BG_MUSIC_ENABLED,
  bgMusicVolume: DEFAULT_BG_MUSIC_VOLUME,
  bgMusicTrackId: DEFAULT_BG_MUSIC_TRACK_ID,
  language: DEFAULT_LANGUAGE,
  playerAvatarId: DEFAULT_PLAYER_AVATAR_ID,
  aiAvatarId: DEFAULT_AI_AVATAR_ID,
  careerModeEnabled: DEFAULT_CAREER_MODE_ENABLED,
  autoRestartEnabled: DEFAULT_AUTO_RESTART_ENABLED,
});

export async function fetchUserSettings(): Promise<UserSettings> {
  const raw = await AsyncStorage.getItem(SETTINGS_STORAGE_KEY);
  if (!raw) return defaultUserSettings();

  try {
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return defaultUserSettings();
  }
}

export async function saveUserSettings(partial: Partial<UserSettings>): Promise<UserSettings> {
  const current = await fetchUserSettings();
  const next = normalizeSettings({ ...current, ...partial });
  await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
  return next;
}
