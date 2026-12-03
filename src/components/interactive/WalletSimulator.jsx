import React, { useEffect, useRef, useState } from 'react';
import { Wallet, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const GLASS_CARD_CLASS =
  'bg-white/70 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/50 shadow-xl transition-all duration-500 hover:scale-[1.02] hover:border-cyan-500/40';

const WalletSimulatorInner = () => {
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleConnect = () => {
    setStep(1);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      setStep(2);
      timerRef.current = null;
    }, 1500);
  };

  const handleDisconnect = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setStep(0);
  };

  return (
    <div className={`${GLASS_CARD_CLASS} p-6 rounded-2xl relative overflow-hidden group`}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Wallet className="w-4 h-4 text-cyan-500 dark:text-cyan-400" />
          {t('landing.walletSimulatorTitle')}
        </h3>
        <span className="text-xs font-mono text-slate-500 border border-slate-300 dark:border-slate-700 px-2 rounded">
          {t('landing.walletSimulatorBadge')}
        </span>
      </div>
      <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 h-32 flex flex-col justify-center items-center relative">
        {step === 0 && (
          <button
            type="button"
            onClick={handleConnect}
            className="bg-orange-600 hover:bg-orange-500 text-white px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 transition-all hover:scale-105 hover:shadow-lg shadow-orange-500/20"
          >
            <img
              src="https://upload.wikimedia.org/wikipedia/commons/3/36/MetaMask_Fox.svg"
              className="w-5 h-5"
              alt="MetaMask"
            />
            {t('landing.walletSimulatorConnect')}
          </button>
        )}
        {step === 1 && (
          <div className="flex flex-col items-center gap-2">
            <Loader2 className="w-6 h-6 text-orange-500 animate-spin" />
            <span className="text-xs text-slate-400">{t('landing.walletSimulatorRequesting')}</span>
          </div>
        )}
        {step === 2 && (
          <div className="w-full animate-in fade-in slide-in-from-bottom-2">
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs text-green-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
                {t('landing.walletSimulatorConnected')}
              </span>
              <span className="text-xs text-slate-500">{t('landing.walletSimulatorNetwork')}</span>
            </div>
            <div className="bg-slate-900 rounded p-2 mb-2">
              <div className="text-[10px] text-slate-500 uppercase">
                {t('landing.walletSimulatorAddressLabel')}
              </div>
              <div className="text-xs text-cyan-300 font-mono truncate">0x71C...9A23</div>
            </div>
            <button
              type="button"
              onClick={handleDisconnect}
              className="text-[10px] text-slate-400 hover:text-white underline w-full text-center"
            >
              {t('landing.walletSimulatorDisconnect')}
            </button>
          </div>
        )}
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400 mt-4">
        {t('landing.walletSimulatorDesc')}
      </p>
    </div>
  );
};

export const WalletSimulator = React.memo(WalletSimulatorInner);
