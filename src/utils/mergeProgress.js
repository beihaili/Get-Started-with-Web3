export const DEFAULT_USER_TITLE = '新手探索者';

export const USER_TITLE_TIERS = [
  { minExperience: 10000, title: 'Web3 大师' },
  { minExperience: 5000, title: 'Web3 专家' },
  { minExperience: 2000, title: 'Web3 进阶者' },
  { minExperience: 500, title: 'Web3 学徒' },
];

export const INITIAL_PROGRESS_STATE = {
  progress: {},
  earnedBadges: {},
  totalExperience: 0,
  userTitle: DEFAULT_USER_TITLE,
  studyStreak: 0,
  lastStudyDate: null,
  quizScores: {},
  firstActivityTimestamp: null,
};

export const PROGRESS_FIELD_NAMES = Object.keys(INITIAL_PROGRESS_STATE);

export function getUserTitleForExperience(totalExperience = 0) {
  const matched = USER_TITLE_TIERS.find((tier) => totalExperience >= tier.minExperience);
  return matched ? matched.title : DEFAULT_USER_TITLE;
}

const LOCALIZED_USER_TITLES = {
  zh: {
    master: 'Web3 大师',
    expert: 'Web3 专家',
    advanced: 'Web3 进阶者',
    apprentice: 'Web3 学徒',
    explorer: '新手探索者',
  },
  en: {
    master: 'Web3 Master',
    expert: 'Web3 Expert',
    advanced: 'Web3 Advanced Learner',
    apprentice: 'Web3 Apprentice',
    explorer: 'Explorer',
  },
};

/**
 * 头衔由经验值决定，展示时按界面语言本地化（存储里的 userTitle 保持中文以兼容旧快照）。
 */
export function getLocalizedUserTitle(totalExperience = 0, lang = 'zh') {
  const titles = LOCALIZED_USER_TITLES[lang === 'en' ? 'en' : 'zh'];
  if (totalExperience >= 10000) return titles.master;
  if (totalExperience >= 5000) return titles.expert;
  if (totalExperience >= 2000) return titles.advanced;
  if (totalExperience >= 500) return titles.apprentice;
  return titles.explorer;
}

export class ProgressImportError extends Error {
  constructor(code, message = code) {
    super(message);
    this.name = 'ProgressImportError';
    this.code = code;
  }
}

const UNSAFE_RECORD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function pickObject(value) {
  if (!isPlainObject(value)) return {};
  const clean = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!UNSAFE_RECORD_KEYS.has(key)) {
      clean[key] = entry;
    }
  }
  return clean;
}

