import { CheckCircle, ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import BadgeFloatingAnimation from './BadgeFloatingAnimation';
import { getLocalizedBadge } from '../badgeData';

const stableDelay = (value) => {
  const input = String(value || 'badge');
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) % 1000;
  }
  return hash;
};

/**
 * 单个徽章卡片组件
 */
const BadgeCard = ({
  badge,
  earned = false,
  earnedData,
  onClick,
  progress = 0,
  lang,
  actionHint,
}) => {
  const { t, i18n } = useTranslation();
  const effectiveLang = lang || i18n?.language || 'zh';
  const isEn = String(effectiveLang).toLowerCase().startsWith('en');
  const localizedBadge = getLocalizedBadge(badge, effectiveLang) || badge;

  const Icon = localizedBadge.icon;
  const animationDelay = stableDelay(
    localizedBadge.id || localizedBadge.name || localizedBadge.title
  );
  const isInteractive = typeof onClick === 'function';
  const showEnglishSubName = localizedBadge.name && localizedBadge.title !== localizedBadge.name;

  const cardContent = (
    <>
      {/* 背景光效 */}
      <div
        className={`
        absolute -inset-2 rounded-3xl transition-opacity duration-300 blur-xl pointer-events-none
        ${earned ? `bg-gradient-to-r ${localizedBadge.color} opacity-25` : 'opacity-0'}
        ${isInteractive ? 'group-hover:opacity-45' : ''}
      `}
      />

      {/* 主卡片 */}
      <div
        className={`
        relative bg-slate-900/85 backdrop-blur-md rounded-2xl px-6 pb-6 pt-9 h-full flex flex-col
        border-2 transition-all duration-300
        ${earned ? `${localizedBadge.borderColor} ${localizedBadge.glowColor}` : 'border-slate-700'}
        ${isInteractive ? 'hover:border-opacity-100 hover:shadow-2xl' : ''}
      `}
      >
        {/* 稀有度标签 */}
        <div
          className={`
          absolute -top-3 left-1/2 z-10 transform -translate-x-1/2
          px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase whitespace-nowrap
          ${earned ? `${localizedBadge.bgColor} text-white` : 'bg-slate-700 text-slate-300'}
          border ${earned ? localizedBadge.borderColor : 'border-slate-600'}
        `}
        >
          {localizedBadge.rarity}
        </div>

        {/* 进度条 (未获得的徽章) */}
        {!earned && progress > 0 && (
          <div className="absolute top-4 right-4" aria-label={`${Math.round(progress)}%`}>
            <div className="w-12 h-12 relative">
              <svg className="w-12 h-12 transform -rotate-90" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="10" stroke="#334155" strokeWidth="2" fill="none" />
                <circle
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="#06b6d4"
                  strokeWidth="2"
                  fill="none"
                  strokeDasharray={2 * Math.PI * 10}
                  strokeDashoffset={2 * Math.PI * 10 * (1 - Math.min(100, progress) / 100)}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center text-xs font-mono text-cyan-400">
                {Math.round(progress)}%
              </div>
            </div>
          </div>
        )}

        {/* 徽章图标 */}
        <div className="flex flex-col items-center text-center mb-4">
          <BadgeFloatingAnimation delay={animationDelay}>
            <div
              className={`
              w-20 h-20 rounded-full flex items-center justify-center mb-4
              ${earned ? `bg-gradient-to-r ${localizedBadge.color} shadow-2xl ${localizedBadge.glowColor}` : 'bg-slate-800'}
              transition-all duration-500
            `}
            >
              <Icon className={`w-10 h-10 ${earned ? 'text-white' : 'text-slate-400'}`} />
            </div>
          </BadgeFloatingAnimation>

          <h3 className={`text-lg font-bold ${earned ? 'text-white' : 'text-slate-200'}`}>
            {localizedBadge.title}
          </h3>
          {showEnglishSubName && (
            <p className={`text-sm ${earned ? 'text-slate-300' : 'text-slate-400'}`}>
              {localizedBadge.name}
            </p>
          )}
        </div>

        {/* 描述 */}
        <p
          className={`text-sm leading-relaxed flex-1 ${earned ? 'text-slate-300' : 'text-slate-400'}`}
        >
          {localizedBadge.description}
        </p>

        {/* 解锁条件 */}
        {localizedBadge.requirement && (
          <div className="mt-4 pt-4 border-t border-slate-700/80">
            <p className="text-xs text-slate-400">📋 {localizedBadge.requirement}</p>
          </div>
        )}

        {/* 获得时间 (仅已获得的徽章) */}
        {earned && (
          <div className="mt-2">
            <p className="text-xs text-green-400 flex items-center gap-1">
              <CheckCircle className="w-3 h-3 shrink-0" />
              <span>
                {t('badges.earnedStatus')}
                {earnedData?.timestamp
                  ? ` • ${new Date(earnedData.timestamp).toLocaleDateString(isEn ? 'en-US' : 'zh-CN')}`
                  : ''}
              </span>
            </p>
          </div>
        )}

        {/* 可点击操作提示 */}
        {isInteractive && actionHint && (
          <div className="mt-3 pt-2 border-t border-slate-800 flex items-center justify-between text-xs font-medium text-cyan-400 group-hover:text-cyan-300 transition-colors">
            <span>{actionHint}</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
          </div>
        )}
      </div>
    </>
  );

  const wrapperClass = `
    relative group transform transition-all duration-300
    ${isInteractive ? 'cursor-pointer hover:scale-[1.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-2xl' : ''}
    ${earned ? '' : isInteractive ? 'opacity-80 grayscale hover:grayscale-0 hover:opacity-100' : 'opacity-75 grayscale'}
  `;

  if (isInteractive) {
    return (
      <button type="button" onClick={onClick} className={`${wrapperClass} w-full text-left block`}>
        {cardContent}
      </button>
    );
  }

  return <div className={wrapperClass}>{cardContent}</div>;
};

export default BadgeCard;
