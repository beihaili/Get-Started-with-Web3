import { useCallback, useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ExternalLink, GitPullRequest, RefreshCw, Share2, Users } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import SeoHead from '../components/SeoHead';
import { GITHUB_API_REPO_URL, GITHUB_REPO_URL, buildGithubBlobUrl } from '../config/siteConfig';

const CACHE_KEY = 'gh_contributors_cache';
const API_URL = `${GITHUB_API_REPO_URL}/contributors`;
const GOOD_FIRST_ISSUES_URL = `${GITHUB_REPO_URL}/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22good%20first%20issue%22`;
const CONTRIBUTOR_LADDER_URL = buildGithubBlobUrl('docs/community/contributor-ladder.md');

/**
 * Fetches contributors from GitHub API with sessionStorage caching
 * to avoid hitting rate limits on page re-visits.
 */
async function fetchContributors({ forceRefresh = false } = {}) {
  if (!forceRefresh) {
    try {
      const cached = sessionStorage.getItem(CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          return parsed;
        }
        sessionStorage.removeItem(CACHE_KEY);
      }
    } catch {
      try {
        sessionStorage.removeItem(CACHE_KEY);
      } catch {
        // Ignore storage cleanup errors
      }
    }
  }

  const res = await fetch(`${API_URL}?per_page=100`);
  if (!res.ok) {
    throw new Error(`GitHub API error: ${res.status}`);
  }
  const data = await res.json();
  if (!Array.isArray(data)) {
    throw new Error('Unexpected GitHub API response format');
  }
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private-mode errors
  }
  return data;
}

/**
 * ContributorsPage — displays all GitHub contributors with avatar,
 * username, and contribution count in a responsive grid.
 */
const ContributorsPage = () => {
  const { lang } = useParams();
  const { t } = useTranslation();

  const [contributors, setContributors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadCount, setReloadCount] = useState(0);

  const handleRetry = useCallback(() => {
    setError(null);
    setLoading(true);
    setReloadCount((count) => count + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    fetchContributors({ forceRefresh: reloadCount > 0 })
      .then((data) => {
        if (!cancelled) {
          setContributors(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [reloadCount]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      <SeoHead
        title={t('contributors.pageTitle')}
        description={t('contributors.pageDesc')}
        routePath="/contributors"
        type="webpage"
        lang={lang}
      />

      <PageHeader backTo={`/${lang}`} backLabel={t('nav.backToHome')} />

      <main className="container mx-auto px-4 py-12 max-w-4xl">
        {/* Page heading */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-gradient-to-br from-cyan-500 to-purple-500 mb-6 shadow-lg shadow-cyan-500/20">
            <Users className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white mb-3">
            {t('contributors.heading')}
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-lg max-w-xl mx-auto">
            {t('contributors.pageDesc')}
          </p>
        </div>

        <section className="mb-12 rounded-lg border border-cyan-200/70 bg-cyan-50/70 p-6 dark:border-cyan-500/20 dark:bg-cyan-950/30">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl">
              <div className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-cyan-700 dark:text-cyan-300">
                <Share2 className="h-4 w-4" />
                {t('contributors.spotlightEyebrow')}
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                {t('contributors.spotlightHeading')}
              </h2>
              <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
                {t('contributors.spotlightDesc')}
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-3 sm:flex-row md:flex-col">
              <a
                href={GOOD_FIRST_ISSUES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-700 dark:bg-white dark:text-slate-950 dark:hover:bg-cyan-100"
              >
                <GitPullRequest className="h-4 w-4" />
                {t('contributors.spotlightPrimaryCta')}
              </a>
              <a
                href={CONTRIBUTOR_LADDER_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-cyan-500 hover:text-cyan-700 dark:border-slate-700 dark:text-slate-200 dark:hover:border-cyan-400 dark:hover:text-cyan-300"
              >
                <ExternalLink className="h-4 w-4" />
                {t('contributors.spotlightSecondaryCta')}
              </a>
            </div>
          </div>
          <p className="mt-5 border-t border-cyan-200/70 pt-4 text-xs leading-5 text-slate-500 dark:border-cyan-500/20 dark:text-slate-400">
            {t('contributors.spotlightShareNote')}
          </p>
        </section>

        {/* Loading state */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <div className="inline-block animate-spin rounded-full h-10 w-10 border-b-2 border-cyan-500" />
            <p className="text-slate-500 dark:text-slate-400">{t('contributors.loading')}</p>
          </div>
        )}

        {/* Error state */}
        {error && !loading && (
          <div className="text-center py-16 px-4 text-red-500 dark:text-red-400 bg-white/40 dark:bg-slate-900/40 border border-dashed border-red-300 dark:border-red-700/50 rounded-xl">
            <p className="mb-4">{t('contributors.error')}</p>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:border-cyan-500 hover:text-cyan-600 dark:hover:text-cyan-300 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              {t('contributors.retry')}
            </button>
          </div>
        )}

        {/* Contributors grid */}
        {!loading && !error && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
            {contributors.map((contributor) => (
              <a
                key={contributor.id}
                href={contributor.html_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center gap-3 p-5 bg-white/60 dark:bg-slate-900/60 border border-slate-200/50 dark:border-slate-700/50
                  hover:border-cyan-500/40 rounded-xl transition-all hover:scale-[1.03] group"
              >
                {/* Avatar */}
                <img
                  src={contributor.avatar_url}
                  alt={contributor.login}
                  className="w-16 h-16 rounded-full border-2 border-slate-200 dark:border-slate-700 group-hover:border-cyan-500/60 transition-colors"
                  loading="lazy"
                />
                {/* Username */}
                <span className="text-slate-900 dark:text-white font-semibold text-sm text-center truncate w-full group-hover:text-cyan-400 transition-colors">
                  {contributor.login}
                </span>
                {/* Contribution count */}
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {contributor.contributions} {t('contributors.contributions')}
                </span>
              </a>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default ContributorsPage;
