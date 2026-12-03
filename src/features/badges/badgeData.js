import {
  Rocket,
  Brain,
  Crown,
  Shield,
  Globe,
  Flame,
  Target,
  Calendar,
  Layers,
  Wrench,
  Landmark,
  Network,
  Vote,
  WalletCards,
} from 'lucide-react';

/**
 * 平台上线日期（用于 early-adopter 徽章判定）
 */
export const PLATFORM_LAUNCH_DATE = new Date('2025-06-01').getTime();

/**
 * EWP-721 (Education Web3 Protocol) - 学习徽章协议
 */
export const BADGE_PROTOCOL = {
  name: 'EWP-721',
  version: '1.0.0',
  description: 'Education Web3 Protocol for Learning Achievement Badges',
  standard: 'Non-Fungible Achievement Tokens',
};

/**
 * 成就徽章数据结构
 */
export const ACHIEVEMENT_BADGES = {
  'module-1': {
    id: 'web3-pioneer',
    name: 'Web3 Pioneer',
    title: '先锋开拓者',
    titleEn: 'Web3 Pioneer',
    description: '完成 Web3 快速入门模块，踏出去中心化世界的第一步',
    descriptionEn:
      'Complete the Web3 Quick Start module and take your first step into the decentralized world',
    icon: Rocket,
    rarity: 'Common',
    color: 'from-blue-500 to-cyan-500',
    glowColor: 'shadow-blue-500/50',
    borderColor: 'border-blue-500',
    bgColor: 'bg-blue-500/10',
    requirement: '完成 Web3 快速入门的所有 7 个课程',
    requirementEn: 'Complete all 7 lessons in Web3 Quick Start',
    rewards: {
      title: '🚀 Web3 探索者',
      experience: 100,
      unlockedFeatures: ['AI 助教高级模式', 'Web3 每日预言机'],
      nextBadgeHint: '继续学习比特币密码学与数据层知识',
    },
  },
  'module-2': {
    id: 'bitcoin-data-master',
    name: 'Bitcoin Data Master',
    title: '比特币数据层大师',
    titleEn: 'Bitcoin Data Master',
    description: '掌握密码学基础和比特币数据层核心概念',
    descriptionEn: 'Master cryptography fundamentals and core concepts of the Bitcoin data layer',
    icon: Shield,
    rarity: 'Rare',
    color: 'from-orange-500 to-yellow-500',
    glowColor: 'shadow-orange-500/50',
    borderColor: 'border-orange-500',
    bgColor: 'bg-orange-500/10',
    requirement: '完成比特币密码学与数据层的所有 8 个课程',
    requirementEn: 'Complete all 8 lessons in Bitcoin Cryptography & Data Layer',
    rewards: {
      title: '🛡️ 密码学探索者',
      experience: 200,
      unlockedFeatures: ['高级哈希可视化器'],
      nextBadgeHint: '继续学习网络与共识层知识',
    },
  },
  'module-3': {
    id: 'bitcoin-network-expert',
    name: 'Bitcoin Network Expert',
    title: '比特币网络专家',
    titleEn: 'Bitcoin Network Expert',
    description: '深入理解比特币网络协议和共识机制',
    descriptionEn: 'Deeply understand Bitcoin network protocols and consensus mechanisms',
    icon: Globe,
    rarity: 'Rare',
    color: 'from-green-500 to-emerald-500',
    glowColor: 'shadow-green-500/50',
    borderColor: 'border-green-500',
    bgColor: 'bg-green-500/10',
    requirement: '完成比特币网络与共识层的所有 6 个课程',
    requirementEn: 'Complete all 6 lessons in Bitcoin Network & Consensus Layer',
    rewards: {
      title: '🌐 网络协议专家',
      experience: 200,
      unlockedFeatures: ['比特币网络实时数据'],
      nextBadgeHint: '继续学习应用层知识',
    },
  },
  'module-4': {
    id: 'bitcoin-builder',
    name: 'Bitcoin Builder',
    title: '比特币应用开发者',
    titleEn: 'Bitcoin Builder',
    description: '掌握比特币应用开发技能，从钱包到脚本到跨链',
    descriptionEn:
      'Master Bitcoin application development skills, from wallets and Script to cross-chain',
    icon: Brain,
    rarity: 'Epic',
    color: 'from-purple-500 to-pink-500',
    glowColor: 'shadow-purple-500/50',
    borderColor: 'border-purple-500',
    bgColor: 'bg-purple-500/10',
    requirement: '完成比特币应用层的所有 7 个课程',
    requirementEn: 'Complete all 7 lessons in Bitcoin Application Layer',
    rewards: {
      title: '🧠 比特币全栈开发者',
      experience: 300,
      unlockedFeatures: ['高级 RPC 工具', 'Script 调试器'],
      nextBadgeHint: '进入深度思考模块，解锁最终徽章',
    },
  },
  'module-5': {
    id: 'web3-philosopher',
    name: 'Web3 Philosopher',
    title: 'Web3 哲学家',
    titleEn: 'Web3 Philosopher',
    description: '洞察 Web3 的本质，理解去中心化的深层意义',
    descriptionEn:
      'Gain insight into the essence of Web3 and the deeper meaning of decentralization',
    icon: Crown,
    rarity: 'Legendary',
    color: 'from-indigo-500 to-purple-500',
    glowColor: 'shadow-indigo-500/50',
    borderColor: 'border-indigo-500',
    bgColor: 'bg-indigo-500/10',
    requirement: '完成 Web3 深度思考的所有 3 个哲学课程',
    requirementEn: 'Complete all 3 lessons in Web3 Deep Thoughts',
    rewards: {
      title: '👑 Web3 思想家',
      experience: 300,
      unlockedFeatures: ['AI 哲学对话模式', 'Web3 未来趋势预测'],
      nextBadgeHint: '继续学习 Web3 生态与实用工具',
    },
  },
  'module-6': {
    id: 'web3-ecosystem-explorer',
    name: 'Web3 Ecosystem Explorer',
    title: 'Web3 生态探索者',
    titleEn: 'Web3 Ecosystem Explorer',
    description: '掌握 DeFi、以太坊、新兴公链和 AI+Web3 等多元生态知识',
    descriptionEn:
      'Master diverse Web3 ecosystems including DeFi, Ethereum, emerging L1s, and AI + Web3',
    icon: Layers,
    rarity: 'Epic',
    color: 'from-teal-500 to-emerald-500',
    glowColor: 'shadow-teal-500/50',
    borderColor: 'border-teal-500',
    bgColor: 'bg-teal-500/10',
    requirement: '完成 Web3 生态与实用工具的所有 6 个课程',
    requirementEn: 'Complete all 6 lessons in Web3 Ecosystem & Practical Tools',
    rewards: {
      title: '🌍 Web3 生态专家',
      experience: 300,
      unlockedFeatures: ['多链生态数据看板', 'DeFi 收益计算器'],
      nextBadgeHint: '继续挑战 Web3 Builder 实战模块，动手构建真实项目',
    },
  },
  'module-7': {
    id: 'web3-builder',
    name: 'Web3 Builder',
    title: 'Web3 建设者',
    titleEn: 'Web3 Builder',
    description: '完成 Web3 Builder 实战模块，从理论走向实践',
    descriptionEn: 'Complete the Web3 Builder Labs module and turn theory into hands-on practice',
    icon: Wrench,
    rarity: 'Epic',
    color: 'from-rose-500 to-orange-500',
    glowColor: 'shadow-rose-500/50',
    borderColor: 'border-rose-500',
    bgColor: 'bg-rose-500/10',
    requirement: '完成 Web3 Builder 实战的所有课程',
    requirementEn: 'Complete all lessons in Web3 Builder Labs',
    rewards: {
      title: '🔧 Web3 Builder',
      experience: 300,
      unlockedFeatures: ['Builder Showcase 展示权', 'Build Challenge 参赛权'],
      nextBadgeHint: '试试构建自己的 Web3 项目并提交到 Showcase！',
    },
  },
  'module-8': {
    id: 'defi-expert',
    name: 'DeFi Expert',
    title: 'DeFi 专家',
    titleEn: 'DeFi Expert',
    description: '深入理解 DeFi 协议原理，掌握去中心化金融的核心机制',
    descriptionEn: 'Understand DeFi protocol mechanics and core decentralized finance primitives',
    icon: Landmark,
    rarity: 'Epic',
    color: 'from-violet-500 to-purple-500',
    glowColor: 'shadow-violet-500/50',
    borderColor: 'border-violet-500',
    bgColor: 'bg-violet-500/10',
    requirement: '完成 DeFi 深度解析的所有 5 个课程',
    requirementEn: 'Complete all 5 lessons in DeFi Deep Dive',
    rewards: {
      title: '🏦 DeFi 专家',
      experience: 300,
      unlockedFeatures: ['DeFi 协议分析工具', '收益率计算器'],
      nextBadgeHint: '继续学习跨链与 Layer 2 深度解析',
    },
  },
  'module-9': {
    id: 'l2-cross-chain-expert',
    name: 'L2 Cross-Chain Expert',
    title: '跨链桥梁大师',
    titleEn: 'L2 Cross-Chain Expert',
    description: '深入理解 Layer 2 扩容技术和跨链互操作性',
    descriptionEn:
      'Deeply understand Layer 2 scaling technologies and cross-chain interoperability',
    icon: Network,
    rarity: 'Epic',
    color: 'from-pink-500 to-fuchsia-500',
    glowColor: 'shadow-pink-500/50',
    borderColor: 'border-pink-500',
    bgColor: 'bg-pink-500/10',
    requirement: '完成跨链与 Layer 2 深度解析的所有 6 个课程',
    requirementEn: 'Complete all 6 lessons in Cross-Chain & Layer 2 Deep Dive',
    rewards: {
      title: '🌉 跨链桥梁大师',
      experience: 300,
      unlockedFeatures: ['L2 Gas 费对比工具', '跨链桥风险模拟器', '跨链桥安全评估'],
      nextBadgeHint: '继续学习 DAO 与去中心化治理',
    },
  },
  'module-10': {
    id: 'dao-governance-master',
    name: 'DAO Governance Master',
    title: 'DAO 治理大师',
    titleEn: 'DAO Governance Master',
    description: '掌握去中心化治理的理论与实践，理解 DAO 的运作机制',
    descriptionEn:
      'Master decentralized governance in theory and practice, and understand how DAOs work',
    icon: Vote,
    rarity: 'Epic',
    color: 'from-amber-500 to-yellow-500',
    glowColor: 'shadow-amber-500/50',
    borderColor: 'border-amber-500',
    bgColor: 'bg-amber-500/10',
    requirement: '完成 DAO 与去中心化治理的所有 5 个课程',
    requirementEn: 'Complete all 5 lessons in DAOs & Decentralized Governance',
    rewards: {
      title: '🗳️ DAO 治理大师',
      experience: 300,
      unlockedFeatures: ['治理提案分析工具', 'DAO 创建向导'],
      nextBadgeHint: '尝试参与一个真实 DAO 的治理投票！',
    },
  },
  'module-11': {
    id: 'ethereum-smart-account-builder',
    name: 'Ethereum Smart Account Builder',
    title: '以太坊智能账户建设者',
    titleEn: 'Ethereum Smart Account Builder',
    description: '理解 Pectra、Fusaka、账户抽象和智能钱包的现代以太坊体验',
    descriptionEn:
      'Understand modern Ethereum UX across Pectra, Fusaka, account abstraction, and smart wallets',
    icon: WalletCards,
    rarity: 'Epic',
    color: 'from-sky-500 to-blue-500',
    glowColor: 'shadow-sky-500/50',
    borderColor: 'border-sky-500',
    bgColor: 'bg-sky-500/10',
    requirement: '完成以太坊与智能账户的所有 3 个课程',
    requirementEn: 'Complete all 3 lessons in Ethereum & Smart Accounts',
    rewards: {
      title: '💳 智能账户建设者',
      experience: 250,
      unlockedFeatures: ['智能账户学习路径', 'UserOperation 模拟器', '钱包安全检查清单'],
      nextBadgeHint: '继续把账户抽象知识应用到真实 DApp 和钱包体验设计中',
    },
  },
};

