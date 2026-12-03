import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useEffect } from 'react';
import {
  Rocket,
  BookOpen,
  Award,
  Users,
  Star,
  GitBranch,
  Bot,
  FileJson,
  Terminal,
  Copy,
  Check,
} from 'lucide-react';
import { ParticleBackground } from '../components/animations';
import { MouseSpotlight } from '../components/animations';
import { HashVisualizer } from '../components/interactive';
import { WalletSimulator } from '../components/interactive';
import {
  COURSE_DATA,
  getCourseTitle,
  getLessonKey,
  getResumeLesson,
  getTotalLessonCount,
} from '../config/courseData';
import { useUserStore } from '../store/useUserStore';
import DonationSection from '../components/DonationSection';
import SponsorSection from '../components/SponsorSection';
import LanguageSwitcher from '../components/LanguageSwitcher';
import ThemeToggle from '../components/ThemeToggle';
import SearchButton from '../components/SearchButton';
import SeoHead from '../components/SeoHead';
import { useClipboard } from '../hooks/useClipboard';
import { getLocalizedUserTitle } from '../utils/mergeProgress';
import { APP_BASE_PATH, GITHUB_REPO_URL, SITE_BASE_URL, joinBasePath } from '../config/siteConfig';
import { trackAnalyticsEvent } from '../utils/analytics';

const MCP_COMMAND = 'npm run mcp:web3';

/**
 * 着陆页（首页）
 */
