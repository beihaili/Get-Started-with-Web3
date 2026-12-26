import {
  BookOpen,
  BrainCircuit,
  Shield,
  Globe,
  Cpu,
  Layers,
  Wrench,
  Landmark,
  Network,
  Vote,
  WalletCards,
} from 'lucide-react';

import { GITHUB_BRANCH, GITHUB_REPO, GITHUB_USERNAME } from './siteConfig.js';

export { GITHUB_BRANCH, GITHUB_REPO, GITHUB_USERNAME };

const FALLBACK_ZH = '# 正在加载内容...\n\n请稍候，如果长时间未加载请检查网络连接后刷新页面。';
const FALLBACK_EN =
  '# Loading lesson content...\n\nPlease wait. If it takes too long, check your network connection and refresh the page.';

// 课程数据配置（权威单一数据源，包含向后兼容的英文元数据）
export const COURSE_DATA = [
  {
    id: 'module-1',
    title: 'Web3 快速入门',
    titleEn: 'Web3 Quick Start',
    icon: BookOpen,
    color: 'from-blue-400 to-cyan-400',
    lessons: [
      {
        id: '1-1',
        title: '创建第一个 Web3 身份',
        titleEn: 'Create Your First Web3 Identity',
        path: 'Web3QuickStart/01_FirstWeb3Identity',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '1-2',
        title: '体验第一笔交易',
        titleEn: 'Send Your First Web3 Transaction',
        path: 'Web3QuickStart/02_FirstWeb3Transaction',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '1-3',
        title: '体验第一个 DApp',
        titleEn: 'Use Your First Web3 DApp',
        path: 'Web3QuickStart/03_FirstWeb3Dapp',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '1-4',
        title: '常用 Web3 网站',
        titleEn: 'Useful Web3 Websites',
        path: 'Web3QuickStart/04_UsefulWeb3Sites',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '1-5',
        title: '发行你的第一个代币',
        titleEn: 'Launch Your First Token',
        path: 'Web3QuickStart/05_LaunchYourFirstToken',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '1-6',
        title: 'Web3 安全基础',
        titleEn: 'Web3 Security Basics',
        path: 'Web3QuickStart/06_Web3Security',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '1-7',
        title: 'Web3 交易所入门',
        titleEn: 'Getting Started with Web3 Exchanges',
        path: 'Web3QuickStart/07_Web3CEX',
        fallbackContent: FALLBACK_ZH,
      },
    ],
  },
  {
    id: 'module-2',
    title: '比特币技术 — 密码学与数据层',
    titleEn: 'Bitcoin Tech — Cryptography & Data Layer',
    icon: Shield,
    color: 'from-orange-400 to-yellow-400',
    lessons: [
      {
        id: '2-1',
        title: '第01讲 密码学基础',
        titleEn: 'Lesson 01: Cryptography Fundamentals',
        path: 'GetStartedWithBitcoin/01_Cryptography',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '2-2',
        title: '第02讲 比特币概览',
        titleEn: 'Lesson 02: Bitcoin Overview',
        path: 'GetStartedWithBitcoin/02_Overview',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '2-3',
        title: '第03讲 比特币交易结构',
        titleEn: 'Lesson 03: Bitcoin Transaction Structure',
        path: 'GetStartedWithBitcoin/03_BitcoinTx',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '2-4',
        title: '第04讲 多重签名 (MultiSig)',
        titleEn: 'Lesson 04: Multisignature (MultiSig)',
        path: 'GetStartedWithBitcoin/04_MultiSig',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '2-5',
        title: '第05讲 隔离见证 (SegWit)',
        titleEn: 'Lesson 05: Segregated Witness (SegWit)',
        path: 'GetStartedWithBitcoin/05_SegWit',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '2-6',
        title: '第06讲 Taproot 升级详解',
        titleEn: 'Lesson 06: Taproot Upgrade Explained',
        path: 'GetStartedWithBitcoin/06_Taproot',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '2-7',
        title: '第07讲 高级交易应用',
        titleEn: 'Lesson 07: Advanced Transaction Applications',
        path: 'GetStartedWithBitcoin/07_AdvancedTransactions',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '2-8',
        title: '第08讲 区块链数据结构',
        titleEn: 'Lesson 08: Blockchain Data Structures',
        path: 'GetStartedWithBitcoin/08_DataStructure',
        fallbackContent: FALLBACK_ZH,
      },
    ],
  },
  {
    id: 'module-3',
    title: '比特币技术 — 网络与共识层',
    titleEn: 'Bitcoin Tech — Network & Consensus Layer',
    icon: Globe,
    color: 'from-green-400 to-emerald-400',
    lessons: [
      {
        id: '3-1',
        title: '第09讲 比特币核心节点',
        titleEn: 'Lesson 09: Bitcoin Core Node',
        path: 'GetStartedWithBitcoin/09_BitcoinCore',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '3-2',
        title: '第10讲 P2P 网络协议',
        titleEn: 'Lesson 10: P2P Network Protocol',
        path: 'GetStartedWithBitcoin/10_P2PProtocol',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '3-3',
        title: '第11讲 网络安全',
        titleEn: 'Lesson 11: Network Security',
        path: 'GetStartedWithBitcoin/11_NetworkSecurity',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '3-4',
        title: '第12讲 工作量证明与挖矿',
        titleEn: 'Lesson 12: Proof of Work & Mining',
        path: 'GetStartedWithBitcoin/12_ProofOfWork',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '3-5',
        title: '第13讲 难度调整算法',
        titleEn: 'Lesson 13: Difficulty Adjustment Algorithm',
        path: 'GetStartedWithBitcoin/13_DifficultyAdjustment',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '3-6',
        title: '第14讲 分叉机制与 BIP 流程',
        titleEn: 'Lesson 14: Fork Mechanisms & BIP Process',
        path: 'GetStartedWithBitcoin/14_ForksBIPs',
        fallbackContent: FALLBACK_ZH,
      },
    ],
  },
  {
    id: 'module-4',
    title: '比特币技术 — 应用层',
    titleEn: 'Bitcoin Tech — Application Layer',
    icon: Cpu,
    color: 'from-purple-400 to-pink-400',
    lessons: [
      {
        id: '4-1',
        title: '第15讲 比特币钱包',
        titleEn: 'Lesson 15: Bitcoin Wallets',
        path: 'GetStartedWithBitcoin/15_BitcoinWallet',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '4-2',
        title: '第16讲 比特币 RPC 应用开发',
        titleEn: 'Lesson 16: Bitcoin RPC Application Development',
        path: 'GetStartedWithBitcoin/16_BitcoinRPC',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '4-3',
        title: '第17讲 低费率广播工具',
        titleEn: 'Lesson 17: Low-Fee Broadcast Tools',
        path: 'GetStartedWithBitcoin/17_BitcoinLowFeeBroadcast',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '4-4',
        title: '第18讲 Bitcoin Script 脚本系统',
        titleEn: 'Lesson 18: Bitcoin Script System',
        path: 'GetStartedWithBitcoin/18_BitcoinScript',
        labUrl: '/labs/bitcoin-script',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '4-5',
        title: '第19讲 比特币扩容与治理',
        titleEn: 'Lesson 19: Bitcoin Scaling & Governance',
        path: 'GetStartedWithBitcoin/19_BitcoinGovernance',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '4-6',
        title: '第20讲 Ordinals 与生态创新',
        titleEn: 'Lesson 20: Ordinals & Ecosystem Innovation',
        path: 'GetStartedWithBitcoin/20_Ordinals',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '4-7',
        title: '第21讲 DeFi 跨链',
        titleEn: 'Lesson 21: Bitcoin DeFi & Cross-Chain',
        path: 'GetStartedWithBitcoin/21_DeFiCrossChain',
        fallbackContent: FALLBACK_ZH,
      },
    ],
  },
  {
    id: 'module-5',
    title: 'Web3 深度思考',
    titleEn: 'Web3 Deep Thoughts',
    icon: BrainCircuit,
    color: 'from-indigo-400 to-purple-400',
    lessons: [
      {
        id: '5-1',
        title: 'Web3 基本原则',
        titleEn: 'Core Principles of Web3',
        path: 'Web3Thoughts/01_Principles',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '5-2',
        title: '为什么区块链是必须的',
        titleEn: 'Why Is Blockchain Necessary?',
        path: 'Web3Thoughts/02_WhyBlockchainIsNecessary',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '5-3',
        title: '比特币上最酷的交易',
        titleEn: 'The Coolest Transaction on Bitcoin',
        path: 'Web3Thoughts/03_TheCoolestTransactionOnBitcoin',
        fallbackContent: FALLBACK_ZH,
      },
    ],
  },
  {
    id: 'module-6',
    title: 'Web3 生态与实用工具',
    titleEn: 'Web3 Ecosystem & Practical Tools',
    icon: Layers,
    color: 'from-teal-400 to-emerald-400',
    lessons: [
      {
        id: '6-1',
        title: 'DeFi 去中心化金融',
        titleEn: 'DeFi: Decentralized Finance',
        path: '其它学习资源整理/DeFi',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '6-2',
        title: '以太坊生态概览',
        titleEn: 'Ethereum Ecosystem Overview',
        path: '其它学习资源整理/Etherum',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '6-3',
        title: 'Layer 2 扩容技术',
        titleEn: 'Layer 2 Scaling Technologies',
        path: '其它学习资源整理/Layer2',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '6-4',
        title: '新兴公链生态 (Solana/Sui/Aptos)',
        titleEn: 'Emerging L1 Ecosystems (Solana/Sui/Aptos)',
        path: '其它学习资源整理/新兴公链生态',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '6-5',
        title: 'AI + Web3 融合',
        titleEn: 'AI + Web3 Convergence',
        path: '其它学习资源整理/AI_Web3',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '6-6',
        title: 'Web3 实用工具大全',
        titleEn: 'Essential Web3 Tools',
        path: '其它学习资源整理/实用工具',
        fallbackContent: FALLBACK_ZH,
      },
    ],
  },
  {
    id: 'module-7',
    title: 'Web3 Builder 实战',
    titleEn: 'Web3 Builder Labs',
    icon: Wrench,
    color: 'from-rose-400 to-orange-400',
    lessons: [
      {
        id: '7-1',
        title: '从零部署 ERC-20 代币',
        titleEn: 'Deploy an ERC-20 Token From Scratch',
        path: 'Web3BuilderLab/01_DeployERC20',
        labUrl: 'https://github.com/beihaili/web3-lab-deploy-token',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '7-2',
        title: '构建你的第一个 DApp',
        titleEn: 'Build Your First DApp',
        path: 'Web3BuilderLab/02_BuildFirstDApp',
        labUrl: 'https://github.com/beihaili/web3-lab-first-dapp',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '7-3',
        title: '如何阅读区块浏览器',
        titleEn: 'How to Read a Block Explorer',
        path: 'Web3BuilderLab/03_ReadBlockExplorer',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '7-4',
        title: '智能合约安全实战',
        titleEn: 'Smart Contract Security in Practice',
        path: 'Web3BuilderLab/04_SmartContractSecurity',
        labUrl: '/labs/eip712-calldata',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '7-5',
        title: '钱包互操作与签名实验',
        titleEn: 'Wallet Interoperability & Signing Lab',
        path: 'Web3BuilderLab/05_WalletInteroperabilityLab',
        labUrl: '/labs/wallet',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '7-6',
        title: 'SIWE 与学习身份实验',
        titleEn: 'SIWE & Learning Identity Lab',
        path: 'Web3BuilderLab/06_SIWEAndLearningIdentity',
        labUrl: '/labs/siwe',
        fallbackContent: FALLBACK_ZH,
      },
    ],
  },
  {
    id: 'module-8',
    title: 'DeFi 深度解析',
    titleEn: 'DeFi Deep Dive',
    icon: Landmark,
    color: 'from-violet-400 to-purple-400',
    lessons: [
      {
        id: '8-1',
        title: 'DeFi 核心概念与架构',
        titleEn: 'DeFi Core Concepts & Architecture',
        path: 'DeFiDeepDive/01_CoreConcepts',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '8-2',
        title: 'AMM 与去中心化交易所',
        titleEn: 'AMMs & Decentralized Exchanges',
        path: 'DeFiDeepDive/02_AMMAndDEX',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '8-3',
        title: '借贷协议原理',
        titleEn: 'How Lending Protocols Work',
        path: 'DeFiDeepDive/03_LendingProtocols',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '8-4',
        title: '稳定币全景',
        titleEn: 'Stablecoins Landscape',
        path: 'DeFiDeepDive/04_Stablecoins',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '8-5',
        title: 'DeFi 风险与安全',
        titleEn: 'DeFi Risks & Security',
        path: 'DeFiDeepDive/05_DeFiRisks',
        fallbackContent: FALLBACK_ZH,
      },
    ],
  },
  {
    id: 'module-9',
    title: '跨链与 Layer 2 深度解析',
    titleEn: 'Cross-Chain & Layer 2 Deep Dive',
    icon: Network,
    color: 'from-pink-400 to-fuchsia-400',
    lessons: [
      {
        id: '9-1',
        title: '为什么需要扩容',
        titleEn: 'Why Scaling Is Needed',
        path: 'L2CrossChain/01_WhyScaling',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '9-2',
        title: 'Rollup 原理详解',
        titleEn: 'Rollup Principles Explained',
        path: 'L2CrossChain/02_RollupPrinciples',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '9-3',
        title: '主流 L2 生态对比',
        titleEn: 'Major L2 Ecosystems Compared',
        path: 'L2CrossChain/03_L2Ecosystem',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '9-4',
        title: '跨链桥与互操作性',
        titleEn: 'Cross-Chain Bridges & Interoperability',
        path: 'L2CrossChain/04_CrossChainBridges',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '9-5',
        title: 'L2 实操指南',
        titleEn: 'L2 Practical Guide',
        path: 'L2CrossChain/05_L2PracticalGuide',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '9-6',
        title: 'L2 与跨链桥风险模拟器',
        titleEn: 'L2 & Bridge Risk Simulator',
        path: 'L2CrossChain/06_BridgeRiskSimulator',
        labUrl: '/labs/l2-risk',
        fallbackContent: FALLBACK_ZH,
      },
    ],
  },
  {
    id: 'module-10',
    title: 'DAO 与去中心化治理',
    titleEn: 'DAOs & Decentralized Governance',
    icon: Vote,
    color: 'from-amber-400 to-yellow-400',
    lessons: [
      {
        id: '10-1',
        title: 'DAO 是什么',
        titleEn: 'What Is a DAO?',
        path: 'DAOGovernance/01_WhatIsDAO',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '10-2',
        title: '治理机制设计',
        titleEn: 'Governance Mechanism Design',
        path: 'DAOGovernance/02_GovernanceMechanisms',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '10-3',
        title: 'DAO 工具生态',
        titleEn: 'DAO Tooling Ecosystem',
        path: 'DAOGovernance/03_DAOTools',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '10-4',
        title: '知名 DAO 案例分析',
        titleEn: 'Notable DAO Case Studies',
        path: 'DAOGovernance/04_DAOCaseStudies',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '10-5',
        title: 'DAO 的挑战与未来',
        titleEn: 'DAO Challenges & the Future',
        path: 'DAOGovernance/05_DAOChallenges',
        fallbackContent: FALLBACK_ZH,
      },
    ],
  },
  {
    id: 'module-11',
    title: '以太坊与智能账户',
    titleEn: 'Ethereum & Smart Accounts',
    icon: WalletCards,
    color: 'from-sky-400 to-blue-500',
    lessons: [
      {
        id: '11-1',
        title: 'Pectra 与 Fusaka 后的以太坊',
        titleEn: 'Ethereum After Pectra & Fusaka',
        path: 'EthereumSmartAccounts/01_EthereumAfterPectra',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '11-2',
        title: '账户抽象与智能钱包',
        titleEn: 'Account Abstraction & Smart Wallets',
        path: 'EthereumSmartAccounts/02_AccountAbstractionAndSmartWallets',
        fallbackContent: FALLBACK_ZH,
      },
      {
        id: '11-3',
        title: 'UserOperation 模拟器与账户抽象实践',
        titleEn: 'UserOperation Simulator & AA Practice',
        path: 'EthereumSmartAccounts/03_UserOperationSimulator',
        labUrl: '/labs/account-abstraction',
        fallbackContent: FALLBACK_ZH,
      },
    ],
  },
];

