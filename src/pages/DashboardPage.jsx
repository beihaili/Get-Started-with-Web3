import { useEffect } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  TrendingUp,
  BookOpen,
  Flame,
  Search,
  BookMarked,
  FileText,
  PlayCircle,
  Wallet,
  KeyRound,
  Cpu,
  ShieldAlert,
  Sparkles,
  Terminal,
  Binary,
  FileCode2,
} from 'lucide-react';
import { useUserStore } from '../store/useUserStore';
import { useSearchStore } from '../store/useSearchStore';
import {
  COURSE_DATA,
  getCourseTitle,
  getLessonKey,
  getResumeLesson,
  getTotalLessonCount,
} from '../config/courseData';
import { getLocalizedUserTitle } from '../utils/mergeProgress';
import { Web3Oracle } from '../components/interactive';
import LanguageSwitcher from '../components/LanguageSwitcher';
import ThemeToggle from '../components/ThemeToggle';
import MobileNav from '../components/MobileNav';
import SearchButton from '../components/SearchButton';
import SeoHead from '../components/SeoHead';
import ProgressExport from '../components/ProgressExport';
import ProgressImport from '../components/ProgressImport';

const INTERACTIVE_LABS = [
  {
    id: 'wallet',
    path: 'labs/wallet',
    titleKey: 'dashboard.labWalletTitle',
    descKey: 'dashboard.labWalletDesc',
    icon: Wallet,
    accent: 'text-cyan-500 dark:text-cyan-400 bg-cyan-500/10',
  },
  {
    id: 'siwe',
    path: 'labs/siwe',
    titleKey: 'dashboard.labSiweTitle',
    descKey: 'dashboard.labSiweDesc',
    icon: KeyRound,
    accent: 'text-purple-500 dark:text-purple-400 bg-purple-500/10',
  },
  {
    id: 'account-abstraction',
    path: 'labs/account-abstraction',
    titleKey: 'dashboard.labAaTitle',
    descKey: 'dashboard.labAaDesc',
    icon: Cpu,
    accent: 'text-blue-500 dark:text-blue-400 bg-blue-500/10',
  },
  {
    id: 'l2-risk',
    path: 'labs/l2-risk',
    titleKey: 'dashboard.labL2Title',
    descKey: 'dashboard.labL2Desc',
    icon: ShieldAlert,
    accent: 'text-rose-500 dark:text-rose-400 bg-rose-500/10',
  },
  {
    id: 'protocol-decoder',
    path: 'labs/protocol-decoder',
    titleKey: 'dashboard.labProtocolDecoderTitle',
    descKey: 'dashboard.labProtocolDecoderDesc',
    icon: Terminal,
    accent: 'text-emerald-500 dark:text-emerald-400 bg-emerald-500/10',
  },
  {
    id: 'bitcoin-script',
    path: 'labs/bitcoin-script',
    titleKey: 'dashboard.labBitcoinScriptTitle',
    descKey: 'dashboard.labBitcoinScriptDesc',
    icon: Binary,
    accent: 'text-amber-500 dark:text-amber-400 bg-amber-500/10',
  },
  {
    id: 'eip712-calldata',
    path: 'labs/eip712-calldata',
    titleKey: 'dashboard.labEip712CalldataTitle',
    descKey: 'dashboard.labEip712CalldataDesc',
    icon: FileCode2,
    accent: 'text-indigo-500 dark:text-indigo-400 bg-indigo-500/10',
  },
];

/**
 * 仪表板页面
 * 显示课程列表和学习进度
 */
