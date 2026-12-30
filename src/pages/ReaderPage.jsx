import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  CheckCircle,
  Share2,
  Award,
  Wrench,
  List,
  X,
  Search,
  BookOpen,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import ThankAuthorButton from '../components/ThankAuthorButton';
import { useUserStore } from '../store/useUserStore';
import { useContentStore } from '../store/useContentStore';
import { useSearchStore } from '../store/useSearchStore';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MarkdownRenderer } from '../features/content';
import { AiTutor } from '../features/ai-tutor';
import { MultiQuiz, QUIZ_BANK } from '../features/quiz';
import {
  findCourseLesson,
  getSequentialLessons,
  getCourseFallbackContent,
  getCourseTitle,
  getLessonKey,
  resolveLessonLabLink,
} from '../config/courseData';
import { buildGithubBlobUrl } from '../config/siteConfig';
import ShareCard from '../components/ShareCard';
import SponsorBanner from '../components/SponsorBanner';
import LanguageSwitcher from '../components/LanguageSwitcher';
import ThemeToggle from '../components/ThemeToggle';
import MobileNav from '../components/MobileNav';
import SearchButton from '../components/SearchButton';
import SeoHead from '../components/SeoHead';
import ContentSkeleton from '../components/ContentSkeleton';
import ScrollToTop from '../components/ScrollToTop';
import { estimateReadingTime } from '../utils/readingTime';
import { useSwipe } from '../hooks/useSwipe';
import { trackAnalyticsEvent } from '../utils/analytics';

function getFocusableElements(container) {
  if (!container) {
    return [];
  }

  return Array.from(
    container.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  );
}

/**
 * 课程阅读页面
 * 显示课程内容、Markdown渲染、AI助教
 */