export function getCourseTitle(item, lang = 'zh') {
  if (!item) {
    return '';
  }
  return lang === 'en' && item.titleEn ? item.titleEn : item.title || '';
}

export function getCourseFallbackContent(lesson, lang = 'zh') {
  if (lang === 'en') {
    return FALLBACK_EN;
  }
  return lesson?.fallbackContent || FALLBACK_ZH;
}

export function getLessonKey(moduleId, lessonId) {
  return `${moduleId}-${lessonId}`;
}

export function getTotalLessonCount(courseData = COURSE_DATA) {
  return courseData.reduce((sum, mod) => sum + (mod.lessons?.length || 0), 0);
}

export function findCourseModule(moduleId, courseData = COURSE_DATA) {
  return courseData.find((mod) => mod.id === moduleId) || null;
}

export function findCourseLesson(moduleId, lessonId, courseData = COURSE_DATA) {
  const mod = findCourseModule(moduleId, courseData);
  const lesson = mod?.lessons?.find((item) => item.id === lessonId) || null;
  return { module: mod, lesson };
}

export function getAdjacentLessons(moduleId, lessonId, courseData = COURSE_DATA) {
  const mod = findCourseModule(moduleId, courseData);
  const lessons = mod?.lessons || [];
  const lessonIndex = lessons.findIndex((item) => item.id === lessonId);

  if (lessonIndex === -1) {
    return { prevLesson: null, nextLesson: null, lessonIndex: -1 };
  }

  return {
    prevLesson: lessonIndex > 0 ? lessons[lessonIndex - 1] : null,
    nextLesson: lessonIndex < lessons.length - 1 ? lessons[lessonIndex + 1] : null,
    lessonIndex,
  };
}

