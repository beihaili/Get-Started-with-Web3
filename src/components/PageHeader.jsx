import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import SearchButton from './SearchButton';
import ThemeToggle from './ThemeToggle';
import LanguageSwitcher from './LanguageSwitcher';

/**
 * 统一子页面粘性顶部导航栏
 * 封装返回入口、自定义右侧状态插槽、全局搜索、主题切换与语言切换，消除子页面的手写顶栏重复。
 */
export default function PageHeader({ backTo, backLabel, rightSlot = null }) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 backdrop-blur-md">
      <div className="container mx-auto px-4 py-3.5 flex items-center justify-between gap-4">
        <Link
          to={backTo}
          className="flex items-center gap-2 text-slate-500 dark:text-slate-400 hover:text-cyan-500 dark:hover:text-cyan-300 transition-colors text-sm sm:text-base"
        >
          <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
          <span>{backLabel}</span>
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          {rightSlot}
          <SearchButton compact />
          <ThemeToggle />
          <LanguageSwitcher />
        </div>
      </div>
    </header>
  );
}
