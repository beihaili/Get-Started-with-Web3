import { describe, expect, it } from 'vitest';
import {
  DYNAMIC_ROUTES,
  LEGACY_REDIRECT_ROUTES,
  STATIC_ROUTES,
  resolveRouteI18nSections,
} from '../routeManifest';
import { I18N_SECTIONS } from '../../i18n/namespaceLoaders';

describe('routeManifest', () => {
  it('declares valid i18n sections for every static and dynamic route', () => {
    for (const route of [...STATIC_ROUTES, ...DYNAMIC_ROUTES]) {
      expect(route.i18nSections.length).toBeGreaterThan(0);
      for (const section of route.i18nSections) {
        expect(I18N_SECTIONS).toContain(section);
      }
    }
  });

  it('provides legacy non-prefixed redirects for all non-root routes including articles and glossary', () => {
    const redirectSources = LEGACY_REDIRECT_ROUTES.map((item) => item.from);
    expect(redirectSources).toEqual(
      expect.arrayContaining([
        '/dashboard',
        '/badges',
        '/articles',
        '/support',
        '/contributors',
        '/glossary',
        '/labs/wallet',
        '/labs/siwe',
        '/labs/account-abstraction',
        '/labs/l2-risk',
        '/labs/protocol-decoder',
        '/labs/bitcoin-script',
        '/labs/eip712-calldata',
        '/learn/:moduleId/:lessonId',
      ])
    );
  });

  it('resolves route i18n sections accurately without fragile lab fallbacks', () => {
    expect(resolveRouteI18nSections('/Get-Started-with-Web3/zh/labs/l2-risk')).toEqual([
      'l2RiskLab',
    ]);
    expect(resolveRouteI18nSections('/en/labs/unknown-lab')).toEqual([]);
    expect(resolveRouteI18nSections('/zh/contributors')).toEqual(['contributors', 'support']);
  });
});
