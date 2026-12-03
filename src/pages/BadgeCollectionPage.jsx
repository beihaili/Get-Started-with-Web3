import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Award, Share2, ArrowRight } from 'lucide-react';
import { useUserStore } from '../store/useUserStore';
import { COURSE_DATA, getLessonKey, getResumeLesson } from '../config/courseData';
import { getLocalizedUserTitle } from '../utils/mergeProgress';
import {
  BadgeCard,
  ACHIEVEMENT_BADGES,
  SPECIAL_BADGES,
  getTotalBadgeCount,
} from '../features/badges';
import PageHeader from '../components/PageHeader';
import ShareCard from '../components/ShareCard';
import SeoHead from '../components/SeoHead';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 徽章收藏页面
 */
const BadgeCollectionPage = () => {
  const { lang } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const {
    earnedBadges,
    totalExperience,
    progress,
    quizScores,
    firstActivityTimestamp,
    lastVisitedLesson,
    getModuleProgress,
  } = useUserStore();
  const [showShareCard, setShowShareCard] = useState(false);
  const [renderedAt] = useState(() => Date.now());

  const totalBadges = getTotalBadgeCount();
  const earnedBadgeCount = Object.keys(earnedBadges).length;
  const completionRate = ((earnedBadgeCount / totalBadges) * 100).toFixed(1);
  const displayTitle = getLocalizedUserTitle(totalExperience, lang);
  const resumeTarget = getResumeLesson(progress, lastVisitedLesson);

  const allLessons = COURSE_DATA.flatMap((mod) =>
    mod.lessons.map((lesson) => ({
      lessonId: lesson.id,
      lessonKey: getLessonKey(mod.id, lesson.id),
    }))
  );

  const getSpecialBadgeProgress = (specialKey) => {
    if (allLessons.length === 0) return 0;

    if (specialKey === 'perfectionist') {
      const perfectCount = allLessons.filter(
        ({ lessonId }) => quizScores[lessonId]?.isPerfect
      ).length;
      return (perfectCount / allLessons.length) * 100;
    }

    if (specialKey === 'speed-runner') {
      const withinWindow =
        firstActivityTimestamp && renderedAt - firstActivityTimestamp < ONE_DAY_MS;
      if (!withinWindow) return 0;
      const completedCount = allLessons.filter(({ lessonKey }) =>
        Boolean(progress[lessonKey])
      ).length;
      return (completedCount / allLessons.length) * 100;
    }

    return 0;
  };

  const startDestination = resumeTarget
    ? `/${lang}/learn/${resumeTarget.module.id}/${resumeTarget.lesson.id}`
    : `/${lang}/dashboard`;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <SeoHead
        title={t('badges.pageTitle')}
        description={t('badges.pageDesc')}
        routePath="/badges"
        type="webpage"
        lang={lang}
      />
      <PageHeader
        backTo={`/${lang}/dashboard`}
        backLabel={t('nav.backToDashboard')}
        rightSlot={
          <div className="hidden sm:flex items-center gap-4">
            <div className="text-right">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {t('badges.titleLabel')}
              </div>
              <div className="text-sm font-bold text-cyan-500 dark:text-cyan-400">
                {displayTitle}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {t('badges.xpLabel')}
              </div>
              <div className="text-sm font-bold text-purple-500 dark:text-purple-400">
                {totalExperience} XP
              </div>
            </div>
          </div>
        }
      />

      <main className="container mx-auto px-4 py-8">
        <div className="text-center mb-10">
          <h1 className="text-4xl sm:text-5xl font-bold mb-4 bg-gradient-to-r from-cyan-400 via-blue-500 to-purple-600 bg-clip-text text-transparent">
            {t('badges.galleryTitle')}
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-lg">
            {t('badges.collectionRate', {
              rate: completionRate,
              earned: earnedBadgeCount,
              total: totalBadges,
            })}
          </p>
        </div>

        <div className="max-w-4xl mx-auto mb-10">
          <div className="h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-1000 ease-out"
              style={{ width: `${completionRate}%` }}
            />
          </div>
        </div>

        {/* Helpful guidance banner when 0 badges earned — badge wall remains visible */}
        {earnedBadgeCount === 0 && (
          <div className="max-w-4xl mx-auto mb-10 p-5 sm:p-6 bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border border-cyan-500/30 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-full bg-cyan-500/10 flex items-center justify-center shrink-0">
                <Award className="w-6 h-6 text-cyan-500 dark:text-cyan-400" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {t('badges.noBadgesTitle')}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                  {t('badges.emptyBanner')}
                </p>
              </div>
            </div>
            <Link
              to={startDestination}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg transition-colors font-medium text-sm shrink-0"
            >
              <span>{t('badges.startLearning')}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}

        {/* Module Achievement Badges */}
        <section className="max-w-6xl mx-auto mb-12">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-6 text-center">
            {t('badges.moduleAchievements')}
          </h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Object.entries(ACHIEVEMENT_BADGES).map(([moduleId, badge]) => {
              const earnedData = earnedBadges[badge.id];
              const isEarned = Boolean(earnedData);
              const moduleData = COURSE_DATA.find((mod) => mod.id === moduleId);
              const lessonKeys = (moduleData?.lessons || []).map((lesson) =>
                getLessonKey(moduleId, lesson.id)
              );
              const { percentage } = getModuleProgress(lessonKeys);
              const firstUnfinished =
                moduleData?.lessons.find(
                  (lesson) => !progress[getLessonKey(moduleId, lesson.id)]
                ) || moduleData?.lessons[0];

              const handleCardClick = isEarned
                ? () => setShowShareCard(true)
                : firstUnfinished
                  ? () => navigate(`/${lang}/learn/${moduleId}/${firstUnfinished.id}`)
                  : undefined;

              return (
                <BadgeCard
                  key={badge.id}
                  badge={badge}
                  lang={lang}
                  earned={isEarned}
                  earnedData={earnedData}
                  progress={percentage}
                  onClick={handleCardClick}
                  actionHint={isEarned ? t('badges.clickToShare') : t('badges.clickToStartModule')}
                />
              );
            })}
          </div>
        </section>

        {/* Special Badges */}
        <section className="max-w-6xl mx-auto mb-12">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-6 text-center">
            {t('badges.specialAchievements')}
          </h2>
          <div className="grid md:grid-cols-3 gap-6">
            {Object.entries(SPECIAL_BADGES).map(([specialKey, badge]) => {
              const earnedData = earnedBadges[badge.id];
              const isEarned = Boolean(earnedData);
              return (
                <BadgeCard
                  key={badge.id}
                  badge={badge}
                  lang={lang}
                  earned={isEarned}
                  earnedData={earnedData}
                  progress={isEarned ? 100 : getSpecialBadgeProgress(specialKey)}
                  onClick={isEarned ? () => setShowShareCard(true) : undefined}
                  actionHint={isEarned ? t('badges.clickToShare') : undefined}
                />
              );
            })}
          </div>
        </section>

        {/* Summary & Share Panel */}
        <div className="max-w-4xl mx-auto p-8 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/50 dark:border-slate-700/50 rounded-xl">
          <div className="grid grid-cols-3 gap-4 text-center">
            <div>
              <div className="text-3xl font-bold text-cyan-500 dark:text-cyan-400">
                {earnedBadgeCount}
              </div>
              <div className="text-sm text-slate-500 dark:text-slate-400">
                {t('badges.earnedCount')}
              </div>
            </div>
            <div>
              <div className="text-3xl font-bold text-orange-500 dark:text-orange-400">
                {totalBadges - earnedBadgeCount}
              </div>
              <div className="text-sm text-slate-500 dark:text-slate-400">
                {t('badges.unlockedCount')}
              </div>
            </div>
            <div>
              <div className="text-3xl font-bold text-purple-500 dark:text-purple-400">
                {completionRate}%
              </div>
              <div className="text-sm text-slate-500 dark:text-slate-400">
                {t('badges.completionRate')}
              </div>
            </div>
          </div>
          {earnedBadgeCount > 0 && (
            <button
              type="button"
              onClick={() => setShowShareCard(true)}
              className="mt-6 flex items-center justify-center gap-2 w-full px-4 py-3 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 text-white rounded-lg transition-all font-medium"
            >
              <Share2 className="w-4 h-4" />
              {t('badges.shareAchievement')}
            </button>
          )}
        </div>
      </main>

      {showShareCard && <ShareCard onClose={() => setShowShareCard(false)} />}
    </div>
  );
};

export default BadgeCollectionPage;