const ReaderPage = () => {
  const { lang, moduleId, lessonId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const {
    markLessonComplete,
    unmarkLessonComplete,
    getLessonProgress,
    getModuleProgress,
    recordQuizScore,
    checkModuleBadges,
    recordLastVisitedLesson,
  } = useUserStore();
  const fetchLessonContent = useContentStore((s) => s.fetchLessonContent);
  const fetchImageMetadata = useContentStore((s) => s.fetchImageMetadata);
  const publicBasePath = useContentStore((s) => s.basePath);
  const openSearch = useSearchStore((s) => s.openSearch);

  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [retryToken, setRetryToken] = useState(0);
  const [basePath, setBasePath] = useState('');
  const [imageMetadata, setImageMetadata] = useState({});
  const [imageMetadataBase, setImageMetadataBase] = useState('');
  const [showShareCard, setShowShareCard] = useState(false);
  const [isLessonDrawerOpen, setIsLessonDrawerOpen] = useState(false);
  const [completionToastLessonKey, setCompletionToastLessonKey] = useState(null);

  const drawerRef = useRef(null);
  const closeDrawerButtonRef = useRef(null);
  const previousFocusRef = useRef(null);
  const toastTimerRef = useRef(null);

  const lessonKey = getLessonKey(moduleId, lessonId);
  const isCompleted = getLessonProgress(lessonKey);
  const showCompletionToast = completionToastLessonKey === lessonKey;

  // 查找当前课程信息
  const { module: currentModule, lesson: currentLesson } = findCourseLesson(moduleId, lessonId);
  const currentModuleTitle = getCourseTitle(currentModule, lang);
  const currentLessonTitle = getCourseTitle(currentLesson, lang);
  const labLink = resolveLessonLabLink(currentLesson, lang);

  const clearCompletionToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setCompletionToastLessonKey(null);
  }, []);

  useEffect(() => {
    return () => {
      clearCompletionToast();
    };
  }, [moduleId, lessonId, clearCompletionToast]);

  useEffect(() => {
    if (currentLesson && moduleId && lessonId) {
      recordLastVisitedLesson(moduleId, lessonId);
    }
  }, [currentLesson, moduleId, lessonId, recordLastVisitedLesson]);

  useEffect(() => {
    window.scrollTo(0, 0);

    if (!currentLesson) {
      return undefined;
    }

    let cancelled = false;

    const loadContent = async () => {
      setLoading(true);
      setError(null);
      try {
        const [lessonContent, metadata] = await Promise.all([
          fetchLessonContent(lang, currentLesson.path),
          fetchImageMetadata(),
        ]);

        if (cancelled) {
          return;
        }

        setContent(
          lessonContent ||
            getCourseFallbackContent(currentLesson, lang) ||
            t('reader.loadingFallback')
        );

        const base = `${currentLesson.path.replace(/\/+$/, '')}/`;
        setBasePath(`${publicBasePath}content/${lang}/${base}`);
        setImageMetadataBase(`${lang}/${base}`);
        setImageMetadata(metadata);
      } catch (err) {
        if (cancelled) {
          return;
        }
        console.error('Failed to load lesson:', err);
        setError(err.message);
        setContent(getCourseFallbackContent(currentLesson, lang) || t('reader.loadFailedFallback'));
        setImageMetadata({});
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadContent();

    return () => {
      cancelled = true;
    };
  }, [
    lang,
    moduleId,
    lessonId,
    retryToken,
    currentLesson,
    fetchLessonContent,
    fetchImageMetadata,
    publicBasePath,
    t,
  ]);

  const handleMarkComplete = useCallback(
    (score, total) => {
      const isQuizCompletion = typeof score === 'number' && typeof total === 'number';
      trackAnalyticsEvent('lesson_complete', {
        event_category: 'learning',
        language: lang,
        module_id: moduleId,
        lesson_id: lessonId,
        completion_source: isQuizCompletion ? 'quiz' : 'manual',
        ...(isQuizCompletion ? { quiz_score: score, quiz_total: total } : {}),
      });

      if (isQuizCompletion) {
        recordQuizScore(lessonId, score, total);
      }
      markLessonComplete(lessonKey);
      checkModuleBadges(moduleId);

      if (!isQuizCompletion) {
        if (toastTimerRef.current) {
          window.clearTimeout(toastTimerRef.current);
        }
        setCompletionToastLessonKey(lessonKey);
        toastTimerRef.current = window.setTimeout(() => {
          setCompletionToastLessonKey((current) => (current === lessonKey ? null : current));
          toastTimerRef.current = null;
        }, 5000);
      }
    },
    [lang, moduleId, lessonId, lessonKey, recordQuizScore, markLessonComplete, checkModuleBadges]
  );

  const handleToggleComplete = useCallback(() => {
    if (isCompleted) {
      clearCompletionToast();
      unmarkLessonComplete(lessonKey);
    } else {
      handleMarkComplete();
    }
  }, [isCompleted, clearCompletionToast, unmarkLessonComplete, lessonKey, handleMarkComplete]);

  // 跨模块查找上一讲和下一讲
  const { prev: prevEntry, next: nextEntry } = getSequentialLessons(moduleId, lessonId);

  const navigateToEntry = useCallback(
    (entry) => {
      if (!entry) {
        return;
      }

      setIsLessonDrawerOpen(false);
      navigate(`/${lang}/learn/${entry.module.id}/${entry.lesson.id}`);
    },
    [lang, navigate]
  );

  const swipeHandlers = useSwipe({
    onSwipeLeft: () => navigateToEntry(nextEntry),
    onSwipeRight: () => navigateToEntry(prevEntry),
  });

  useEffect(() => {
    if (!isLessonDrawerOpen) {
      return undefined;
    }

    previousFocusRef.current = document.activeElement;
    const focusTimer = window.setTimeout(() => closeDrawerButtonRef.current?.focus(), 0);

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsLessonDrawerOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [isLessonDrawerOpen]);

  const handleDrawerKeyDown = (event) => {
    if (event.key !== 'Tab') {
      return;
    }

    const focusableElements = getFocusableElements(drawerRef.current);
    if (focusableElements.length === 0) {
      return;
    }

    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];

    if (event.shiftKey && document.activeElement === firstElement) {
      event.preventDefault();
      lastElement.focus();
    } else if (!event.shiftKey && document.activeElement === lastElement) {
      event.preventDefault();
      firstElement.focus();
    }
  };

  // Check if all lessons in this module are completed
  const moduleLessonKeys = currentModule?.lessons.map((l) => getLessonKey(moduleId, l.id)) || [];
  const moduleProgress = getModuleProgress(moduleLessonKeys);
  const isModuleComplete = moduleLessonKeys.length > 0 && moduleProgress.percentage === 100;

  const pageTitle = currentLesson
    ? `${currentLessonTitle} | ${currentModuleTitle} | Web3 Starter`
    : 'Web3 Starter';
  const pageDescription = currentLesson
    ? `${currentLessonTitle} - ${currentModuleTitle} ${t('reader.pageDescSuffix')}`
    : 'Web3 Starter';
  const displayLoading = currentLesson ? loading : false;
  const githubLessonUrl = currentLesson
    ? buildGithubBlobUrl(`${lang}/${currentLesson.path}`)
    : null;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <SeoHead
        title={pageTitle}
        description={pageDescription}
        routePath={`/learn/${moduleId}/${lessonId}`}
        type="article"
        moduleTitle={currentModuleTitle}
        lang={lang}
      />
      {/* Header */}
      <nav
        aria-label={t('reader.navLabel')}
        className="sticky top-0 z-10 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 backdrop-blur-md"
      >
        <div className="container mx-auto px-2 sm:px-4 py-4 flex items-center justify-between gap-2">
          <Link
            to={`/${lang}/dashboard`}
            className="flex min-h-11 min-w-11 items-center justify-center gap-2 text-slate-600 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-400 transition-colors shrink-0 md:min-h-0 md:min-w-0"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="sr-only sm:not-sr-only">{t('nav.backToCourses')}</span>
          </Link>

          <div className="flex items-center gap-3">
            {/* Desktop nav */}
            <div className="hidden md:flex items-center gap-3">
              {currentModuleTitle && (
                <span className="text-slate-500 dark:text-slate-400 text-sm">
                  {currentModuleTitle}
                </span>
              )}

              <SearchButton compact />

              {currentLesson &&
                (isCompleted ? (
                  <button
                    type="button"
                    onClick={handleToggleComplete}
                    title={t('reader.unmarkHint')}
                    aria-label={`${t('reader.completed')} - ${t('reader.unmarkHint')}`}
                    className="group flex items-center gap-2 px-4 py-2 bg-green-500/10 hover:bg-slate-200/80 dark:hover:bg-slate-800 border border-green-500/30 hover:border-slate-300 dark:hover:border-slate-600 rounded-lg transition-colors text-sm font-medium"
                  >
                    <CheckCircle className="w-4 h-4 text-green-600 dark:text-green-400" />
                    <span className="text-green-700 dark:text-green-400 group-hover:hidden">
                      {t('reader.completed')}
                    </span>
                    <span className="hidden group-hover:inline text-slate-700 dark:text-slate-300">
                      {t('reader.unmarkComplete')}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleToggleComplete}
                    className="px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg transition-colors text-sm font-medium"
                  >
                    {t('reader.markComplete')}
                  </button>
                ))}
              <ThemeToggle />
              <LanguageSwitcher />
            </div>

            {/* Mobile: mark-complete toggle stays visible + lesson drawer + hamburger */}
            <div className="flex md:hidden items-center gap-2 [&>button]:flex [&>button]:min-h-11 [&>button]:min-w-11 [&>button]:items-center [&>button]:justify-center">
              {currentLesson &&
                (isCompleted ? (
                  <button
                    type="button"
                    onClick={handleToggleComplete}
                    title={t('reader.unmarkHint')}
                    aria-label={`${t('reader.completed')} - ${t('reader.unmarkHint')}`}
                    className="flex items-center gap-1 px-3 py-1.5 bg-green-500/10 hover:bg-green-500/20 border border-green-500/30 rounded-lg transition-colors"
                  >
                    <CheckCircle className="w-4 h-4 text-green-600 dark:text-green-400" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleToggleComplete}
                    className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg transition-colors text-sm font-medium"
                  >
                    {t('reader.markComplete')}
                  </button>
                ))}
              {currentModule && (
                <button
                  type="button"
                  onClick={() => setIsLessonDrawerOpen(true)}
                  aria-label={t('reader.openLessonList')}
                  className="p-2 rounded-lg border border-slate-200 bg-white/80 text-slate-600 transition-colors hover:text-cyan-500 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:text-cyan-400"
                >
                  <List className="w-5 h-5" />
                </button>
              )}
              <MobileNav
                hideFrom="md"
                items={[
                  {
                    label: t('nav.backToCourses'),
                    to: `/${lang}/dashboard`,
                    icon: <ArrowLeft className="w-4 h-4" />,
                  },
                  {
                    label: t('nav.glossary'),
                    to: `/${lang}/glossary`,
                    icon: <BookOpen className="w-4 h-4" />,
                  },
                  {
                    label: t('nav.badges'),
                    to: `/${lang}/badges`,
                    icon: <Award className="w-4 h-4" />,
                  },
                ]}
                extra={
                  <button
                    type="button"
                    onClick={() => {
                      setIsLessonDrawerOpen(false);
                      openSearch();
                    }}
                    className="flex items-center gap-3 px-3 py-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 w-full transition-colors"
                  >
                    <Search className="w-4 h-4" />
                    <span>{t('nav.searchCourses')}</span>
                  </button>
                }
              />
            </div>
          </div>
        </div>
      </nav>

      {isLessonDrawerOpen && currentModule && (
        <div className="z-40 md:hidden" style={{ position: 'fixed', inset: 0 }}>
          <div
            className="bg-black/50"
            style={{ position: 'absolute', inset: 0 }}
            onClick={() => setIsLessonDrawerOpen(false)}
          />
          <aside
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label={t('reader.lessonListLabel', { moduleTitle: currentModuleTitle })}
            onKeyDown={handleDrawerKeyDown}
            className="flex flex-col border-r border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-950"
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              height: '100%',
              width: '20rem',
              maxWidth: '86vw',
            }}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-cyan-600 dark:text-cyan-500">
                  {t('reader.lessonList')}
                </p>
                <h2 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                  {currentModuleTitle}
                </h2>
              </div>
              <button
                type="button"
                ref={closeDrawerButtonRef}
                onClick={() => setIsLessonDrawerOpen(false)}
                aria-label={t('reader.closeLessonList')}
                className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="min-h-0 flex-1 overflow-y-auto p-3" aria-label={t('reader.lessonList')}>
              {currentModule.lessons.map((lesson) => {
                const active = lesson.id === lessonId;
                const lessonDone = getLessonProgress(getLessonKey(moduleId, lesson.id));

                return (
                  <Link
                    key={lesson.id}
                    to={`/${lang}/learn/${moduleId}/${lesson.id}`}
                    onClick={() => setIsLessonDrawerOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center justify-between gap-2 rounded-lg px-3 py-3 text-sm transition-colors ${
                      active
                        ? 'bg-cyan-500/10 text-cyan-700 ring-1 ring-cyan-500/20 dark:text-cyan-300'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="truncate">{getCourseTitle(lesson, lang)}</span>
                    {lessonDone && (
                      <span
                        aria-label={t('reader.completed')}
                        className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-green-500/15 text-green-600 dark:text-green-400 text-xs font-bold shrink-0"
                      >
                        ✓
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Content */}
      <main className="container mx-auto px-4 py-8 max-w-4xl" {...swipeHandlers}>
        <div className="p-6 sm:p-8 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/50 dark:border-slate-700/50 rounded-xl">
          {displayLoading ? (
            <ContentSkeleton />
          ) : !currentLesson ? (
            <div className="p-6 sm:p-8 text-center space-y-4">
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                {t('reader.courseNotFound')}
              </h1>
              <p className="text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                {t('reader.courseNotFoundDesc')}
              </p>
              <Link
                to={`/${lang}/dashboard`}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg font-medium transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                {t('nav.backToCourses')}
              </Link>
            </div>
          ) : error ? (
            <div className="p-6 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 rounded-xl space-y-4">
              <div>
                <p className="text-red-700 dark:text-red-400 font-semibold mb-1">
                  {t('reader.loadFailedStrong')}
                </p>
                <p className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed">
                  {t('reader.loadFailedFriendly')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setRetryToken((prev) => prev + 1)}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-sm font-medium transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                  {t('reader.retryLoad')}
                </button>
                {githubLessonUrl && (
                  <a
                    href={githubLessonUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-600 rounded-lg text-sm font-medium transition-colors"
                  >
                    <ExternalLink className="w-4 h-4" />
                    {t('reader.viewOnGithub')}
                  </a>
                )}
                <Link
                  to={`/${lang}/dashboard`}
                  className="inline-flex items-center gap-2 px-4 py-2 text-slate-600 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-400 text-sm font-medium transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  {t('nav.backToCourses')}
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* Lesson Title */}
              <div className="mb-8">
                <div className="flex flex-wrap items-center gap-3 mb-4">
                  <div className="inline-block px-3 py-1 bg-cyan-500/10 border border-cyan-500/20 rounded-full">
                    <span className="text-cyan-700 dark:text-cyan-400 text-sm font-medium">
                      {currentModuleTitle}
                    </span>
                  </div>
                  {!loading && content && (
                    <span className="text-slate-500 dark:text-slate-400 text-sm">
                      {t('reader.readingTime', { minutes: estimateReadingTime(content, lang) })}
                    </span>
                  )}
                </div>
                <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white mb-4">
                  {currentLessonTitle}
                </h1>
              </div>

              {/* Lab CTA */}
              {labLink && (
                <div className="mb-8">
                  {labLink.isExternal ? (
                    <a
                      href={labLink.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={t('reader.startLab')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-rose-500 to-orange-500 hover:from-rose-600 hover:to-orange-600 text-white rounded-lg font-medium transition-all"
                    >
                      <Wrench className="w-4 h-4" />
                      {t('reader.startLab')}
                    </a>
                  ) : (
                    <Link
                      to={labLink.href}
                      state={{ from: location.pathname }}
                      aria-label={t('reader.startLab')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-rose-500 to-orange-500 hover:from-rose-600 hover:to-orange-600 text-white rounded-lg font-medium transition-all"
                    >
                      <Wrench className="w-4 h-4" />
                      {t('reader.startLab')}
                    </Link>
                  )}
                </div>
              )}

              {/* Sponsor Banner (gold tier only, null if no gold sponsors) */}
              <SponsorBanner />

              {/* Markdown Content */}
              <div className="prose dark:prose-invert max-w-none">
                <MarkdownRenderer
                  content={content}
                  basePath={basePath}
                  imageMetadata={imageMetadata}
                  imageMetadataBase={imageMetadataBase}
                  lang={lang}
                />
              </div>

              {/* Quiz Section */}
              {QUIZ_BANK[lessonId] && (
                <div className="mt-8 pt-8 border-t border-slate-200 dark:border-slate-700">
                  <MultiQuiz
                    key={lessonId}
                    lessonId={lessonId}
                    onPass={handleMarkComplete}
                    onNextLesson={nextEntry ? () => navigateToEntry(nextEntry) : null}
                  />
                </div>
              )}

              {/* Navigation Buttons */}
              {(prevEntry || nextEntry) && (
                <div className="flex gap-4 mt-8 pt-8 border-t border-slate-200 dark:border-slate-700">
                  {prevEntry && (
                    <Link
                      to={`/${lang}/learn/${prevEntry.module.id}/${prevEntry.lesson.id}`}
                      className="flex flex-col items-start px-4 sm:px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white rounded-lg transition-colors max-w-[48%]"
                    >
                      <span className="text-sm sm:text-base font-medium">
                        ←{' '}
                        {prevEntry.module.id !== moduleId ? (
                          <span>
                            {t('reader.prevModule', {
                              title: getCourseTitle(prevEntry.module, lang),
                            })}
                          </span>
                        ) : (
                          <>
                            <span className="hidden sm:inline">{t('reader.prevLessonFull')}</span>
                            <span className="sm:hidden">{t('reader.prevLesson')}</span>
                          </>
                        )}
                      </span>
                      <span className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 truncate max-w-full mt-0.5">
                        {getCourseTitle(prevEntry.lesson, lang)}
                      </span>
                    </Link>
                  )}

                  {nextEntry && (
                    <Link
                      to={`/${lang}/learn/${nextEntry.module.id}/${nextEntry.lesson.id}`}
                      className="flex flex-col items-end px-4 sm:px-5 py-2.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg transition-colors ml-auto max-w-[48%] text-right"
                    >
                      <span className="text-sm sm:text-base font-medium">
                        {nextEntry.module.id !== moduleId ? (
                          <span>
                            {t('reader.nextModule', {
                              title: getCourseTitle(nextEntry.module, lang),
                            })}
                          </span>
                        ) : (
                          <>
                            <span className="hidden sm:inline">{t('reader.nextLessonFull')}</span>
                            <span className="sm:hidden">{t('reader.nextLesson')}</span>
                          </>
                        )}{' '}
                        →
                      </span>
                      <span className="hidden sm:block text-xs text-cyan-100 truncate max-w-full mt-0.5">
                        {getCourseTitle(nextEntry.lesson, lang)}
                      </span>
                    </Link>
                  )}
                </div>
              )}

              {/* Thank author CTA */}
              <ThankAuthorButton />

              {/* Module completion banner */}
              {isModuleComplete && (
                <div className="mt-8 p-6 bg-gradient-to-r from-cyan-500/10 to-purple-500/10 border border-cyan-500/20 rounded-xl text-center">
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                    {t('reader.moduleCompleteTitle', { moduleTitle: currentModuleTitle })}
                  </h3>
                  <p className="text-slate-600 dark:text-slate-400 mb-4">
                    {t('reader.moduleCompleteDesc')}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowShareCard(true)}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 text-white rounded-lg transition-all font-medium"
                  >
                    <Share2 className="w-4 h-4" />
                    {t('reader.shareAchievement')}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* Non-blocking completion undo toast */}
      {showCompletionToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-4 sm:left-6 z-40 flex items-center gap-3 px-4 py-3 rounded-xl bg-slate-900 dark:bg-slate-800 text-white border border-slate-700 shadow-xl text-sm"
        >
          <CheckCircle className="w-4 h-4 text-green-400 shrink-0" />
          <span>{t('reader.markedCompleteToast')}</span>
          <button
            type="button"
            onClick={() => {
              clearCompletionToast();
              unmarkLessonComplete(lessonKey);
            }}
            className="font-semibold text-cyan-400 hover:text-cyan-300 underline underline-offset-2 transition-colors"
          >
            {t('reader.undo')}
          </button>
        </div>
      )}

      {/* AI Tutor */}
      <AiTutor lessonContext={content} />

      <ScrollToTop raised />
      {showShareCard && <ShareCard onClose={() => setShowShareCard(false)} />}
    </div>
  );
};

export default ReaderPage;
