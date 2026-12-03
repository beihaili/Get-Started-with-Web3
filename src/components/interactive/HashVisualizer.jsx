import React, { useMemo, useState } from 'react';
import { Hash } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const GLASS_CARD_CLASS =
  'bg-white/70 dark:bg-slate-900/60 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/50 shadow-xl transition-all duration-500 hover:scale-[1.02] hover:border-cyan-500/40';

const HashVisualizerInner = () => {
  const { t } = useTranslation();
  const [input, setInput] = useState('Web3');

  const hash = useMemo(() => {
    let h = 0xdeadbeef;
    for (let i = 0; i < input.length; i++) h = Math.imul(h ^ input.charCodeAt(i), 2654435761);
    const fake =
      ((h ^ (h >>> 16)) >>> 0).toString(16).padStart(8, '0') + input.length.toString(16) + 'f2a9';
    return '0x' + fake.repeat(4).substring(0, 32) + '...';
  }, [input]);

  return (
    <div className={`${GLASS_CARD_CLASS} p-6 rounded-2xl`}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Hash className="w-4 h-4 text-purple-500 dark:text-purple-400" />
          {t('landing.hashVisualizerTitle')}
        </h3>
        <span className="text-xs font-mono text-slate-500 border border-slate-300 dark:border-slate-700 px-2 rounded">
          {t('landing.hashVisualizerBadge')}
        </span>
      </div>
      <div className="space-y-3">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-300 text-sm rounded px-3 py-2 focus:outline-none focus:border-purple-500 transition-colors"
          placeholder={t('landing.hashVisualizerPlaceholder')}
        />
        <div className="w-full bg-slate-950 border border-slate-800 text-green-400 font-mono text-xs p-3 rounded break-all shadow-inner h-12 flex items-center transition-all duration-300 hover:border-green-500/50">
          {hash}
        </div>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400 mt-4">
        {t('landing.hashVisualizerDesc')}
      </p>
    </div>
  );
};

export const HashVisualizer = React.memo(HashVisualizerInner);