/**
 * 全课程线性顺序（跨模块）。
 * @returns {{ module: object, lesson: object }[]}
 */
export function getLinearLessonSequence(courseData = COURSE_DATA) {
  return courseData.flatMap((module) =>
    (module.lessons || []).map((lesson) => ({ module, lesson }))
  );
}

/**
 * 跨模块查找上一讲 / 下一讲：模块最后一讲的「下一讲」自动衔接下一模块第一讲。
 * @returns {{ prev: {module, lesson}|null, next: {module, lesson}|null }}
 */
export function getSequentialLessons(moduleId, lessonId, courseData = COURSE_DATA) {
  const sequence = getLinearLessonSequence(courseData);
  const index = sequence.findIndex(
    (entry) => entry.module.id === moduleId && entry.lesson.id === lessonId
  );

  if (index === -1) {
    return { prev: null, next: null };
  }

  return {
    prev: index > 0 ? sequence[index - 1] : null,
    next: index < sequence.length - 1 ? sequence[index + 1] : null,
  };
}

/**
 * 系统替用户判断「接下来该学哪一讲」：
 * 1. 最近访问且未完成的课程优先；
 * 2. 否则从最近访问课程之后（或从头）找第一讲未完成的课程；
 * 3. 全部完成返回 null。
 * @param {Record<string, boolean>} progress
 * @param {{ moduleId: string, lessonId: string }|null} lastVisitedLesson
 * @returns {{ module: object, lesson: object, isResume: boolean }|null}
 */
