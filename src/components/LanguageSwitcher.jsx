import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { Globe } from 'lucide-react';
import { savePreferredLanguage } from '../config/siteConfig';

/**
 * Compact language selector.
 * Switches between zh and en by replacing the :lang segment in the URL
 * and remembers the user's manual choice for future root visits.
 */
export default function LanguageSwitcher() {
  const { lang } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const switchLang = (newLang) => {
    if (newLang === lang) return;
    savePreferredLanguage(newLang);
    // Use regex to handle both /en/... and /en (no trailing path)
    const newPath = location.pathname.replace(new RegExp(`^/${lang}(?=/|$)`), `/${newLang}`);
    const suffix = `${location.search || ''}${location.hash || ''}`;
    navigate(`${newPath}${suffix}`);
  };

  const languageOptions = [
    { code: 'en', label: 'EN', ariaLabel: 'English' },
    { code: 'zh', label: '\u4e2d\u6587', ariaLabel: '\u4e2d\u6587' },
  ];

  return (
    <div
      role="group"
      aria-label="Language"
      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700/70 bg-white/80 dark:bg-slate-900/40 p-1 text-sm text-slate-600 dark:text-slate-400"
    >
      <Globe className="h-4 w-4" />
      {languageOptions.map((option) => {
        const isActive = lang === option.code;

        return (
          <button
            key={option.code}
            type="button"
            onClick={() => switchLang(option.code)}
            aria-label={option.ariaLabel}
            aria-pressed={isActive}
            className={`rounded-md px-2 py-0.5 transition-colors ${
              isActive
                ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-200 ring-1 ring-cyan-500/30 dark:ring-cyan-400/30'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
