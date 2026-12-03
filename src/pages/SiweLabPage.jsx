import { useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileSignature,
  KeyRound,
  RefreshCcw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Wallet,
  XCircle,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import SeoHead from '../components/SeoHead';
import { useClipboard } from '../hooks/useClipboard';
import {
  ConnectedWalletSummary,
  WalletProviderList,
} from '../features/wallet-lab/WalletSessionPanel';
import { useSiweLab } from '../features/siwe-lab/useSiweLab';

const statusLabelKeys = {
  idle: 'statusIdle',
  discovering: 'statusDiscovering',
  connecting: 'statusConnecting',
  connected: 'statusConnected',
  signing: 'statusSigning',
  signed: 'statusSigned',
};

const checkLabelKeys = {
  domain: 'checkDomain',
  address: 'checkAddress',
  nonce: 'checkNonce',
  expiration: 'checkExpiration',
  signatureShape: 'checkSignatureShape',
};

function getStatusLabelKey(status) {
  return statusLabelKeys[status] || 'statusIdle';
}

export default function SiweLabPage() {
  const { lang } = useParams();
  const location = useLocation();
  const { t } = useTranslation();
  const siweLab = useSiweLab(lang);
  const { copied, copy } = useClipboard();
  const isBusy = ['discovering', 'connecting', 'signing'].includes(siweLab.status);
  const fromPath =
    typeof location.state?.from === 'string' && location.state.from.startsWith('/')
      ? location.state.from
      : null;

  const conceptItems = [
    { key: 'conceptNonce', icon: RefreshCcw },
    { key: 'conceptDomain', icon: ShieldCheck },
    { key: 'conceptExpiration', icon: Clock },
    { key: 'conceptSession', icon: ShieldAlert },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <SeoHead
        title={t('siweLab.pageTitle')}
        description={t('siweLab.pageDesc')}
        routePath="/labs/siwe"
        type="webpage"
        lang={lang}
      />

      <PageHeader
        backTo={fromPath || `/${lang}/dashboard`}
        backLabel={fromPath ? t('nav.backToLesson') : t('nav.backToDashboard')}
      />

      <main className="container mx-auto px-4 py-12 max-w-6xl">
        <section className="mb-10">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-sm font-semibold mb-6">
            <UserCheck className="w-4 h-4" />
            {t('siweLab.eyebrow')}
          </div>
          <h1 className="text-4xl md:text-5xl font-black text-slate-950 dark:text-white mb-4">
            {t('siweLab.heading')}
          </h1>
          <p className="text-lg leading-8 text-slate-600 dark:text-slate-300 max-w-3xl">
            {t('siweLab.subheading')}
          </p>
        </section>

        <section className="grid lg:grid-cols-[1.15fr_0.85fr] gap-6 mb-8">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 mb-6">
              <div>
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-amber-600 dark:text-amber-300 mb-3">
                  <ShieldAlert className="w-4 h-4" />
                  {t('siweLab.demoOnlyLabel')}
                </div>
                <h2 className="text-2xl font-bold text-slate-950 dark:text-white">
                  {t('siweLab.interactiveTitle')}
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {t(`siweLab.${getStatusLabelKey(siweLab.status)}`)}
                </span>
                <button
                  type="button"
                  onClick={siweLab.refreshProviders}
                  disabled={siweLab.status === 'discovering'}
                  className="inline-flex items-center gap-2 rounded-md border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-300 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                >
                  <RefreshCcw className="w-4 h-4" />
                  {t('siweLab.refreshWallets')}
                </button>
              </div>
            </div>

            {siweLab.errorKey && (
              <div className="mb-5 flex items-start gap-3 rounded-md border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-4 text-sm text-amber-800 dark:text-amber-200">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <p>{t(`siweLab.${siweLab.errorKey}`)}</p>
              </div>
            )}

            <WalletProviderList
              providers={siweLab.providers}
              selectedProviderId={siweLab.selectedProviderId}
              onSelectProvider={siweLab.selectProvider}
              title={t('siweLab.detectedWalletsTitle')}
              countLabel={t('siweLab.detectedWalletsCount', {
                count: siweLab.providers.length,
              })}
              emptyTitle={t('siweLab.noWalletTitle')}
              emptyBody={t('siweLab.noWalletBody')}
              accent="emerald"
            />

            <div className="border-t border-slate-200 dark:border-slate-800 mt-6 pt-6">
              {!siweLab.connected ? (
                <button
                  type="button"
                  onClick={siweLab.connect}
                  disabled={siweLab.providers.length === 0 || isBusy}
                  className="inline-flex w-full md:w-auto items-center justify-center gap-2 rounded-md bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                >
                  <Wallet className="w-4 h-4" />
                  {t('siweLab.connectWallet')}
                </button>
              ) : (
                <div className="space-y-6">
                  <ConnectedWalletSummary
                    walletLabel={t('siweLab.connectedWallet')}
                    accountLabel={t('siweLab.connectedAccount')}
                    networkLabel={t('siweLab.connectedNetwork')}
                    activeProviderName={siweLab.activeProviderName}
                    accountPreview={siweLab.accountPreview}
                    activeChainLabel={siweLab.activeChainLabel}
                  />

                  <div>
                    <label
                      htmlFor="siwe-statement"
                      className="block text-sm font-bold text-slate-950 dark:text-white mb-2"
                    >
                      {t('siweLab.statementLabel')}
                    </label>
                    <textarea
                      id="siwe-statement"
                      value={siweLab.statement}
                      onChange={(event) => siweLab.setStatement(event.target.value)}
                      rows={3}
                      className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div className="grid md:grid-cols-3 gap-4 text-sm">
                    <div>
                      <p className="font-semibold text-slate-500 dark:text-slate-400">
                        {t('siweLab.nonceLabel')}
                      </p>
                      <p className="mt-1 font-mono text-slate-950 dark:text-white">
                        {siweLab.nonce}
                      </p>
                    </div>
                    <div>
                      <p className="font-semibold text-slate-500 dark:text-slate-400">
                        {t('siweLab.issuedAtLabel')}
                      </p>
                      <p className="mt-1 font-mono text-slate-950 dark:text-white">
                        {siweLab.issuedAt}
                      </p>
                    </div>
                    <div>
                      <p className="font-semibold text-slate-500 dark:text-slate-400">
                        {t('siweLab.expirationLabel')}
                      </p>
                      <p className="mt-1 font-mono text-slate-950 dark:text-white">
                        {siweLab.expirationTime}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={siweLab.refreshNonce}
                      disabled={isBusy}
                      className="inline-flex items-center gap-2 rounded-md border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-300 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                    >
                      <RefreshCcw className="w-4 h-4" />
                      {t('siweLab.refreshNonce')}
                    </button>
                    <button
                      type="button"
                      onClick={siweLab.signSiweMessage}
                      disabled={isBusy}
                      className="inline-flex items-center gap-2 rounded-md bg-slate-950 dark:bg-white px-5 py-2 text-sm font-bold text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                    >
                      <KeyRound className="w-4 h-4" />
                      {t('siweLab.signMessage')}
                    </button>
                    <button
                      type="button"
                      onClick={siweLab.disconnect}
                      disabled={isBusy}
                      className="inline-flex items-center gap-2 rounded-md border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:border-rose-400 hover:text-rose-600 dark:hover:text-rose-300 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                    >
                      {t('siweLab.disconnectWallet')}
                    </button>
                  </div>

                  {siweLab.messagePreview && (
                    <div>
                      <div className="flex items-center justify-between gap-3 mb-3">
                        <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                          {t('siweLab.messagePreviewTitle')}
                        </h3>
                        <button
                          type="button"
                          onClick={() => copy(siweLab.messagePreview)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-300 transition-colors"
                        >
                          {copied === siweLab.messagePreview ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {copied === siweLab.messagePreview
                              ? t('common.copied')
                              : t('common.copy')}
                          </span>
                        </button>
                      </div>
                      <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-xs leading-5 text-slate-700 dark:text-slate-300">
                        {siweLab.messagePreview}
                      </pre>
                    </div>
                  )}

                  {siweLab.signature && siweLab.inspection && (
                    <div className="rounded-md border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                          {t('siweLab.signedResultTitle')}
                        </p>
                        <button
                          type="button"
                          onClick={() => copy(siweLab.signature)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 dark:border-emerald-800 bg-white/70 dark:bg-slate-900/60 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors"
                        >
                          {copied === siweLab.signature ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {copied === siweLab.signature ? t('common.copied') : t('common.copy')}
                          </span>
                        </button>
                      </div>
                      <p className="mt-2 font-mono text-sm text-emerald-900 dark:text-emerald-100 break-all">
                        {siweLab.signaturePreview}
                      </p>
                      <div className="mt-4 grid sm:grid-cols-2 gap-3">
                        {siweLab.inspection.checks.map((check) => (
                          <div
                            key={check.key}
                            className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200"
                          >
                            {check.ok ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
                            ) : (
                              <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-300" />
                            )}
                            {t(`siweLab.${checkLabelKeys[check.key]}`)}
                          </div>
                        ))}
                      </div>
                      <p className="mt-4 text-sm leading-6 text-emerald-900 dark:text-emerald-100">
                        {t('siweLab.localInspectionNote')}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h2 className="text-xl font-bold text-slate-950 dark:text-white mb-4">
                {t('siweLab.conceptsTitle')}
              </h2>
              <div className="space-y-4">
                {conceptItems.map(({ key, icon: Icon }) => (
                  <div key={key} className="flex gap-3">
                    <Icon className="w-5 h-5 text-emerald-500 dark:text-emerald-300 shrink-0 mt-0.5" />
                    <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
                      {t(`siweLab.${key}`)}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-6">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200 mb-3">
                <FileSignature className="w-5 h-5" />
                <h2 className="text-xl font-bold">{t('siweLab.authBoundaryTitle')}</h2>
              </div>
              <p className="text-sm leading-6 text-amber-900 dark:text-amber-100">
                {t('siweLab.authBoundaryBody')}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h2 className="text-xl font-bold text-slate-950 dark:text-white mb-3">
                {t('siweLab.learningIdentityTitle')}
              </h2>
              <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
                {t('siweLab.learningIdentityBody')}
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
