import { useRef, useState, useCallback, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Download, X, Share2 } from 'lucide-react';
import { useUserStore } from '../store/useUserStore';
import { getTotalBadgeCount, resolveEarnedBadges } from '../features/badges';
import { SITE_DISPLAY_HOST, buildSiteUrl } from '../config/siteConfig';
import { getLocalizedUserTitle } from '../utils/mergeProgress';

const ShareCard = ({ onClose }) => {
  const { t, i18n } = useTranslation();
  const { lang: routeLang } = useParams();
  const lang =
    routeLang === 'zh' || routeLang === 'en'
      ? routeLang
      : i18n.language?.startsWith('zh')
        ? 'zh'
        : 'en';

  const cardRef = useRef(null);
  const [generating, setGenerating] = useState(false);
  const [downloadError, setDownloadError] = useState(null);
  const { earnedBadges, totalExperience, studyStreak } = useUserStore();

  const localizedUserTitle = getLocalizedUserTitle(totalExperience, lang);
  const earnedBadgeList = resolveEarnedBadges(earnedBadges, lang);
  const totalBadges = getTotalBadgeCount();
  const earnedCount = Object.keys(earnedBadges).length;
  const progressPercent = totalBadges > 0 ? (earnedCount / totalBadges) * 100 : 0;

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose?.();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const handleDownload = useCallback(async () => {
    if (!cardRef.current) return;
    setGenerating(true);
    setDownloadError(null);
    try {
      const { default: html2canvas } = await import('html2canvas');
      const canvas = await html2canvas(cardRef.current, {
        backgroundColor: '#0f172a',
        scale: 2,
        useCORS: true,
        logging: false,
      });
      const link = document.createElement('a');
      link.download = 'web3-achievement.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (err) {
      console.error('Failed to generate image:', err);
      setDownloadError(t('share.downloadError'));
    } finally {
      setGenerating(false);
    }
  }, [t]);

  const handleShareTwitter = useCallback(() => {
    const text = t('share.twitterText', {
      count: earnedCount,
      plural: earnedCount > 1 ? 's' : '',
      xp: totalExperience,
    });
    const url = buildSiteUrl('/');
    window.open(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
      '_blank'
    );
  }, [earnedCount, totalExperience, t]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('share.achievementCard')}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
    >
      <div className="relative w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute -top-3 -right-3 z-10 w-8 h-8 flex items-center justify-center bg-slate-700 hover:bg-slate-600 rounded-full text-slate-300 transition-colors"
          aria-label={t('share.closeLabel')}
        >
          <X className="w-4 h-4" />
        </button>

        {/* The card to capture */}
        <div
          ref={cardRef}
          className="bg-slate-950 rounded-2xl overflow-hidden border border-slate-700"
        >
          {/* Header gradient */}
          <div className="bg-gradient-to-r from-cyan-600 via-blue-600 to-purple-600 px-6 py-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-white text-xl font-bold">Get Started with Web3</h2>
                <p className="text-blue-100 text-sm mt-1">{t('share.achievementCard')}</p>
              </div>
              <div className="text-right">
                <div className="text-3xl font-bold text-white">{totalExperience}</div>
                <div className="text-blue-100 text-xs">XP</div>
              </div>
            </div>
          </div>

          {/* User info */}
          <div className="px-6 py-5">
            <div className="flex items-center justify-between mb-5">
              <div>
                <div className="text-lg font-bold text-white">{localizedUserTitle}</div>
                <div className="text-sm text-slate-400">
                  {studyStreak > 0
                    ? t('share.studyStreak', { count: studyStreak })
                    : t('share.startJourney')}
                </div>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-cyan-400">
                  {earnedCount}/{totalBadges}
                </div>
                <div className="text-xs text-slate-400">{t('share.badgeCollection')}</div>
              </div>
            </div>

            {/* Badges earned */}
            {earnedBadgeList.length > 0 && (
              <div className="flex flex-wrap gap-3 mb-5">
                {earnedBadgeList.map((badge) => {
                  const Icon = badge.icon;
                  return (
                    <div
                      key={badge.id}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg bg-gradient-to-r ${badge.color} bg-opacity-20`}
                      style={{
                        background: `linear-gradient(135deg, rgba(6,182,212,0.15), rgba(139,92,246,0.15))`,
                      }}
                    >
                      <Icon className="w-4 h-4 text-white" />
                      <span className="text-sm text-white font-medium">{badge.title}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Progress bar */}
            <div className="mb-4">
              <div className="flex justify-between text-xs text-slate-400 mb-1">
                <span>{t('share.learningProgress')}</span>
                <span>{progressPercent.toFixed(0)}%</span>
              </div>
              <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-500 to-purple-500 rounded-full"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-800">
              <span className="text-xs text-slate-500">{SITE_DISPLAY_HOST}</span>
              <span className="text-xs text-slate-500">
                {new Date().toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US')}
              </span>
            </div>
          </div>
        </div>

        {/* Inline download error */}
        {downloadError && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-red-500/30 bg-red-950/90 px-4 py-2.5 text-sm text-red-200"
          >
            {downloadError}
          </div>
        )}

        {/* Action buttons (outside card capture area) */}
        <div className="flex gap-3 mt-4">
          <button
            type="button"
            onClick={handleDownload}
            disabled={generating}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-cyan-600 hover:bg-cyan-700 disabled:bg-cyan-800 text-white rounded-lg transition-colors font-medium"
          >
            <Download className="w-4 h-4" />
            {generating ? t('share.generating') : t('share.download')}
          </button>
          <button
            type="button"
            onClick={handleShareTwitter}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors font-medium"
          >
            <Share2 className="w-4 h-4" />
            {t('share.shareTwitter')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ShareCard;