/**
 * 特殊成就徽章
 */
export const SPECIAL_BADGES = {
  'speed-runner': {
    id: 'speed-runner',
    name: 'Speed Runner',
    title: '学习冲刺者',
    titleEn: 'Speed Runner',
    description: '在 24 小时内完成整个学习路径',
    descriptionEn: 'Complete the entire learning path within 24 hours',
    requirement: '在 24 小时内完成全部课程',
    requirementEn: 'Complete all lessons within 24 hours',
    icon: Flame,
    rarity: 'Epic',
    color: 'from-red-500 to-orange-500',
    glowColor: 'shadow-red-500/50',
    borderColor: 'border-red-500',
    bgColor: 'bg-red-500/10',
    condition: 'complete_all_within_24h',
  },
  perfectionist: {
    id: 'perfectionist',
    name: 'Perfectionist',
    title: '完美主义者',
    titleEn: 'Perfectionist',
    description: '所有测验均获得满分',
    descriptionEn: 'Achieve a perfect score on every lesson quiz',
    requirement: '全部课程测验获得满分',
    requirementEn: 'Score 100% on every lesson quiz',
    icon: Target,
    rarity: 'Epic',
    color: 'from-green-500 to-emerald-500',
    glowColor: 'shadow-green-500/50',
    borderColor: 'border-green-500',
    bgColor: 'bg-green-500/10',
    condition: 'perfect_scores_all_tests',
  },
  'early-adopter': {
    id: 'early-adopter',
    name: 'Early Adopter',
    title: '早期采用者',
    titleEn: 'Early Adopter',
    description: '在平台上线后第一周内注册学习',
    descriptionEn: 'Start learning within the first week of platform launch',
    requirement: '在平台上线首周内开始学习',
    requirementEn: 'Start learning during launch week',
    icon: Calendar,
    rarity: 'Rare',
    color: 'from-indigo-500 to-blue-500',
    glowColor: 'shadow-indigo-500/50',
    borderColor: 'border-indigo-500',
    bgColor: 'bg-indigo-500/10',
    condition: 'registered_within_first_week',
  },
};

