import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Heart } from 'lucide-react';
import { SPONSORS } from '../config/sponsorData';

/**
 * 赞助商展示区块（首页）
 * 按等级（金/银/铜）分层显示赞助商 Logo；
 * 若暂无赞助商则渲染低干扰的单行赞助引导链接，避免与捐赠区形成重复大卡片。
 */
const SponsorSection = () => {
  const { lang: routeLang } = useParams();
  const { t, i18n } = useTranslation();
  const lang = routeLang || (i18n?.language?.startsWith('en') ? 'en' : 'zh');

  const hasAny =
    SPONSORS.gold.length > 0 || SPONSORS.silver.length > 0 || SPONSORS.bronze.length > 0;

  if (!hasAny) {
    return (
      <div className="max-w-3xl mx-auto mb-12 text-center">
        <Link
          to={`/${lang}/support`}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm text-slate-600 dark:text-slate-400 hover:text-pink-500 dark:hover:text-pink-400 bg-white/60 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 hover:border-pink-500/40 rounded-full transition-colors"
        >
          <Heart className="w-3.5 h-3.5 text-pink-500 dark:text-pink-400 shrink-0" />
          <span>{t('sponsor.emptyInlineCta')}</span>
          <span aria-hidden="true">→</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto mb-16">
      <h2 className="text-2xl font-bold text-slate-900 dark:text-white text-center mb-2">
        {t('sponsor.title')}
      </h2>

      <div className="space-y-8 mt-8">
        {/* Gold tier */}
        {SPONSORS.gold.length > 0 && (
          <TierRow sponsors={SPONSORS.gold} size="large" ring="ring-yellow-400/40" label="Gold" />
        )}

        {/* Silver tier */}
        {SPONSORS.silver.length > 0 && (
          <TierRow
            sponsors={SPONSORS.silver}
            size="medium"
            ring="ring-slate-400/40"
            label="Silver"
          />
        )}

        {/* Bronze tier */}
        {SPONSORS.bronze.length > 0 && (
          <TierRow
            sponsors={SPONSORS.bronze}
            size="small"
            ring="ring-orange-700/40"
            label="Bronze"
          />
        )}
      </div>
    </div>
  );
};

const TierRow = ({ sponsors, size, ring, label }) => {
  const sizeClasses = {
    large: 'h-14 px-6 text-base font-bold',
    medium: 'h-10 px-5 text-sm font-semibold',
    small: 'h-8 px-4 text-xs font-medium',
  };

  return (
    <div className="flex flex-wrap justify-center gap-4">
      {sponsors.map((sponsor) => (
        <a
          key={sponsor.name}
          href={sponsor.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${label} sponsor: ${sponsor.name}`}
          className={`flex items-center justify-center rounded-xl
            bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 ring-1 ${ring}
            hover:border-cyan-500/40 transition-all hover:scale-105
            ${sizeClasses[size]}`}
        >
          {sponsor.logo ? (
            <img
              src={sponsor.logo}
              alt={sponsor.name}
              className="h-full object-contain max-w-[160px]"
            />
          ) : (
            <span className="text-slate-800 dark:text-slate-200">{sponsor.name}</span>
          )}
        </a>
      ))}
    </div>
  );
};

export default SponsorSection;
