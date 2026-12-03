import { CheckCircle2, Wallet } from 'lucide-react';

const ACCENT_STYLES = {
  cyan: {
    selectedCard: 'border-cyan-500 bg-cyan-50 dark:bg-cyan-950/30',
    hoverCard: 'border-slate-200 dark:border-slate-700 hover:border-cyan-400',
    checkIcon: 'text-cyan-500',
  },
  emerald: {
    selectedCard: 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30',
    hoverCard: 'border-slate-200 dark:border-slate-700 hover:border-emerald-400',
    checkIcon: 'text-emerald-500',
  },
};

export function WalletProviderList({
  providers,
  selectedProviderId,
  onSelectProvider,
  title,
  countLabel,
  emptyTitle,
  emptyBody,
  accent = 'cyan',
}) {
  const palette = ACCENT_STYLES[accent] || ACCENT_STYLES.cyan;

  return (
    <div className="border-t border-slate-200 dark:border-slate-800 pt-5">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h3 className="text-lg font-bold text-slate-950 dark:text-white">{title}</h3>
        <span className="text-sm text-slate-500 dark:text-slate-400">{countLabel}</span>
      </div>

      {providers.length === 0 ? (
        <div className="py-8 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg">
          <Wallet className="w-10 h-10 mx-auto mb-3 text-slate-400" />
          <p className="font-semibold text-slate-800 dark:text-slate-100">{emptyTitle}</p>
          <p className="mt-2 px-4 text-sm leading-6 text-slate-500 dark:text-slate-400">
            {emptyBody}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {providers.map((provider) => {
            const isSelected = provider.id === selectedProviderId;
            return (
              <button
                type="button"
                key={provider.id}
                onClick={() => onSelectProvider(provider.id)}
                aria-pressed={isSelected}
                className={`w-full flex items-center justify-between gap-4 rounded-md border px-4 py-3 text-left transition-colors ${
                  isSelected ? palette.selectedCard : palette.hoverCard
                }`}
              >
                <span className="min-w-0">
                  <span className="block font-semibold text-slate-900 dark:text-white">
                    {provider.info.name}
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
                    {provider.info.rdns}
                  </span>
                </span>
                {isSelected && <CheckCircle2 className={`w-5 h-5 ${palette.checkIcon} shrink-0`} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ConnectedWalletSummary({
  walletLabel,
  accountLabel,
  networkLabel,
  activeProviderName,
  accountPreview,
  activeChainLabel,
}) {
  return (
    <div className="grid md:grid-cols-3 gap-4 text-sm">
      <div>
        <p className="font-semibold text-slate-500 dark:text-slate-400">{walletLabel}</p>
        <p className="mt-1 text-slate-950 dark:text-white">{activeProviderName}</p>
      </div>
      <div>
        <p className="font-semibold text-slate-500 dark:text-slate-400">{accountLabel}</p>
        <p className="mt-1 font-mono text-slate-950 dark:text-white">{accountPreview}</p>
      </div>
      <div>
        <p className="font-semibold text-slate-500 dark:text-slate-400">{networkLabel}</p>
        <p className="mt-1 text-slate-950 dark:text-white">{activeChainLabel}</p>
      </div>
    </div>
  );
}
