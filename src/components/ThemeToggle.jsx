import { Sun, Moon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useThemeStore } from '../store/useThemeStore';

/**
 * 暗色/亮色模式切换按钮
 */
const ThemeToggle = () => {
  const { theme, toggleTheme } = useThemeStore();
  const { t } = useTranslation();
  const label =
    theme === 'dark'
      ? t('nav.switchToLight', 'Switch to light mode')
      : t('nav.switchToDark', 'Switch to dark mode');

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className="p-2 rounded-lg text-slate-600 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-400 hover:bg-slate-200/70 dark:hover:bg-slate-800/50 transition-colors"
    >
      {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
    </button>
  );
};

export default ThemeToggle;
