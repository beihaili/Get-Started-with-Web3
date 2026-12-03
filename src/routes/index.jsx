import { createBrowserRouter, Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import ErrorBoundary from '../components/ErrorBoundary';
import SearchDialog from '../components/SearchDialog';
import { useSearchStore } from '../store/useSearchStore';
import { useThemeStore } from '../store/useThemeStore';
import LanguageProvider from '../i18n/LanguageProvider';
import { getRouteI18nSections } from '../i18n/namespaceLoaders';
import { useI18nSections } from '../i18n/useI18nSections';
import RouteAnalytics from '../components/RouteAnalytics';
import {
  APP_BASE_PATH,
  detectBrowserLanguage,
  isSupportedLanguage,
} from '../config/siteConfig';
import {
  DYNAMIC_ROUTES,
  LEGACY_REDIRECT_ROUTES,
  STATIC_ROUTES,
} from '../config/routeManifest';

// Lazy load pages for code splitting
const PAGE_COMPONENTS = {
  landing: lazy(() => import('../pages/LandingPage')),
  dashboard: lazy(() => import('../pages/DashboardPage')),
  reader: lazy(() => import('../pages/ReaderPage')),
  badges: lazy(() => import('../pages/BadgeCollectionPage')),
  articles: lazy(() => import('../pages/ArticlesPage')),
  support: lazy(() => import('../pages/SupportPage')),
  contributors: lazy(() => import('../pages/ContributorsPage')),
  glossary: lazy(() => import('../pages/GlossaryPage')),
  walletLab: lazy(() => import('../pages/WalletLabPage')),
  siweLab: lazy(() => import('../pages/SiweLabPage')),
  accountAbstractionLab: lazy(() => import('../pages/AccountAbstractionLabPage')),
  l2RiskLab: lazy(() => import('../pages/L2RiskLabPage')),
};

const PageLoader = () => {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
      <div className="text-center">
        <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-500"></div>
        <p className="mt-4 text-slate-500 dark:text-slate-400">{t('common.loading')}</p>
      </div>
    </div>
  );
};

const SuspenseWrapper = ({ children }) => (
  <Suspense fallback={<PageLoader />}>
    <ErrorBoundary>{children}</ErrorBoundary>
  </Suspense>
);

const RouteNamespaceLoader = ({ children }) => {
  const { lang } = useParams();
  const location = useLocation();
  const sections = useMemo(() => getRouteI18nSections(location.pathname), [location.pathname]);
  const sectionsReady = useI18nSections(sections, lang);

  return sectionsReady ? children : <PageLoader />;
};

/** Syncs theme store to the <html> element's class list */
const ThemeApplier = ({ children }) => {
  const theme = useThemeStore((s) => s.theme);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);
  return children;
};

/** Guards /:lang so unknown language prefixes redirect cleanly instead of rendering LandingPage */
const ValidLanguageGate = ({ children }) => {
  const { lang } = useParams();
  if (!isSupportedLanguage(lang)) {
    return <Navigate to={`/${detectBrowserLanguage()}`} replace />;
  }
  return children;
};

const RootLayout = () => {
  const openSearch = useSearchStore((s) => s.openSearch);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        openSearch();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [openSearch]);

  return (
    <>
      <RouteAnalytics />
      <Outlet />
      <SearchDialog />
    </>
  );
};

const RootRedirect = () => <Navigate to={`/${detectBrowserLanguage()}`} replace />;

const LegacyRedirect = ({ to }) => {
  const params = useParams();
  const resolvedPath = Object.entries(params).reduce(
    (acc, [key, value]) => (value ? acc.replace(`:${key}`, value) : acc),
    to
  );
  return <Navigate to={resolvedPath} replace />;
};

const ROUTER_BASENAME = APP_BASE_PATH === '/' ? '/' : APP_BASE_PATH.replace(/\/$/, '');

const localizedChildRoutes = [...STATIC_ROUTES, ...DYNAMIC_ROUTES].map((route) => {
  const PageComponent = PAGE_COMPONENTS[route.id];
  const element = (
    <SuspenseWrapper>
      <PageComponent />
    </SuspenseWrapper>
  );

  return route.path === '' ? { index: true, element } : { path: route.path, element };
});

export const router = createBrowserRouter(
  [
    {
      path: '/',
      element: <RootRedirect />,
    },
    ...LEGACY_REDIRECT_ROUTES.map((redirect) => ({
      path: redirect.from,
      element: <LegacyRedirect to={redirect.to} />,
    })),
    {
      path: '/:lang',
      element: (
        <ValidLanguageGate>
          <ThemeApplier>
            <LanguageProvider>
              <RouteNamespaceLoader>
                <RootLayout />
              </RouteNamespaceLoader>
            </LanguageProvider>
          </ThemeApplier>
        </ValidLanguageGate>
      ),
      children: [
        ...localizedChildRoutes,
        {
          path: '*',
          element: <Navigate to="/" replace />,
        },
      ],
    },
  ],
  {
    basename: ROUTER_BASENAME,
  }
);

export default router;