/**
 * 获取本地化后的徽章展示字段（默认保持中文以兼容旧调用方）
 */
export const getLocalizedBadge = (badge, lang = 'zh') => {
  if (!badge) return null;
  const isEn = String(lang || '')
    .toLowerCase()
    .startsWith('en');
  return {
    ...badge,
    title: isEn && badge.titleEn ? badge.titleEn : badge.title,
    description: isEn && badge.descriptionEn ? badge.descriptionEn : badge.description,
    requirement: isEn && badge.requirementEn ? badge.requirementEn : badge.requirement,
  };
};

/**
 * 获取所有徽章（包括成就徽章和特殊徽章）
 */
export const getAllBadges = () => {
  return {
    ...ACHIEVEMENT_BADGES,
    ...SPECIAL_BADGES,
  };
};

/**
 * 根据ID获取徽章
 */
export const getBadgeById = (badgeId) => {
  const allBadges = getAllBadges();
  return Object.values(allBadges).find((badge) => badge.id === badgeId);
};

/**
 * 获取全部可解锁徽章总数（模块徽章 + 特殊徽章）
 */
export const getTotalBadgeCount = () =>
  Object.keys(ACHIEVEMENT_BADGES).length + Object.keys(SPECIAL_BADGES).length;

/**
 * 将已获得的徽章记录字典解析为徽章定义数组（兼容 badgeId 或 moduleId 索引）
 */
export const resolveEarnedBadges = (earnedBadges = {}, lang = 'zh') =>
  Object.entries(earnedBadges)
    .map(([badgeKey, data]) => {
      const badge =
        getBadgeById(badgeKey) ||
        ACHIEVEMENT_BADGES[data?.moduleId] ||
        SPECIAL_BADGES[badgeKey] ||
        null;
      return badge ? getLocalizedBadge(badge, lang) : null;
    })
    .filter(Boolean);

/**
 * 检查徽章是否应该解锁（基于模块完成情况）
 */
export const shouldUnlockBadge = (moduleId, moduleProgress) => {
  const badge = ACHIEVEMENT_BADGES[moduleId];
  if (!badge) return false;

  // 检查模块的所有课程是否完成
  return moduleProgress?.allCompleted === true;
};