function pickNumber(value, fallback = 0) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function pickTimestamp(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

function pickString(value, fallback = null) {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function newerDateString(a, b) {
  const cleanA = pickString(a, null);
  const cleanB = pickString(b, null);
  const aTime = cleanA ? Date.parse(cleanA) : Number.NaN;
  const bTime = cleanB ? Date.parse(cleanB) : Number.NaN;

  if (Number.isNaN(aTime)) return cleanB;
  if (Number.isNaN(bTime)) return cleanA;
  return bTime > aTime ? cleanB : cleanA;
}

function mergeBadges(existing = {}, incoming = {}) {
  const merged = pickObject(existing);

  Object.entries(pickObject(incoming)).forEach(([badgeId, badge]) => {
    const current = Object.hasOwn(merged, badgeId) ? merged[badgeId] : undefined;
    const currentTimestamp = pickNumber(current?.timestamp, 0);
    const incomingTimestamp = pickNumber(badge?.timestamp, 0);

    if (!current || incomingTimestamp >= currentTimestamp) {
      merged[badgeId] = badge;
    }
  });

  return merged;
}

function quizScoreRank(score) {
  if (!score) return [-1, -1, 0];
  const total = pickNumber(score.total, 0);
  const rawScore = pickNumber(score.score, 0);
  const ratio = total > 0 ? rawScore / total : 0;
  return [score.isPerfect ? 1 : 0, ratio, rawScore];
}

function isBetterQuizScore(candidate, current) {
  const candidateRank = quizScoreRank(candidate);
  const currentRank = quizScoreRank(current);

  for (let i = 0; i < candidateRank.length; i += 1) {
    if (candidateRank[i] > currentRank[i]) return true;
    if (candidateRank[i] < currentRank[i]) return false;
  }
  return false;
}

function mergeQuizScores(existing = {}, incoming = {}) {
  const merged = pickObject(existing);

  Object.entries(pickObject(incoming)).forEach(([lessonId, score]) => {
    const current = Object.hasOwn(merged, lessonId) ? merged[lessonId] : undefined;
    if (!current || isBetterQuizScore(score, current)) {
      merged[lessonId] = score;
    }
  });

  return merged;
}

export function normalizeProgressData(data = {}) {
  const src = isPlainObject(data) ? data : {};
  return {
    progress: pickObject(src.progress),
    earnedBadges: pickObject(src.earnedBadges),
    totalExperience: pickNumber(src.totalExperience),
    userTitle: pickString(src.userTitle, DEFAULT_USER_TITLE),
    studyStreak: pickNumber(src.studyStreak),
    lastStudyDate: pickString(src.lastStudyDate, null),
    quizScores: pickObject(src.quizScores),
    firstActivityTimestamp: pickTimestamp(src.firstActivityTimestamp),
  };
}

export function isProgressDataEmpty(data = {}) {
  const normalized = normalizeProgressData(data);

  return (
    Object.keys(normalized.progress).length === 0 &&
    Object.keys(normalized.earnedBadges).length === 0 &&
    Object.keys(normalized.quizScores).length === 0 &&
    normalized.totalExperience === 0 &&
    normalized.studyStreak === 0 &&
    !normalized.lastStudyDate &&
    !normalized.firstActivityTimestamp
  );
}

export function mergeProgress(existing = {}, incoming = {}) {
  const normalizedExisting = normalizeProgressData(existing);
  const normalizedIncoming = normalizeProgressData(incoming);

  if (isProgressDataEmpty(normalizedIncoming)) return normalizedExisting;
  if (isProgressDataEmpty(normalizedExisting)) return normalizedIncoming;

  const incomingHasHigherExperience =
    normalizedIncoming.totalExperience > normalizedExisting.totalExperience;

  return {
    progress: {
      ...normalizedExisting.progress,
      ...normalizedIncoming.progress,
    },
    earnedBadges: mergeBadges(normalizedExisting.earnedBadges, normalizedIncoming.earnedBadges),
    totalExperience: Math.max(
      normalizedExisting.totalExperience,
      normalizedIncoming.totalExperience
    ),
    userTitle: incomingHasHigherExperience
      ? normalizedIncoming.userTitle
      : normalizedExisting.userTitle,
    studyStreak: Math.max(normalizedExisting.studyStreak, normalizedIncoming.studyStreak),
    lastStudyDate: newerDateString(
      normalizedExisting.lastStudyDate,
      normalizedIncoming.lastStudyDate
    ),
    quizScores: mergeQuizScores(normalizedExisting.quizScores, normalizedIncoming.quizScores),
    firstActivityTimestamp:
      normalizedExisting.firstActivityTimestamp && normalizedIncoming.firstActivityTimestamp
        ? Math.min(
            normalizedExisting.firstActivityTimestamp,
            normalizedIncoming.firstActivityTimestamp
          )
        : normalizedExisting.firstActivityTimestamp || normalizedIncoming.firstActivityTimestamp,
  };
}

export function parseProgressImportPayload(payload) {
  if (!isPlainObject(payload)) {
    throw new ProgressImportError('invalid-json');
  }

  if (payload.version !== 1) {
    throw new ProgressImportError('unsupported-version');
  }

  if (!isPlainObject(payload.data)) {
    throw new ProgressImportError('invalid-json');
  }

  return normalizeProgressData(payload.data);
}