const DashboardPage = () => {
  const { lang } = useParams();
  const location = useLocation();
  const { t } = useTranslation();
  const { totalExperience, progress, studyStreak, lastVisitedLesson, getLessonProgress } =
    useUserStore();
  const openSearch = useSearchStore((s) => s.openSearch);

  const totalLessons = getTotalLessonCount();
  const progressCount = Object.values(progress).filter(Boolean).length;
  const resumeTarget = getResumeLesson(progress, lastVisitedLesson);
  const displayTitle = getLocalizedUserTitle(totalExperience, lang);
  const isAllCompleted = totalLessons > 0 && progressCount >= totalLessons;

  useEffect(() => {
    if (!location.hash) return;
    const targetId = location.hash.replace(/^#/, '');
    if (!targetId) return;
    const element = document.getElementById(targetId);
    if (element && typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.hash]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <SeoHead
        title={t('dashboard.pageTitle')}
        description={t('dashboard.pageDesc')}
        routePath="/dashboard"
        type="webpage"
        lang={lang}
      />
      {/* Header */}
      <nav
        aria-label={t('dashboard.navLabel')}
        className="border-b border-slate-200 dark:border-slate-800"
      >
        <div className="container mx-auto px-4 py-4 flex items-center justify-between gap-3">
          <Link
            to={`/${lang}`}
            className="flex items-center gap-2 text-slate-500 dark:text-slate-400 hover:text-cyan-400 transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>{t('nav.backToHome')}</span>
          </Link>

          <div className="flex items-center gap-3 sm:gap-4">
            {/* Desktop nav */}
            <div className="hidden md:flex items-center gap-3 lg:gap-4">
              <SearchButton />
              <Link
                to={`/${lang}/glossary`}
                className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 hover:text-cyan-500 dark:hover:text-cyan-400 transition-colors whitespace-nowrap"
              >
                <BookMarked className="w-4 h-4" />
                <span>{t('nav.glossary')}</span>
              </Link>
              <Link
                to={`/${lang}/articles`}
                className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 hover:text-cyan-500 dark:hover:text-cyan-400 transition-colors whitespace-nowrap"
              >
                <FileText className="w-4 h-4" />
                <span>{t('dashboard.navArticles')}</span>
              </Link>
              <Link
                to={`/${lang}/badges`}
                className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 hover:text-purple-400 transition-colors whitespace-nowrap"
              >
                <Award className="w-4 h-4" />
                <span>{t('nav.badges')}</span>
              </Link>
              <ThemeToggle />
              <LanguageSwitcher />
            </div>
            {/* Mobile nav */}
            <MobileNav
              hideFrom="md"
              items={[
                {
                  label: t('nav.badges'),
                  to: `/${lang}/badges`,
                  icon: <Award className="w-4 h-4" />,
                },
                {
                  label: t('nav.glossary'),
                  to: `/${lang}/glossary`,
                  icon: <BookMarked className="w-4 h-4" />,
                },
                {
                  label: t('dashboard.navArticles'),
                  to: `/${lang}/articles`,
                  icon: <FileText className="w-4 h-4" />,
                },
              ]}
              extra={
                <button
                  onClick={openSearch}
                  className="flex items-center gap-3 px-3 py-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 w-full"
                >
                  <Search className="w-4 h-4" />
                  <span>{t('nav.searchCourses')}</span>
                </button>
              }
            />
          </div>
        </div>
      </nav>

      <main className="container mx-auto px-4 py-8">
        {/* User Stats */}
        <div className="mb-6 p-6 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/50 dark:border-slate-700/50 rounded-xl">
          <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              {t('dashboard.overviewTitle')}
            </h1>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <ProgressExport />
              <ProgressImport />
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-cyan-500/10 flex items-center justify-center">
                <TrendingUp className="w-6 h-6 text-cyan-400" />
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400 text-sm">
                  {t('dashboard.statXp')}
                </p>
                <p className="text-slate-900 dark:text-white text-xl font-bold">
                  {totalExperience} XP
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-purple-500/10 flex items-center justify-center">
                <Award className="w-6 h-6 text-purple-400" />
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400 text-sm">
                  {t('dashboard.statTitle')}
                </p>
                <p className="text-slate-900 dark:text-white text-xl font-bold">{displayTitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-blue-500/10 flex items-center justify-center">
                <BookOpen className="w-6 h-6 text-blue-400" />
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400 text-sm">
                  {t('dashboard.statCompleted')}
                </p>
                <p className="text-slate-900 dark:text-white text-xl font-bold">{progressCount}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-orange-500/10 flex items-center justify-center">
                <Flame className="w-6 h-6 text-orange-400" />
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400 text-sm">
                  {t('dashboard.statStreak')}
                </p>
                <p className="text-slate-900 dark:text-white text-xl font-bold">
                  {t('dashboard.streakDays', { count: studyStreak })}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Smart Resume / Completion Banner */}
        {isAllCompleted ? (
          <div className="mb-8 p-5 rounded-xl bg-gradient-to-r from-emerald-500/10 via-cyan-500/10 to-purple-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-full bg-emerald-500/15 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-emerald-500 dark:text-emerald-400" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {t('dashboard.allCompletedTitle')}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                  {t('dashboard.allCompletedDesc')}
                </p>
              </div>
            </div>
            <Link
              to={`/${lang}/badges`}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white text-sm font-semibold shrink-0 transition-all"
            >
              <Award className="w-4 h-4" />
              <span>{t('dashboard.viewBadgesCta')}</span>
            </Link>
          </div>
        ) : resumeTarget && (resumeTarget.isResume || progressCount > 0) ? (
          <div className="mb-8 p-5 rounded-xl bg-gradient-to-r from-cyan-500/10 via-blue-500/10 to-purple-500/10 border border-cyan-500/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-11 h-11 rounded-full bg-cyan-500/15 flex items-center justify-center shrink-0">
                <PlayCircle className="w-6 h-6 text-cyan-500 dark:text-cyan-400" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-cyan-600 dark:text-cyan-400">
                  {t('dashboard.resumeLabel')}
                </p>
                <p className="text-base font-bold text-slate-900 dark:text-white truncate mt-0.5">
                  {getCourseTitle(resumeTarget.lesson, lang)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {getCourseTitle(resumeTarget.module, lang)}
                </p>
              </div>
            </div>
            <Link
              to={`/${lang}/learn/${resumeTarget.module.id}/${resumeTarget.lesson.id}`}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-sm font-semibold shrink-0 transition-all"
            >
              <span>{t('dashboard.resumeButton')}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : null}

        {/* Interactive Labs Quick Access */}
        <section className="mb-8">
          <div className="mb-3">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {t('dashboard.labsSectionTitle')}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {t('dashboard.labsSectionSubtitle')}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {INTERACTIVE_LABS.map((lab) => {
              const LabIcon = lab.icon;
              return (
                <Link
                  key={lab.id}
                  to={`/${lang}/${lab.path}`}
                  className="group p-4 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/60 dark:border-slate-700/60 hover:border-cyan-500/40 rounded-xl transition-all flex items-start gap-3"
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${lab.accent}`}
                  >
                    <LabIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:text-cyan-500 dark:group-hover:text-cyan-400 transition-colors">
                        {t(lab.titleKey)}
                      </h3>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-cyan-400 shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                      {t(lab.descKey)}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Course Modules */}
        <div className="space-y-6">
          {COURSE_DATA.map((module) => {
            const Icon = module.icon;
            const completedCount = module.lessons.filter((lesson) =>
              getLessonProgress(getLessonKey(module.id, lesson.id))
            ).length;
            const progressPercent = ((completedCount / module.lessons.length) * 100).toFixed(0);

            return (
              <div
                key={module.id}
                id={module.id}
                className="scroll-mt-6 p-6 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/50 dark:border-slate-700/50 rounded-xl"
              >
                {/* Module Header */}
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-12 h-12 rounded-full bg-gradient-to-br ${module.color} flex items-center justify-center`}
                    >
                      <Icon className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                          {getCourseTitle(module, lang)}
                        </h3>
                        {module.id === 'module-7' && (
                          <span className="px-2 py-0.5 text-xs rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20">
                            {t('dashboard.labModuleBadge')}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-500 dark:text-slate-400">
                        {t('dashboard.lessonsCount', { count: module.lessons.length })}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-bold text-cyan-400">{progressPercent}%</div>
                    <div className="text-sm text-slate-500 dark:text-slate-400">
                      {completedCount}/{module.lessons.length}
                    </div>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mb-4 h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full bg-gradient-to-r ${module.color} transition-all duration-500`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>

                {/* Lessons */}
                <div className="space-y-2">
                  {module.lessons.map((lesson) => {
                    const isCompleted = getLessonProgress(getLessonKey(module.id, lesson.id));
                    return (
                      <Link
                        key={lesson.id}
                        to={`/${lang}/learn/${module.id}/${lesson.id}`}
                        className={`block p-3 sm:p-4 bg-slate-100/40 dark:bg-slate-800/40 border rounded-lg transition-all ${
                          isCompleted
                            ? 'border-green-500/30 bg-green-500/5'
                            : 'border-slate-200/30 dark:border-slate-700/30 hover:border-cyan-500/40 hover:bg-slate-100/60 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`${isCompleted ? 'text-green-600 dark:text-green-400' : 'text-slate-900 dark:text-white'}`}
                          >
                            {getCourseTitle(lesson, lang)}
                          </span>
                          {isCompleted ? (
                            <span className="text-green-500 dark:text-green-400">✓</span>
                          ) : (
                            <span className="text-cyan-500 dark:text-cyan-400">→</span>
                          )}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Web3 Oracle */}
        <div className="mt-8">
          <Web3Oracle />
        </div>
      </main>
    </div>
  );
};

export default DashboardPage;
