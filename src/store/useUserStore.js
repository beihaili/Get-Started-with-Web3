import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { COURSE_DATA, findCourseModule, getLessonKey } from '../config/courseData';
import {
  ACHIEVEMENT_BADGES,
  SPECIAL_BADGES,
  PLATFORM_LAUNCH_DATE,
} from '../features/badges/badgeData';
import {
  INITIAL_PROGRESS_STATE,
  PROGRESS_FIELD_NAMES,
  getUserTitleForExperience,
} from '../utils/mergeProgress';

const LESSON_XP_REWARD = 100;
const BADGE_XP_REWARD = 200;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const LAUNCH_WEEK_MS = 7 * ONE_DAY_MS;

export const useUserStore = create(
  persist(
    (set, get) => ({
      ...INITIAL_PROGRESS_STATE,

      markLessonComplete: (lessonId) => {
        const { progress, totalExperience, firstActivityTimestamp } = get();

        if (!progress[lessonId]) {
          set({
            progress: { ...progress, [lessonId]: true },
            totalExperience: totalExperience + LESSON_XP_REWARD,
            firstActivityTimestamp: firstActivityTimestamp || Date.now(),
          });

          get().updateStudyStreak();
          get().updateUserTitle();
          get().checkSpecialBadges();
        }
      },

      getLessonProgress: (lessonId) => Boolean(get().progress[lessonId]),

      /**
       * 撤销「已完成」：移除完成标记并收回该课 XP。已获得的徽章保留，避免成就被意外剥夺。
       */
      unmarkLessonComplete: (lessonId) => {
        const { progress, totalExperience } = get();
        if (!progress[lessonId]) return;

        const nextProgress = { ...progress };
        delete nextProgress[lessonId];
        const nextExperience = Math.max(0, totalExperience - LESSON_XP_REWARD);
        set({
          progress: nextProgress,
          totalExperience: nextExperience,
          userTitle: getUserTitleForExperience(nextExperience),
        });
      },

      /** 最近阅读位置（仅本地续读用，不进入进度导出 schema）。 */
      lastVisitedLesson: null,

      recordLastVisitedLesson: (moduleId, lessonId) => {
        const current = get().lastVisitedLesson;
        if (current?.moduleId === moduleId && current?.lessonId === lessonId) return;
        set({ lastVisitedLesson: { moduleId, lessonId } });
      },

      getModuleProgress: (lessonIds) => {
        const { progress } = get();
        const completed = lessonIds.filter((id) => progress[id]).length;
        return {
          completed,
          total: lessonIds.length,
          percentage: lessonIds.length > 0 ? (completed / lessonIds.length) * 100 : 0,
        };
      },

      earnBadge: (badgeId, moduleId, metadata = {}) => {
        const { earnedBadges, totalExperience } = get();

        if (!earnedBadges[badgeId]) {
          const nextExperience = totalExperience + BADGE_XP_REWARD;
          set({
            earnedBadges: {
              ...earnedBadges,
              [badgeId]: {
                moduleId,
                timestamp: Date.now(),
                ...metadata,
              },
            },
            totalExperience: nextExperience,
            userTitle: getUserTitleForExperience(nextExperience),
          });
        }
      },

      hasBadge: (badgeId) => Boolean(get().earnedBadges[badgeId]),

      getBadgeCount: () => Object.keys(get().earnedBadges).length,

      addExperience: (amount) => {
        const nextExperience = get().totalExperience + amount;
        set({
          totalExperience: nextExperience,
          userTitle: getUserTitleForExperience(nextExperience),
        });
      },

      updateUserTitle: () => {
        set({ userTitle: getUserTitleForExperience(get().totalExperience) });
      },

      recordQuizScore: (lessonId, score, total) => {
        set((state) => ({
          quizScores: {
            ...state.quizScores,
            [lessonId]: { score, total, isPerfect: score === total },
          },
        }));

        get().checkSpecialBadges();
      },

      checkModuleBadges: (moduleId) => {
        const { progress, earnedBadges } = get();
        const moduleData = findCourseModule(moduleId);
        const badge = ACHIEVEMENT_BADGES[moduleId];
        if (!moduleData || !badge || earnedBadges[badge.id]) return;

        const allCompleted = moduleData.lessons.every(
          (lesson) => progress[getLessonKey(moduleId, lesson.id)]
        );

        if (allCompleted) {
          get().earnBadge(badge.id, moduleId);
        }
      },

      checkSpecialBadges: () => {
        const { progress, quizScores, firstActivityTimestamp, earnedBadges } = get();

        const allLessonKeys = COURSE_DATA.flatMap((m) =>
          m.lessons.map((l) => getLessonKey(m.id, l.id))
        );
        const allLessonIds = COURSE_DATA.flatMap((m) => m.lessons.map((l) => l.id));
        const allCompleted = allLessonKeys.every((key) => progress[key]);

        if (
          !earnedBadges[SPECIAL_BADGES['speed-runner'].id] &&
          allCompleted &&
          firstActivityTimestamp &&
          Date.now() - firstActivityTimestamp < ONE_DAY_MS
        ) {
          get().earnBadge(SPECIAL_BADGES['speed-runner'].id, 'special');
        }

        if (!earnedBadges[SPECIAL_BADGES.perfectionist.id]) {
          const allPerfect =
            allLessonIds.length > 0 &&
            allLessonIds.every((id) => quizScores[id]?.isPerfect === true);
          if (allPerfect) {
            get().earnBadge(SPECIAL_BADGES.perfectionist.id, 'special');
          }
        }

        if (
          !earnedBadges[SPECIAL_BADGES['early-adopter'].id] &&
          firstActivityTimestamp &&
          firstActivityTimestamp < PLATFORM_LAUNCH_DATE + LAUNCH_WEEK_MS
        ) {
          get().earnBadge(SPECIAL_BADGES['early-adopter'].id, 'special');
        }
      },

      updateStudyStreak: () => {
        const { lastStudyDate, studyStreak } = get();
        const today = new Date().toDateString();

        if (lastStudyDate !== today) {
          const yesterday = new Date();
          yesterday.setDate(yesterday.getDate() - 1);
          const yesterdayStr = yesterday.toDateString();

          set({
            studyStreak: lastStudyDate === yesterdayStr ? studyStreak + 1 : 1,
            lastStudyDate: today,
          });
        }
      },
    }),
    {
      name: 'web3-user-store',
      partialize: (state) =>
        PROGRESS_FIELD_NAMES.reduce(
          (snapshot, field) => {
            snapshot[field] = state[field];
            return snapshot;
          },
          { lastVisitedLesson: state.lastVisitedLesson }
        ),
    }
  )
);
