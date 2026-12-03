import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Loader2, ChevronLeft, Dna, Gem, ArrowRight } from 'lucide-react';
import { discoverWalletProviders } from '../../features/wallet-lab/walletProviders';

const GLASS_CARD_CLASS =
  'bg-white/70 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/50 shadow-xl transition-all duration-500 hover:border-cyan-500/40';

const FORTUNE_CONFIGS = [
  {
    rarityKey: 'dashboard.oracleRarityCommon',
    textKey: 'dashboard.oracleFortuneCommon',
    color: 'text-slate-600 dark:text-slate-300',
    border: 'border-slate-500',
    bg: 'bg-slate-500/20',
  },
  {
    rarityKey: 'dashboard.oracleRarityUncommon',
    textKey: 'dashboard.oracleFortuneUncommon',
    color: 'text-green-600 dark:text-green-400',
    border: 'border-green-500',
    bg: 'bg-green-500/20',
  },
  {
    rarityKey: 'dashboard.oracleRarityRare',
    textKey: 'dashboard.oracleFortuneRare',
    color: 'text-cyan-600 dark:text-cyan-400',
    border: 'border-cyan-500',
    bg: 'bg-cyan-500/20',
  },
  {
    rarityKey: 'dashboard.oracleRarityEpic',
    textKey: 'dashboard.oracleFortuneEpic',
    color: 'text-purple-600 dark:text-purple-400',
    border: 'border-purple-500',
    bg: 'bg-purple-500/20',
  },
  {
    rarityKey: 'dashboard.oracleRarityLegendary',
    textKey: 'dashboard.oracleFortuneLegendary',
    color: 'text-amber-600 dark:text-yellow-400',
    border: 'border-yellow-500',
    bg: 'bg-yellow-500/20',
  },
];

function isUserRejectionError(error) {
  return (
    error?.code === 4001 ||
    error?.code === 'ACTION_REJECTED' ||
    /reject|denied|cancel/i.test(String(error?.message || ''))
  );
}