const LandingPage = () => {
  const { lang } = useParams();
  const { t } = useTranslation();
  const { totalExperience, progress, studyStreak, lastVisitedLesson } = useUserStore();
  const { copied, copy } = useClipboard();

  const totalLessons = getTotalLessonCount();
  const completedCount = Object.values(progress).filter(Boolean).length;
  const resumeTarget = getResumeLesson(progress, lastVisitedLesson);
  const displayTitle = getLocalizedUserTitle(totalExperience, lang);

  const siteUrl = `${SITE_BASE_URL}/`;
  const llmsTxtUrl = joinBasePath(APP_BASE_PATH, '/llms.txt');
  const aiManifestUrl = joinBasePath(APP_BASE_PATH, '/ai/manifest.json');
  const githubRepoUrl = GITHUB_REPO_URL;

  const trackLandingCtaClick = (ctaId, placement, extra = {}) => {
    trackAnalyticsEvent('cta_click', {
      event_category: 'growth',
      cta_id: ctaId,
      placement,
      language: lang,
      ...extra,
    });
  };

  const trackAiEntrypointClick = (entrypoint) => {
    trackAnalyticsEvent('ai_entrypoint_click', {
      event_category: 'ai_native',
      entrypoint,
      placement: 'landing_ai_agent_entry',
      language: lang,
    });
  };

  const handleCopyMcpCommand = () => {
    trackAiEntrypointClick('mcp_command');
    copy(MCP_COMMAND);
  };

  useEffect(() => {
    let script = document.querySelector('script[data-platform-ld]');
    if (!script) {
      script = document.createElement('script');
      script.type = 'application/ld+json';
      script.setAttribute('data-platform-ld', 'true');
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'Get Started with Web3',
      url: siteUrl,
      publisher: {
        '@type': 'Organization',
        name: 'Get Started with Web3',
        url: githubRepoUrl,
      },
    });
  }, [githubRepoUrl, siteUrl]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 relative overflow-hidden">
      <SeoHead
        title={t('landing.pageTitle')}
        description={t('landing.subtitle')}
        routePath=""
        type="webpage"
        lang={lang}
      />
      <ParticleBackground />
      <MouseSpotlight />

      {/* Top Navigation Header */}
      <header className="relative z-20 border-b border-slate-200/70 dark:border-slate-800/70 bg-white/70 dark:bg-slate-950/70 backdrop-blur-md">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <Link
            to={`/${lang}`}
            className="text-sm sm:text-base font-bold bg-gradient-to-r from-cyan-500 to-blue-600 dark:from-cyan-400 dark:to-blue-500 bg-clip-text text-transparent shrink-0"
          >
            Get Started with Web3
          </Link>

          <nav
            aria-label={t('landing.navLabel')}
            className="hidden sm:flex items-center gap-5 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <Link
              to={`/${lang}/dashboard`}
              className="hover:text-cyan-500 dark:hover:text-cyan-400 transition-colors"
            >
              {t('landing.navCourses')}
            </Link>
            <Link
              to={`/${lang}/labs/wallet`}
              className="hover:text-cyan-500 dark:hover:text-cyan-400 transition-colors"
            >
              {t('landing.navLabs')}
            </Link>
            <Link
              to={`/${lang}/glossary`}
              className="hover:text-cyan-500 dark:hover:text-cyan-400 transition-colors"
            >
              {t('landing.navGlossary')}
            </Link>
            <Link
              to={`/${lang}/articles`}
              className="hover:text-cyan-500 dark:hover:text-cyan-400 transition-colors"
            >
              {t('landing.navArticles')}
            </Link>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <SearchButton compact />
            <ThemeToggle />
            <LanguageSwitcher />
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-12 sm:py-16 relative z-10">
        {/* Hero Section */}
        <div className="text-center mb-16">
          <div className="inline-block mb-6 px-4 py-1.5 bg-cyan-500/10 border border-cyan-500/20 rounded-full">
            <span className="text-cyan-600 dark:text-cyan-400 text-sm font-medium">
              {t('landing.heroBadge', { count: totalLessons })}
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl md:text-7xl font-black mb-6 bg-gradient-to-r from-cyan-400 via-blue-500 to-purple-600 bg-clip-text text-transparent leading-tight">
            Get Started
            <br />
            with Web3
          </h1>
          <p className="text-xl text-slate-600 dark:text-slate-300 max-w-2xl mx-auto mb-8">
            {t('landing.subtitle')}
          </p>
          {studyStreak > 0 && (
            <div className="inline-block mb-4 px-4 py-1.5 bg-orange-500/10 border border-orange-500/20 rounded-full">
              <span className="text-orange-500 dark:text-orange-400 text-sm font-medium">
                {t('landing.studyStreak', { count: studyStreak })}
              </span>
            </div>
          )}
          <div className="flex flex-wrap gap-3 sm:gap-4 justify-center items-center">
            {resumeTarget?.isResume ? (
              <>
                <Link
                  to={`/${lang}/learn/${resumeTarget.module.id}/${resumeTarget.lesson.id}`}
                  onClick={() => trackLandingCtaClick('start_learning', 'landing_hero')}
                  className="inline-flex items-center justify-center max-w-full px-7 py-3 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold rounded-full transition-all hover:scale-105 shadow-lg shadow-cyan-500/20"
                >
                  <span className="truncate max-w-[260px] sm:max-w-md">
                    {t('landing.continueLearning', {
                      title: getCourseTitle(resumeTarget.lesson, lang),
                    })}
                  </span>
                </Link>
                <Link
                  to={`/${lang}/dashboard`}
                  className="px-6 py-3 bg-white/80 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold rounded-full transition-all hover:scale-105 border border-slate-200 dark:border-slate-700"
                >
                  {t('landing.browseAllCourses')}
                </Link>
              </>
            ) : (
              <Link
                to={`/${lang}/dashboard`}
                onClick={() => trackLandingCtaClick('start_learning', 'landing_hero')}
                className="px-8 py-3 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold rounded-full transition-all hover:scale-105 shadow-lg shadow-cyan-500/20"
              >
                {t('landing.startLearning')}
              </Link>
            )}
            <a
              href={githubRepoUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                trackLandingCtaClick('github_repo', 'landing_hero', {
                  destination_hostname: new URL(githubRepoUrl).hostname,
                })
              }
              className="px-8 py-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-bold rounded-full transition-all hover:scale-105 border border-slate-200 dark:border-slate-700 flex items-center gap-2"
            >
              <GitBranch className="w-4 h-4" />
              GitHub
            </a>
          </div>
        </div>

        {/* Stats Bar */}
        <div className="max-w-3xl mx-auto mb-16">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-6 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/50 dark:border-slate-700/50 rounded-2xl">
            <div className="text-center">
              <div className="text-3xl font-bold text-cyan-500 dark:text-cyan-400">
                {COURSE_DATA.length}
              </div>
              <div className="text-sm text-slate-500 dark:text-slate-400">
                {t('landing.statsModules')}
              </div>
            </div>
            <div className="text-center sm:border-x border-slate-200 dark:border-slate-700">
              <div className="text-3xl font-bold text-blue-500 dark:text-blue-400">
                {totalLessons}
              </div>
              <div className="text-sm text-slate-500 dark:text-slate-400">
                {t('landing.statsLessons')}
              </div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-bold text-purple-500 dark:text-purple-400">5</div>
              <div className="text-sm text-slate-500 dark:text-slate-400">
                {t('landing.statsLayers')}
              </div>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="grid md:grid-cols-3 gap-6 max-w-4xl mx-auto mb-16">
          <Link
            to={`/${lang}/dashboard`}
            onClick={() => trackLandingCtaClick('start_learning_card', 'landing_quick_actions')}
            className="group p-6 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/50 dark:border-slate-700/50 rounded-xl hover:border-cyan-500/40 transition-all hover:scale-105"
          >
            <div className="flex flex-col items-center text-center">
              <Rocket className="w-12 h-12 text-cyan-400 mb-4 group-hover:animate-bounce" />
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                {t('landing.cardStartTitle')}
              </h3>
              <p className="text-slate-500 dark:text-slate-400">{t('landing.cardStartDesc')}</p>
              {completedCount > 0 && (
                <div className="mt-3 text-xs text-cyan-600 dark:text-cyan-400">
                  {t('landing.cardStartProgress', {
                    completed: completedCount,
                    total: totalLessons,
                  })}
                </div>
              )}
            </div>
          </Link>

          <Link
            to={`/${lang}/badges`}
            className="group p-6 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/50 dark:border-slate-700/50 rounded-xl hover:border-purple-500/40 transition-all hover:scale-105"
          >
            <div className="flex flex-col items-center text-center">
              <Award className="w-12 h-12 text-purple-400 mb-4 group-hover:animate-pulse" />
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                {t('landing.cardBadgesTitle')}
              </h3>
              <p className="text-slate-500 dark:text-slate-400">{t('landing.cardBadgesDesc')}</p>
              {totalExperience > 0 && (
                <div className="mt-3 text-xs text-purple-600 dark:text-purple-400">
                  {displayTitle} · {totalExperience} XP
                </div>
              )}
            </div>
          </Link>

          <a
            href={githubRepoUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              trackLandingCtaClick('github_repo', 'landing_quick_actions', {
                destination_hostname: new URL(githubRepoUrl).hostname,
              })
            }
            className="group p-6 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/50 dark:border-slate-700/50 rounded-xl hover:border-blue-500/40 transition-all hover:scale-105"
          >
            <div className="flex flex-col items-center text-center">
              <BookOpen className="w-12 h-12 text-blue-400 mb-4" />
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                {t('landing.cardGitHubTitle')}
              </h3>
              <p className="text-slate-500 dark:text-slate-400">{t('landing.cardGitHubDesc')}</p>
            </div>
          </a>
        </div>

        {/* AI Agent Entry */}
        <section className="max-w-4xl mx-auto mb-16">
          <div className="p-6 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/50 dark:border-slate-700/50 rounded-xl">
            <div className="flex flex-col md:flex-row md:items-start gap-5">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-500 to-purple-500 flex items-center justify-center shrink-0">
                <Bot className="w-6 h-6 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
                  {t('landing.agentTitle')}
                </h2>
                <p className="text-slate-500 dark:text-slate-400 mb-5">{t('landing.agentDesc')}</p>
                <div className="grid sm:grid-cols-3 gap-3">
                  <a
                    href={llmsTxtUrl}
                    onClick={() => trackAiEntrypointClick('llms.txt')}
                    className="flex items-center gap-2 px-4 py-3 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-200 hover:border-cyan-500/40 transition-colors"
                  >
                    <BookOpen className="w-4 h-4 text-cyan-400" />
                    llms.txt
                  </a>
                  <a
                    href={aiManifestUrl}
                    onClick={() => trackAiEntrypointClick('manifest.json')}
                    className="flex items-center gap-2 px-4 py-3 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-200 hover:border-purple-500/40 transition-colors"
                  >
                    <FileJson className="w-4 h-4 text-purple-400" />
                    manifest.json
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyMcpCommand}
                    title={t('landing.copyMcpCommand')}
                    aria-label={t('landing.copyMcpCommand')}
                    className="flex items-center justify-between gap-2 px-4 py-3 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono text-slate-700 dark:text-slate-200 hover:border-emerald-500/40 transition-colors cursor-pointer text-left"
                  >
                    <span className="flex items-center gap-2 min-w-0 truncate">
                      <Terminal className="w-4 h-4 text-emerald-500 dark:text-emerald-400 shrink-0" />
                      <span className="truncate">{MCP_COMMAND}</span>
                    </span>
                    {copied === MCP_COMMAND ? (
                      <span className="inline-flex items-center gap-1 text-xs font-sans text-emerald-600 dark:text-emerald-400 shrink-0">
                        <Check className="w-3.5 h-3.5" />
                        {t('landing.copied')}
                      </span>
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Demos */}
        <div className="max-w-4xl mx-auto mb-16">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white text-center mb-8">
            {t('landing.interactiveTitle')}
          </h2>
          <div className="grid md:grid-cols-2 gap-6">
            <HashVisualizer />
            <WalletSimulator />
          </div>
        </div>

        {/* Learning Path */}
        <div className="max-w-4xl mx-auto mb-16">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white text-center mb-8">
            {t('landing.learningPathTitle')}
          </h2>
          <div className="space-y-3">
            {COURSE_DATA.map((module, idx) => {
              const Icon = module.icon;
              const moduleCompletedCount = module.lessons.filter((lesson) =>
                Boolean(progress[getLessonKey(module.id, lesson.id)])
              ).length;
              const targetLesson =
                module.lessons.find((lesson) => !progress[getLessonKey(module.id, lesson.id)]) ||
                module.lessons[0];
              const isModuleDone =
                module.lessons.length > 0 && moduleCompletedCount === module.lessons.length;

              return (
                <Link
                  key={module.id}
                  to={`/${lang}/learn/${module.id}/${targetLesson.id}`}
                  className="flex items-center gap-4 p-4 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/50 dark:border-slate-700/50 rounded-xl hover:border-cyan-500/30 transition-all group"
                >
                  <div
                    className={`w-10 h-10 rounded-full bg-gradient-to-br ${module.color} flex items-center justify-center shrink-0`}
                  >
                    <Icon className="w-5 h-5 text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-slate-900 dark:text-white font-bold truncate">
                        {getCourseTitle(module, lang)}
                      </h3>
                      {isModuleDone ? (
                        <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          ✓ {t('landing.moduleCompleted')}
                        </span>
                      ) : moduleCompletedCount > 0 ? (
                        <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20">
                          {t('landing.moduleProgress', {
                            completed: moduleCompletedCount,
                            total: module.lessons.length,
                          })}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-slate-500 dark:text-slate-400 text-sm">
                      {t('landing.lessonsCount', { count: module.lessons.length })}
                    </p>
                  </div>
                  <span className="text-slate-500 group-hover:text-cyan-400 transition-colors text-sm shrink-0">
                    {idx === 0 ? t('landing.recommended') : t('landing.stage', { n: idx + 1 })} →
                  </span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Donation */}
        <DonationSection lang={lang} />

        {/* Sponsors */}
        <SponsorSection />

        {/* Community */}
        <div className="max-w-3xl mx-auto mb-16 text-center">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-6">
            {t('landing.communityTitle')}
          </h2>
          <div className="flex flex-wrap gap-4 justify-center">
            <a
              href="https://twitter.com/bhbtc1337"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                trackLandingCtaClick('twitter_profile', 'landing_community', {
                  destination_hostname: 'twitter.com',
                })
              }
              className="flex items-center gap-2 px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-full text-slate-900 dark:text-white text-sm transition-all hover:scale-105"
            >
              <Users className="w-4 h-4 text-cyan-400" />
              Twitter @bhbtc1337
            </a>
            <a
              href={githubRepoUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                trackLandingCtaClick('github_star', 'landing_community', {
                  destination_hostname: new URL(githubRepoUrl).hostname,
                })
              }
              className="flex items-center gap-2 px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-full text-slate-900 dark:text-white text-sm transition-all hover:scale-105"
            >
              <Star className="w-4 h-4 text-yellow-400" />
              {t('landing.starOnGithub')}
            </a>
          </div>
        </div>

        {/* Footer */}
        <footer className="text-center text-slate-500 text-sm border-t border-slate-200 dark:border-slate-800 pt-8 space-y-3">
          <p>{t('landing.footerLicense')}</p>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <Link
              to={`/${lang}/dashboard`}
              className="text-slate-500 hover:text-cyan-500 dark:hover:text-cyan-400 transition-colors"
            >
              {t('landing.navCourses')}
            </Link>
            <Link
              to={`/${lang}/labs/wallet`}
              className="text-slate-500 hover:text-cyan-500 dark:hover:text-cyan-400 transition-colors"
            >
              {t('landing.navLabs')}
            </Link>
            <Link
              to={`/${lang}/glossary`}
              className="text-slate-500 hover:text-cyan-500 dark:hover:text-cyan-400 transition-colors"
            >
              {t('landing.navGlossary')}
            </Link>
            <Link
              to={`/${lang}/articles`}
              className="text-slate-500 hover:text-cyan-500 dark:hover:text-cyan-400 transition-colors"
            >
              {t('landing.navArticles')}
            </Link>
            <Link
              to={`/${lang}/contributors`}
              className="text-slate-500 hover:text-cyan-500 dark:hover:text-cyan-400 transition-colors underline underline-offset-2"
            >
              {t('landing.navContributors')}
            </Link>
            <Link
              to={`/${lang}/support`}
              className="text-slate-500 hover:text-pink-400 transition-colors underline underline-offset-2"
            >
              {t('support.pageTitle')}
            </Link>
          </div>
        </footer>
      </main>
    </div>
  );
};

export default LandingPage;
