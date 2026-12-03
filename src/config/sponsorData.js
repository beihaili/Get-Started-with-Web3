/**
 * 赞助和捐赠相关配置
 * 包含捐赠链接、加密货币钱包地址、赞助商信息
 */

import { GITHUB_SPONSORS_URL } from './siteConfig.js';

/** 法币/平台捐赠渠道 */
export const DONATION_LINKS = [
  {
    name: 'Buy Me a Coffee',
    url: 'https://buymeacoffee.com/beihai',
    icon: 'Coffee',
  },
  {
    name: 'GitHub Sponsors',
    url: GITHUB_SPONSORS_URL,
    icon: 'Heart',
  },
];

/** 加密货币钱包地址 */
export const CRYPTO_WALLETS = [
  {
    chain: 'ETH',
    address: '0xb7Cd29C78B97cdf0A6e6FFC9268d43eDc3eCa649',
    network: 'Ethereum / Base / Polygon',
  },
  {
    chain: 'BTC',
    address: '1GihPqLkjJNK2fzCMSicc9mLapKeGy3Vv1',
    network: 'Bitcoin',
  },
];

/** 赞助商（按等级分类，留空供未来使用） */
export const SPONSORS = { gold: [], silver: [], bronze: [] };

/** 联盟推广链接 */
export const AFFILIATE_LINKS = [
  {
    name: 'Binance',
    nameZh: '币安',
    url: 'https://www.bsmkweb.cc/register?ref=39797374',
    description: '20% fee rebate',
    descriptionZh: '注册返佣 20%',
    icon: 'ArrowUpRight',
  },
];