export function getResumeLesson(progress = {}, lastVisitedLesson = null, courseData = COURSE_DATA) {
  const sequence = getLinearLessonSequence(courseData);
  const isDone = (entry) => Boolean(progress[getLessonKey(entry.module.id, entry.lesson.id)]);

  const lastIndex = lastVisitedLesson
    ? sequence.findIndex(
        (entry) =>
          entry.module.id === lastVisitedLesson.moduleId &&
          entry.lesson.id === lastVisitedLesson.lessonId
      )
    : -1;

  if (lastIndex !== -1 && !isDone(sequence[lastIndex])) {
    return { ...sequence[lastIndex], isResume: true };
  }

  const ordered =
    lastIndex === -1
      ? sequence
      : [...sequence.slice(lastIndex + 1), ...sequence.slice(0, lastIndex)];
  const nextEntry = ordered.find((entry) => !isDone(entry));
  if (!nextEntry) {
    return null;
  }

  const hasAnyProgress = lastIndex !== -1 || Object.values(progress).some(Boolean);
  return { ...nextEntry, isResume: hasAnyProgress };
}

export function resolveLessonLabLink(lesson, lang) {
  if (!lesson?.labUrl) {
    return null;
  }

  const isExternal = lesson.labUrl.startsWith('http');
  return {
    isExternal,
    href: isExternal ? `${lesson.labUrl}/generate` : `/${lang}${lesson.labUrl}`,
  };
}