const Web3OracleInner = () => {
  const { lang: routeLang } = useParams();
  const { t, i18n } = useTranslation();
  const lang = routeLang || (i18n?.language?.startsWith('en') ? 'en' : 'zh');

  const [status, setStatus] = useState('idle');
  const [fortuneIndex, setFortuneIndex] = useState(null);
  const [notice, setNotice] = useState(null);
  const revealTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (revealTimerRef.current) {
        clearTimeout(revealTimerRef.current);
      }
    };
  }, []);

  const handleConsult = async () => {
    setNotice(null);

    let provider = null;
    try {
      const providers = await discoverWalletProviders({ timeoutMs: 60 });
      provider =
        providers[0]?.provider ||
        (typeof window !== 'undefined' && window.ethereum?.request ? window.ethereum : null);
    } catch {
      provider = typeof window !== 'undefined' && window.ethereum?.request ? window.ethereum : null;
    }

    if (!provider) {
      setNotice({ type: 'no-wallet' });
      return;
    }

    setStatus('signing');
    try {
      const accounts = await provider.request({ method: 'eth_requestAccounts' });
      const account = accounts?.[0];
      if (!account) {
        setNotice({ type: 'rejected' });
        setStatus('idle');
        return;
      }

      const msg = `Asking the Web3 Oracle for guidance on ${new Date().toISOString().slice(0, 10)}`;
      const signature = await provider.request({
        method: 'personal_sign',
        params: [msg, account],
      });

      const lastChar = String(signature || '0').slice(-1);
      const index = lastChar.charCodeAt(0) % FORTUNE_CONFIGS.length;

      if (revealTimerRef.current) {
        clearTimeout(revealTimerRef.current);
      }
      revealTimerRef.current = setTimeout(() => {
        setFortuneIndex(index);
        setStatus('revealed');
        revealTimerRef.current = null;
      }, 600);
    } catch (err) {
      setStatus('idle');
      setNotice({ type: isUserRejectionError(err) ? 'rejected' : 'error' });
    }
  };

  const reset = () => {
    if (revealTimerRef.current) {
      clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    setStatus('idle');
    setFortuneIndex(null);
    setNotice(null);
  };

  const fortune = fortuneIndex !== null ? FORTUNE_CONFIGS[fortuneIndex] : null;

  return (
    <div
      className={`${GLASS_CARD_CLASS} p-8 rounded-2xl relative overflow-hidden flex flex-col items-center justify-center text-center min-h-[300px] group`}
    >
      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-purple-500 to-transparent opacity-50"></div>

      {status === 'idle' && (
        <div className="space-y-6 animate-in fade-in zoom-in duration-500 max-w-md w-full">
          <div className="relative flex justify-center">
            <div className="absolute -inset-4 bg-purple-500/20 blur-xl rounded-full animate-pulse"></div>
            <div className="w-20 h-20 bg-slate-900 border-2 border-purple-500/50 rounded-full flex items-center justify-center relative z-10 shadow-[0_0_15px_rgba(168,85,247,0.5)]">
              <Gem className="w-10 h-10 text-purple-400 animate-bounce-slow" />
            </div>
          </div>
          <div>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
              {t('dashboard.oracleTitle')}
            </h3>
            <p className="text-slate-500 dark:text-slate-400 text-sm max-w-sm mx-auto">
              {t('dashboard.oracleDesc')}
            </p>
          </div>
          <button
            type="button"
            onClick={handleConsult}
            className="px-8 py-3 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white font-bold rounded-full transition-all transform hover:scale-105 shadow-lg shadow-purple-500/20 flex items-center gap-2 mx-auto"
          >
            <Dna className="w-4 h-4" />
            {t('dashboard.oracleSignButton')}
          </button>

          {notice?.type === 'no-wallet' && (
            <div
              role="status"
              className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-left space-y-2"
            >
              <p className="text-xs sm:text-sm text-amber-800 dark:text-amber-200 leading-relaxed">
                {t('dashboard.oracleNoWallet')}
              </p>
              <Link
                to={`/${lang}/labs/wallet`}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-cyan-600 dark:text-cyan-400 hover:underline"
              >
                <span>{t('dashboard.oracleTryWalletLab')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}

          {notice?.type === 'rejected' && (
            <p
              role="status"
              className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-600 dark:text-slate-300"
            >
              {t('dashboard.oracleSignRejected')}
            </p>
          )}

          {notice?.type === 'error' && (
            <p
              role="alert"
              className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs sm:text-sm text-rose-600 dark:text-rose-300"
            >
              {t('dashboard.oracleError')}
            </p>
          )}

          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t('dashboard.oracleSafetyNote')}
          </p>
        </div>
      )}

      {status === 'signing' && (
        <div className="flex flex-col items-center gap-4 animate-in fade-in duration-300">
          <Loader2 className="w-12 h-12 text-purple-500 dark:text-purple-400 animate-spin" />
          <p className="text-purple-700 dark:text-purple-200 font-mono text-sm animate-pulse">
            {t('dashboard.oracleSigning')}
          </p>
        </div>
      )}

      {status === 'revealed' && fortune && (
        <div className="space-y-6 animate-in zoom-in-95 duration-500 w-full max-w-xl">
          <div
            className={`inline-block px-3 py-1 rounded-full border ${fortune.border} ${fortune.bg} ${fortune.color} text-xs font-bold tracking-widest uppercase mb-2`}
          >
            {t('dashboard.oracleDropBadge', { rarity: t(fortune.rarityKey) })}
          </div>
          <h3 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white leading-tight">
            {t(fortune.textKey)}
          </h3>
          <div className="pt-6 border-t border-slate-200 dark:border-slate-800/50 w-full">
            <button
              type="button"
              onClick={reset}
              className="text-slate-500 hover:text-slate-900 dark:hover:text-white text-sm flex items-center gap-2 mx-auto transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              {t('dashboard.oracleTryAgain')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const Web3Oracle = React.memo(Web3OracleInner);
