import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Menu, X } from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import LanguageSwitcher from './LanguageSwitcher';

/**
 * 移动端汉堡菜单导航
 * items: [{ label, to, icon? }] — 导航链接列表
 * extra: 额外的按钮组件（如搜索按钮）
 * hideFrom: 'sm' | 'md' — 从哪个断点起隐藏汉堡菜单（需与页面桌面导航断点保持一致）
 */
const MobileNav = ({ items = [], extra = null, hideFrom = 'sm' }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const closeButtonRef = useRef(null);
  const previousFocusRef = useRef(null);
  const wasOpenRef = useRef(false);

  const hideClass = hideFrom === 'md' ? 'md:hidden' : 'sm:hidden';
  const openMenuLabel = t('nav.openMenu', 'Open menu');
  const closeMenuLabel = t('nav.closeMenu', 'Close menu');

  useEffect(() => {
    if (open) {
      if (!wasOpenRef.current) {
        previousFocusRef.current = document.activeElement;
      }
      wasOpenRef.current = true;
      closeButtonRef.current?.focus();

      const handleKeyDown = (event) => {
        if (event.key === 'Escape') {
          setOpen(false);
        }
      };
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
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
  }, [open]);

  const drawerOverlay = open ? (
    <div className={`fixed inset-0 z-50 ${hideClass}`}>
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
      {/* Drawer */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={openMenuLabel}
        className="absolute right-0 top-0 h-full w-64 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-700 p-6 shadow-2xl overflow-y-auto"
      >
        <button
          ref={closeButtonRef}
          type="button"
          onClick={() => setOpen(false)}
          aria-label={closeMenuLabel}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <nav className="mt-8 space-y-4">
          {items.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 px-3 py-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {item.icon}
              <span>{item.label}</span>
            </Link>
          ))}

          {extra && (
            <div
              className="pt-2 border-t border-slate-200 dark:border-slate-700"
              onClick={() => setOpen(false)}
            >
              {extra}
            </div>
          )}

          <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center gap-3">
            <ThemeToggle />
            <LanguageSwitcher />
          </div>
        </nav>
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={openMenuLabel}
        aria-expanded={open}
        className={`${hideClass} p-2 rounded-lg text-slate-600 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-400 hover:bg-slate-200/70 dark:hover:bg-slate-800/50 transition-colors`}
      >
        <Menu className="w-5 h-5" />
      </button>

      {drawerOverlay &&
        (typeof document !== 'undefined' && document.body
          ? createPortal(drawerOverlay, document.body)
          : drawerOverlay)}
    </>
  );
};

export default MobileNav;
