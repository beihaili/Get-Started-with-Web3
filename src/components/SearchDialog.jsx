import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Fuse from 'fuse.js';
import { Clock, Compass, Search, X } from 'lucide-react';
import { useSearchStore } from '../store/useSearchStore';
import { COURSE_DATA, getCourseTitle } from '../config/courseData';
import { useI18nSections } from '../i18n/useI18nSections';
import { trackAnalyticsEvent } from '../utils/analytics';

const QUICK_JUMP_MODULE_IDS = ['module-1', 'module-2', 'module-4'];

const SearchDialog = () => {
  const navigate = useNavigate();
  const { lang } = useParams();
  const { t } = useTranslation();
  const inputRef = useRef(null);
  const previousFocusRef = useRef(null);
  const wasOpenRef = useRef(false);
  const {
    isSearchOpen,
    searchQuery,
    searchHistory,
    closeSearch,
    setSearchQuery,
    addToHistory,
    clearHistory,
  } = useSearchStore();
  const searchTranslationsReady = useI18nSections(isSearchOpen ? ['search'] : [], lang);
  const [selectedIndex, setSelectedIndex] = useState(0);

  // Build bilingual Fuse.js index once
  const fuse = useMemo(() => {
    const items = COURSE_DATA.flatMap((module) =>
      module.lessons.map((lesson) => ({
        moduleId: module.id,
        module,
        moduleTitle: module.title,
        moduleTitleEn: module.titleEn || '',
        lessonId: lesson.id,
        lesson,
        lessonTitle: lesson.title,
        lessonTitleEn: lesson.titleEn || '',
      }))
    );
    return new Fuse(items, {
      keys: ['lessonTitle', 'lessonTitleEn', 'moduleTitle', 'moduleTitleEn'],
      threshold: 0.4,
      includeMatches: true,
    });
  }, []);

  // Starter quick-jump lessons shown when query is empty
  const quickJumpItems = useMemo(
    () =>
      QUICK_JUMP_MODULE_IDS.map((moduleId) => {
        const mod = COURSE_DATA.find((item) => item.id === moduleId);
        const lesson = mod?.lessons?.[0];
        if (!mod || !lesson) return null;
        return {
          moduleId: mod.id,
          module: mod,
          lessonId: lesson.id,
          lesson,
        };
      }).filter(Boolean),
    []
  );

  const hasQuery = searchQuery.trim().length > 0;

  // Fuzzy search results
  const flatResults = useMemo(() => {
    if (!hasQuery) return [];
    return fuse.search(searchQuery).map((result) => result.item);
  }, [hasQuery, searchQuery, fuse]);

  const navigableItems = hasQuery ? flatResults : quickJumpItems;

  // Group results by module while preserving search relevance order
  const grouped = useMemo(
    () =>
      flatResults.reduce((acc, item) => {
        const groupKey = item.moduleId;
        if (!acc[groupKey]) {
          acc[groupKey] = {
            moduleTitle: getCourseTitle(item.module, lang),
            items: [],
          };
        }
        acc[groupKey].items.push(item);
        return acc;
      }, {}),
    [flatResults, lang]
  );

  const activeIndex =
    navigableItems.length > 0 ? Math.min(selectedIndex, navigableItems.length - 1) : 0;

  const handleSelect = useCallback(
    (item, index = selectedIndex) => {
      trackAnalyticsEvent('search_result_select', {
        event_category: 'content_discovery',
        language: lang,
        query_length: searchQuery.trim().length,
        search_results_count: navigableItems.length,
        module_id: item.moduleId,
        lesson_id: item.lessonId,
        result_rank: index + 1,
      });
      addToHistory(searchQuery);
      closeSearch();
      navigate(`/${lang}/learn/${item.moduleId}/${item.lessonId}`);
    },
    [addToHistory, closeSearch, navigableItems.length, lang, navigate, searchQuery, selectedIndex]
  );

  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === 'Escape') {
        closeSearch();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          navigableItems.length > 0 ? (prev + 1) % navigableItems.length : 0
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          navigableItems.length > 0 ? (prev === 0 ? navigableItems.length - 1 : prev - 1) : 0
        );
      } else if (
        e.key === 'Enter' &&
        !e.nativeEvent?.isComposing &&
        e.keyCode !== 229 &&
        navigableItems.length > 0
      ) {
        e.preventDefault();
        handleSelect(navigableItems[activeIndex], activeIndex);
      }
    },
    [closeSearch, navigableItems, activeIndex, handleSelect]
  );

  const handleClearInput = () => {
    setSelectedIndex(0);
    setSearchQuery('');
    inputRef.current?.focus();
  };

  const handleSelectHistoryTerm = (term) => {
    setSelectedIndex(0);
    setSearchQuery(term);
    inputRef.current?.focus();
  };

  // Save/restore focus across open/close and auto-focus search input
  useEffect(() => {
    if (isSearchOpen) {
      if (!wasOpenRef.current) {
        previousFocusRef.current = document.activeElement;
      }
      wasOpenRef.current = true;
      if (searchTranslationsReady) {
        const timer = setTimeout(() => inputRef.current?.focus(), 50);
        return () => clearTimeout(timer);
      }
      return undefined;
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      const previous = previousFocusRef.current;
      previousFocusRef.current = null;
      if (previous && typeof previous.focus === 'function' && document.contains(previous)) {
        previous.focus();
      }
    }
    return undefined;
  }, [isSearchOpen, searchTranslationsReady]);

  if (!isSearchOpen || !searchTranslationsReady) return null;

  let globalIndex = 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] sm:pt-[15vh]"
      onClick={closeSearch}
    >
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('search.dialogLabel')}
        className="relative w-full max-w-lg mx-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Input */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-700">
          <Search className="w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            value={searchQuery}
            onChange={(e) => {
              setSelectedIndex(0);
              setSearchQuery(e.target.value);
            }}
            onKeyDown={handleKeyDown}
            placeholder={t('search.placeholder')}
            aria-label={t('search.inputLabel')}
            className="flex-1 bg-transparent text-slate-900 dark:text-white placeholder-slate-500 outline-none text-base"
          />
          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={handleClearInput}
              aria-label={t('search.clearInput')}
              className="p-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <span className="h-4 w-px bg-slate-200 dark:bg-slate-700 shrink-0" aria-hidden="true" />
          <button
            type="button"
            onClick={closeSearch}
            aria-label={t('search.closeLabel')}
            className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Empty-query helper: recent searches + quick jumps */}
        {!hasQuery ? (
          <div className="max-h-80 overflow-y-auto">
            {searchHistory.length > 0 && (
              <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 uppercase tracking-wider">
                    <Clock className="w-3.5 h-3.5" />
                    {t('search.recentSearches')}
                  </span>
                  <button
                    type="button"
                    onClick={clearHistory}
                    className="text-xs font-medium text-slate-500 hover:text-cyan-600 dark:hover:text-cyan-400 transition-colors"
                  >
                    {t('search.clearHistory')}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {searchHistory.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => handleSelectHistoryTerm(term)}
                      className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-cyan-500/15 hover:text-cyan-700 dark:hover:text-cyan-300 transition-colors"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div role="listbox" aria-label={t('search.quickJumps')}>
              <div className="px-4 py-2 text-xs font-medium text-slate-500 uppercase tracking-wider bg-slate-100/50 dark:bg-slate-800/50 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5" />
                {t('search.quickJumps')}
              </div>
              {quickJumpItems.map((item, idx) => (
                <button
                  key={item.lessonId}
                  type="button"
                  role="option"
                  aria-selected={idx === activeIndex}
                  onClick={() => handleSelect(item, idx)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`w-full px-4 py-3 text-left transition-colors ${
                    idx === activeIndex
                      ? 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="text-sm font-medium">{getCourseTitle(item.lesson, lang)}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {getCourseTitle(item.module, lang)}
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* Search Results */
          <div className="max-h-80 overflow-y-auto" role="listbox">
            {flatResults.length === 0 && (
              <div className="px-4 py-8 text-center text-slate-500">{t('search.noResults')}</div>
            )}

            {Object.entries(grouped).map(([moduleId, group]) => (
              <div key={moduleId}>
                <div className="px-4 py-2 text-xs font-medium text-slate-500 uppercase tracking-wider bg-slate-100/50 dark:bg-slate-800/50">
                  {group.moduleTitle}
                </div>
                {group.items.map((item) => {
                  const idx = globalIndex++;
                  return (
                    <button
                      key={item.lessonId}
                      type="button"
                      role="option"
                      aria-selected={idx === activeIndex}
                      onClick={() => handleSelect(item, idx)}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className={`w-full px-4 py-3 text-left transition-colors ${
                        idx === activeIndex
                          ? 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {getCourseTitle(item.lesson, lang)}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}

        {/* Footer hint */}
        <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-700 flex gap-4 text-xs text-slate-500">
          <span>{t('search.hintNavigate')}</span>
          <span>{t('search.hintSelect')}</span>
          <span>{t('search.hintClose')}</span>
        </div>
      </div>
    </div>
  );
};

export default SearchDialog;
