import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSearchStore } from '../store/useSearchStore';
import { getSearchShortcutLabel } from '../utils/platform';

/**
 * 可复用的全局搜索触发按钮
 * compact=true 用于子页面顶栏图标入口；compact=false 展示带平台快捷键提示（⌘K / Ctrl+K）的按钮。
 */
export default function SearchButton({ compact = false, className = '' }) {
  const { t } = useTranslation();
  const openSearch = useSearchStore((s) => s.openSearch);
  const label = t('nav.searchCourses', 'Search courses');
  const shortcut = getSearchShortcutLabel();

  if (compact) {
    return (
      <button
        type="button"
        onClick={openSearch}
        aria-label={label}
        title={`${label} (${shortcut})`}
        className={`p-2 rounded-lg text-slate-600 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-400 hover:bg-slate-200/70 dark:hover:bg-slate-800/50 transition-colors ${className}`}
      >
        <Search className="w-5 h-5" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={openSearch}
      aria-label={label}
      title={`${label} (${shortcut})`}
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-sm text-slate-600 dark:text-slate-300 hover:border-cyan-500/60 hover:text-cyan-600 dark:hover:text-cyan-300 transition-colors ${className}`}
    >
      <Search className="w-4 h-4 shrink-0" />
      <span>{label}</span>
      <kbd className="hidden sm:inline-block ml-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700/80 font-mono text-xs text-slate-500 dark:text-slate-400">
        {shortcut}
      </kbd>
    </button>
  );
}
