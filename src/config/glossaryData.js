export const GLOSSARY_DATA = [
  {
    term: '区块链 (Blockchain)',
    definition: '一种去中心化的分布式账本技术，通过密码学手段保证数据不可篡改和可追溯。',
    definitionEn:
      'A decentralized distributed ledger technology that guarantees tamper-evidence and traceability through cryptography.',
    category: '基础概念',
  },
  {
    term: '钱包 (Wallet)',
    definition:
      '管理私钥和公钥的工具，用于签名交易和接收加密资产。并不真正"存储"资产，资产在链上。',
    definitionEn:
      'A tool for managing private and public keys to sign transactions and receive crypto assets. Assets live on-chain rather than inside the wallet.',
    category: '基础概念',
  },
  {
    term: '私钥 (Private Key)',
    definition: '一串随机生成的数字，是控制链上资产的唯一凭证。永远不要分享你的私钥。',
    definitionEn:
      'A randomly generated secret number that serves as the sole credential controlling on-chain assets. Never share your private key.',
    category: '密码学',
  },
  {
    term: '公钥 (Public Key)',
    definition: '从私钥通过椭圆曲线算法派生的密钥，可公开分享，用于验证签名和生成地址。',
    definitionEn:
      'A key derived from a private key via elliptic-curve cryptography that can be shared publicly to verify signatures and derive addresses.',
    category: '密码学',
  },
  {
    term: '助记词 (Seed Phrase)',
    definition: '12 或 24 个英文单词组成的短语，是钱包私钥的可读备份。丢失助记词 = 丢失资产。',
    definitionEn:
      'A human-readable backup of wallet private keys consisting of 12 or 24 English words. Losing your seed phrase means losing access to your assets.',
    category: '密码学',
  },
  {
    term: '哈希 (Hash)',
    definition: '将任意长度数据映射为固定长度摘要的函数。比特币使用 SHA-256，不可逆。',
    definitionEn:
      'A one-way function that maps arbitrary-length data into a fixed-length digest. Bitcoin uses SHA-256.',
    category: '密码学',
  },
  {
    term: 'UTXO',
    definition:
      'Unspent Transaction Output，比特币的余额模型。你的"余额"是所有未花费交易输出的总和。',
    definitionEn:
      'Unspent Transaction Output, Bitcoin’s accounting model where your balance is the sum of all unspent outputs controlled by your keys.',
    category: '比特币',
  },
  {
    term: '工作量证明 (PoW)',
    definition: '矿工通过消耗算力竞争出块权的共识机制，比特币网络的核心安全保障。',
    definitionEn:
      'Proof of Work, a consensus mechanism in which miners expend computing power to compete for block production and secure the Bitcoin network.',
    category: '比特币',
  },
  {
    term: 'Taproot',
    definition: '比特币 2021 年的重大升级，引入 Schnorr 签名和 MAST，提升隐私和智能合约能力。',
    definitionEn:
      'Bitcoin’s major 2021 upgrade introducing Schnorr signatures and MAST to improve privacy, efficiency, and scripting flexibility.',
    category: '比特币',
  },
  {
    term: '隔离见证 (SegWit)',
    definition: '将交易签名数据移出主区块，增加有效容量并修复交易延展性问题。',
    definitionEn:
      'Segregated Witness, a Bitcoin upgrade separating signature witness data from base transaction data to increase capacity and fix transaction malleability.',
    category: '比特币',
  },
  {
    term: '智能合约 (Smart Contract)',
    definition:
      '部署在区块链上的自动执行程序，满足条件自动触发，无需中间人。以太坊是最大的智能合约平台。',
    definitionEn:
      'Self-executing code deployed on a blockchain that runs deterministically when conditions are met without intermediaries.',
    category: '以太坊',
  },
  {
    term: 'Gas',
    definition: '以太坊网络中衡量计算工作量的单位。每笔交易都需要消耗 Gas，以 ETH 支付。',
    definitionEn:
      'The unit measuring computational effort on Ethereum. Every transaction consumes gas paid in ETH.',
    category: '以太坊',
  },
  {
    term: 'ERC-20',
    definition: '以太坊上最常见的同质化代币标准，定义了 transfer、approve 等通用接口。',
    definitionEn:
      'The standard interface for fungible tokens on Ethereum, defining functions such as transfer and approve.',
    category: '以太坊',
  },
  {
    term: 'ERC-721',
    definition: '非同质化代币 (NFT) 标准，每个代币唯一且不可互换。',
    definitionEn:
      'The standard for non-fungible tokens (NFTs) on Ethereum, where each token is unique and non-interchangeable.',
    category: '以太坊',
  },
  {
    term: 'DeFi',
    definition: 'Decentralized Finance，去中心化金融。通过智能合约提供借贷、交易、保险等金融服务。',
    definitionEn:
      'Decentralized Finance—open financial services such as trading, lending, and derivatives built on smart contracts.',
    category: 'DeFi',
  },
  {
    term: 'AMM',
    definition:
      'Automated Market Maker，自动做市商。用算法替代传统订单簿来提供流动性，如 Uniswap。',
    definitionEn:
      'Automated Market Maker—protocols such as Uniswap that price assets algorithmically via liquidity pools instead of order books.',
    category: 'DeFi',
  },
  {
    term: '流动性挖矿 (Yield Farming)',
    definition: '向 DeFi 协议提供流动性以获取代币奖励的行为。高收益伴随高风险。',
    definitionEn:
      'Supplying liquidity to DeFi protocols in exchange for fees or token incentives; higher yields typically carry higher smart contract and market risks.',
    category: 'DeFi',
  },
  {
    term: '钓鱼攻击 (Phishing)',
    definition: '通过伪造网站、空投等方式诱骗用户签署恶意交易或泄露私钥。Web3 最常见的攻击方式。',
    definitionEn:
      'Deceiving users via fake websites, spoofed links, or malicious airdrops into signing harmful transactions or revealing secret keys.',
    category: '安全',
  },
  {
    term: '授权 (Approve)',
    definition: '允许智能合约代你转移代币。恶意授权是常见的资金损失来源，需定期检查和撤销。',
    definitionEn:
      'Granting a smart contract permission to spend tokens on your behalf. Malicious or unlimited approvals should be reviewed and revoked regularly.',
    category: '安全',
  },
  {
    term: '区块浏览器 (Block Explorer)',
    definition: '查看区块链上所有交易、地址、区块信息的工具。如 Etherscan、Mempool.space。',
    definitionEn:
      'A web tool for inspecting on-chain transactions, addresses, contracts, and blocks, such as Etherscan or Mempool.space.',
    category: '工具',
  },
  {
    term: '账户抽象 (Account Abstraction)',
    definition:
      '让账户拥有可编程验证和执行逻辑的设计方向，可支持批量交易、Gas 赞助、社交恢复和权限控制。',
    definitionEn:
      'A design paradigm enabling programmable validation and execution for accounts, unlocking batching, gas sponsorship, social recovery, and fine-grained permissions.',
    category: '账户抽象',
  },
  {
    term: 'ERC-4337',
    definition:
      '以太坊账户抽象标准，通过 UserOperation、EntryPoint、Bundler 和 Paymaster 实现智能账户交易流。',
    definitionEn:
      'Ethereum’s account abstraction standard using UserOperations, EntryPoint, Bundlers, and Paymasters without consensus-layer changes.',
    category: '账户抽象',
  },
  {
    term: 'EIP-7702',
    definition:
      'Pectra 引入的以太坊交易类型，允许 EOA 设置代码委托，从而在原地址上获得智能账户能力。',
    definitionEn:
      'An Ethereum transaction type introduced in Pectra allowing EOAs to delegate code execution and gain smart account capabilities at their existing address.',
    category: '账户抽象',
  },
  {
    term: 'UserOperation',
    definition: 'ERC-4337 中表示用户意图执行操作的数据结构，由 Bundler 提交给 EntryPoint 执行。',
    definitionEn:
      'The pseudo-transaction object in ERC-4337 representing a user’s intended action, submitted by a Bundler to the EntryPoint contract.',
    category: '账户抽象',
  },
  {
    term: 'Bundler',
    definition: '账户抽象基础设施，负责收集 UserOperation，并将其打包成链上交易提交。',
    definitionEn:
      'Account abstraction infrastructure that collects UserOperations from an alternative mempool and packages them into on-chain transactions.',
    category: '账户抽象',
  },
  {
    term: 'EntryPoint',
    definition:
      'ERC-4337 中的共享入口合约，负责调用智能账户和 Paymaster 的验证逻辑，并调度 UserOperation 执行。',
    definitionEn:
      'The singleton contract in ERC-4337 that coordinates verification and execution across smart accounts and Paymasters.',
    category: '账户抽象',
  },
  {
    term: 'Paymaster',
    definition: 'ERC-4337 中可代用户支付 Gas 或允许用户用其他代币付费的合约或服务。',
    definitionEn:
      'An ERC-4337 contract or service that sponsors gas fees for users or lets them pay gas in ERC-20 tokens.',
    category: '账户抽象',
  },
  {
    term: 'Factory',
    definition:
      '账户抽象中用于首次部署智能账户的合约，常在 UserOperation 的 factory 或 initCode 路径中出现。',
    definitionEn:
      'A smart contract responsible for deploying a new smart account on first use via the factory/initCode fields of a UserOperation.',
    category: '账户抽象',
  },
  {
    term: 'ERC-7562',
    definition:
      '账户抽象验证范围规则，限制验证阶段可执行的 EVM 行为，降低 Bundler 遭受未付费计算攻击的风险。',
    definitionEn:
      'Validation scope rules for account abstraction that restrict EVM opcodes and storage access during verification to protect Bundlers from DoS attacks.',
    category: '账户抽象',
  },
  {
    term: 'Session Key',
    definition:
      '由主账户授权的临时密钥，通常限制可调用合约、时间、金额和操作类型，用于降低频繁签名成本。',
    definitionEn:
      'A temporary key authorized by a smart account with scoped permissions (target contracts, spending caps, expiry) to streamline repeated interactions.',
    category: '账户抽象',
  },
  {
    term: '智能账户 (Smart Account)',
    definition:
      '可编程的钱包账户类型，能内置批量交易、权限控制、社交恢复和 Gas 代付等能力，比传统 EOA 更灵活。',
    definitionEn:
      'A programmable contract-backed wallet supporting transaction batching, custom permissions, recovery policies, and gas sponsorship beyond traditional EOAs.',
    category: '账户抽象',
  },
  {
    term: '恢复模块 (Recovery Module)',
    definition:
      '用于在设备丢失或密钥泄露后恢复智能账户控制权的机制，常见方式包括社交恢复、延迟恢复和多重验证。',
    definitionEn:
      'A pluggable smart account mechanism—such as guardians, timelocked recovery, or multi-factor verification—used to regain control after key loss.',
    category: '账户抽象',
  },
  {
    term: 'Passkey',
    definition: '基于 WebAuthn 和设备安全模块的认证方式，可用于改善智能钱包登录和签名体验。',
    definitionEn:
      'A WebAuthn and hardware secure-enclave credential enabling biometric or device-native login and signing for smart wallets.',
    category: '账户抽象',
  },
  {
    term: 'Blob',
    definition: 'EIP-4844 引入的以太坊临时数据载体，主要供 Rollup 发布交易数据，降低 L2 数据成本。',
    definitionEn:
      'Temporary large data payloads introduced by EIP-4844 for rollups to post transaction data cheaply on Ethereum.',
    category: 'Layer 2',
  },
  {
    term: '数据可用性 (Data Availability)',
    definition: '确保验证者或用户能获取重建链状态所需数据的属性，是 Rollup 安全模型的关键。',
    definitionEn:
      'The guarantee that transaction data needed to reconstruct state and verify transitions has been published and remains accessible.',
    category: 'Layer 2',
  },
  {
    term: 'PeerDAS',
    definition:
      '以太坊 Fusaka 升级中的数据可用性采样方案，让节点抽样验证 Blob 数据而非下载全部数据。',
    definitionEn:
      'Peer Data Availability Sampling in Ethereum’s Fusaka upgrade, allowing nodes to verify blob availability by sampling subsets rather than downloading all data.',
    category: 'Layer 2',
  },
  {
    term: '排序器 (Sequencer)',
    definition: 'L2 中负责接收、排序和提交交易的组件。中心化排序器可能带来审查、停机和 MEV 风险。',
    definitionEn:
      'The L2 component that receives, orders, and batches user transactions; centralized sequencers introduce censorship, liveness, and MEV considerations.',
    category: 'Layer 2',
  },
  {
    term: 'Optimistic Rollup',
    definition: '默认认为 L2 状态转换正确，并通过挑战期和欺诈证明处理错误状态的 Rollup 方案。',
    definitionEn:
      'A rollup design that assumes state transitions are valid by default and relies on a challenge window and fraud proofs to catch invalid states.',
    category: 'Layer 2',
  },
  {
    term: 'ZK Rollup',
    definition:
      '通过有效性证明向 L1 证明状态转换正确的 Rollup 方案，常用于提高安全性和缩短退出时间。',
    definitionEn:
      'A rollup that submits cryptographic validity proofs to L1 to verify state transitions, enabling faster finality and withdrawals.',
    category: 'Layer 2',
  },
  {
    term: 'Validium',
    definition: '使用有效性证明但把数据放在链下的数据可用性方案，费用低但数据不可用风险更高。',
    definitionEn:
      'A scaling architecture that verifies state transitions with validity proofs on L1 while keeping transaction data off-chain, trading lower fees for external DA trust.',
    category: 'Layer 2',
  },
  {
    term: 'USDS',
    definition: 'Sky/Maker 体系中的稳定币资产，与 DAI 迁移、RWA 收益和治理参数密切相关。',
    definitionEn:
      'The upgraded stablecoin in the Sky (formerly MakerDAO) ecosystem, closely tied to DAI migration, RWA yield, and governance parameters.',
    category: '稳定币',
  },
  {
    term: 'USDe',
    definition:
      'Ethena 的合成美元资产，依赖现货与衍生品对冲等机制维持美元敞口，并不等同于法币储备稳定币。',
    definitionEn:
      'Ethena’s synthetic dollar asset backed by delta-hedged crypto collateral and derivatives positions rather than traditional fiat bank reserves.',
    category: '稳定币',
  },
  {
    term: 'RWA (Real World Assets)',
    definition:
      '真实世界资产上链，例如国债、货币基金、房地产或应收账款，可成为稳定币或 DeFi 的抵押品。',
    definitionEn:
      'Tokenized off-chain assets—such as Treasury bills, money-market funds, real estate, or receivables—used as collateral or yield sources in DeFi.',
    category: '稳定币',
  },
  {
    term: 'MiCA',
    definition: '欧盟加密资产市场监管框架，对稳定币发行方、服务提供商、储备和披露提出统一要求。',
    definitionEn:
      'The EU’s Markets in Crypto-Assets regulation establishing harmonized rules for stablecoin issuers, reserve management, disclosures, and service providers.',
    category: '稳定币',
  },
  {
    term: 'GENIUS Act',
    definition: '美国 2025 年签署的支付稳定币监管法案，为稳定币发行、储备和监督建立联邦框架。',
    definitionEn:
      'U.S. federal legislation enacted in 2025 establishing licensing, reserve backing, and supervisory standards for payment stablecoin issuers.',
    category: '稳定币',
  },
  {
    term: 'MEV',
    definition: '最大可提取价值，指区块生产者或交易排序方通过重排、插入或审查交易获得的额外收益。',
    definitionEn:
      'Maximal Extractable Value—profit captured by block builders or sequencers through reordering, inserting, or censoring transactions.',
    category: '安全',
  },
  {
    term: 'Permit2',
    definition:
      '用于统一代币授权和签名转账的合约系统，能改善体验，但错误签名或无限授权会扩大被盗风险。',
    definitionEn:
      'A unified token approval and signature-transfer contract system that streamlines UX, though signing malicious off-chain permits can expose approved balances.',
    category: '安全',
  },
  {
    term: '私有交易 (Private Transaction)',
    definition:
      '不直接进入公共 mempool 的交易提交方式，可降低抢跑和地址关联风险，但依赖具体中继或节点配置。',
    definitionEn:
      'Submitting transactions directly to private relays or builders instead of the public mempool to mitigate frontrunning and sandwich attacks.',
    category: '安全',
  },
  {
    term: 'Intent',
    definition: '用户表达想达成的目标而非具体执行路径，由求解器或协议寻找最优交易方案。',
    definitionEn:
      'A declarative specification of the outcome a user wants, delegating optimal route discovery and execution to competing solvers.',
    category: '基础概念',
  },
  {
    term: 'Restaking',
    definition:
      '将已质押资产或流动性质押代币再次用于保护其他网络或服务，以换取额外收益并承担额外风险。',
    definitionEn:
      'Reusing staked ETH or liquid staking tokens to secure additional protocols or middleware in exchange for extra rewards and slashing conditions.',
    category: 'DeFi',
  },
  {
    term: 'EIP-4844 (Proto-Danksharding / 原型分片)',
    definition:
      '以太坊 Dencun 升级引入的 Blob 交易方案，为 Rollup 提供成本更低的临时数据可用性空间。',
    definitionEn:
      'Proto-Danksharding introduced in Ethereum’s Dencun upgrade, adding blob-carrying transactions to lower rollup data availability costs.',
    category: 'Layer 2',
  },
  {
    term: '隐身地址 (Stealth Address)',
    definition: '为每次收款生成一次性地址的隐私技术，让外部观察者更难把多笔收款关联到同一接收者。',
    definitionEn:
      'A privacy technique that generates a one-time address per payment so external observers cannot link multiple incoming transfers to the same recipient.',
    category: '安全',
  },
  {
    term: 'Rollup（汇总扩容）',
    definition:
      '把大量交易在链下执行或聚合，再把结果和必要数据提交到 L1 的扩容方案；不同于侧链，它通常继承 L1 的部分安全性。',
    definitionEn:
      'A Layer 2 scaling solution that executes transactions off-chain and posts state roots and data to L1, inheriting L1 security guarantees unlike standalone sidechains.',
    category: 'Layer 2',
  },
  {
    term: '侧链 (Sidechain)',
    definition:
      '与主链并行运行、拥有独立共识和验证者集合的区块链，可扩展应用空间但安全性不直接等同于主链。',
    definitionEn:
      'An independent blockchain running in parallel to L1 with its own consensus and validator set, trading L1 security inheritance for execution capacity.',
    category: 'Layer 2',
  },
  {
    term: '流动性质押代币 (Liquid Staking Token, LST)',
    definition:
      '代表已质押资产及其收益权的可转让代币，例如 stETH 或 rETH；它提升资金效率，也会引入脱锚和罚没风险。',
    definitionEn:
      'A transferable token (such as stETH or rETH) representing staked assets and accrued staking yield, improving capital efficiency while carrying depeg and smart-contract risks.',
    category: 'DeFi',
  },
  {
    term: '空投农场 (Airdrop Farming)',
    definition:
      '为了提高未来空投资格而系统性使用协议、跨链、交易或完成任务的行为，可能带来女巫过滤、成本和安全风险。',
    definitionEn:
      'Systematically interacting with protocols, bridges, or quests to qualify for potential token airdrops, involving gas costs, Sybil filtering, and phishing risks.',
    category: 'DeFi',
  },
  {
    term: '求解器 (Solver)',
    definition:
      '在 Intent 或批量拍卖系统中寻找最优执行路径的参与者，常负责撮合订单、路由流动性和提交结算交易。',
    definitionEn:
      'An off-chain agent in intent-based or batch-auction protocols that competes to find optimal liquidity routes and settle user orders on-chain.',
    category: 'DeFi',
  },
  {
    term: '罚没 (Slashing)',
    definition:
      '权益证明网络对验证者违规、离线或双签等行为扣除质押资产的惩罚机制，用来约束验证者诚实参与。',
    definitionEn:
      'A Proof-of-Stake penalty mechanism that destroys a portion of a validator’s staked funds for provable misbehavior such as double-signing.',
    category: '以太坊',
  },
  {
    term: '跨链桥 (Bridge)',
    definition:
      '连接不同区块链或 L2 的协议，用于转移资产或消息；桥的信任模型差异很大，是常见安全风险点。',
    definitionEn:
      'A protocol connecting distinct blockchains or L2s to transfer assets or messages; bridge trust assumptions vary widely and are frequent security targets.',
    category: 'Layer 2',
  },
  {
    term: '最终性 (Finality)',
    definition:
      '交易或消息达到足够安全、难以被回滚或挑战的状态；跨链场景中 UI 确认不一定等于最终性。',
    definitionEn:
      'The guarantee that a confirmed transaction or state transition cannot be reverted without extraordinary economic cost; UI confirmation does not always equal L1 finality.',
    category: 'Layer 2',
  },
  {
    term: '规范桥 (Canonical Bridge)',
    definition:
      '由 Rollup 或链自身协议维护的官方桥接路径，通常以 L1/L2 核心合约作为信任锚，但仍需关注升级和退出风险。',
    definitionEn:
      'The official protocol-enshrined bridge of an L2 or chain anchored to its core L1 settlement contracts, subject to governance upgrade and withdrawal window rules.',
    category: 'Layer 2',
  },
  {
    term: '跨链消息传递 (Cross-chain Messaging)',
    definition:
      '在不同链或 L2 之间传递任意应用消息的机制，需要明确验证者、Relayer、Endpoint 和防重放设计。',
    definitionEn:
      'Protocols enabling arbitrary contract calls and state proofs across chains, relying on explicit verifier, relayer, endpoint, and replay-protection assumptions.',
    category: 'Layer 2',
  },
  {
    term: '预言机 (Oracle)',
    definition:
      '把链下价格、事件或随机数等外部数据提供给智能合约的系统，解决合约无法直接读取链外信息的问题。',
    definitionEn:
      'Infrastructure that feeds off-chain data such as asset prices, real-world events, or verifiable randomness to on-chain smart contracts.',
    category: '工具',
  },
];

export const GLOSSARY_CATEGORIES = [
  '基础概念',
  '密码学',
  '比特币',
  '以太坊',
  'DeFi',
  'Layer 2',
  '账户抽象',
  '稳定币',
  '安全',
  '工具',
];

export const GLOSSARY_CATEGORY_LABELS = {
  基础概念: { zh: '基础概念', en: 'Fundamentals' },
  密码学: { zh: '密码学', en: 'Cryptography' },
  比特币: { zh: '比特币', en: 'Bitcoin' },
  以太坊: { zh: '以太坊', en: 'Ethereum' },
  DeFi: { zh: 'DeFi', en: 'DeFi' },
  'Layer 2': { zh: 'Layer 2', en: 'Layer 2' },
  账户抽象: { zh: '账户抽象', en: 'Account Abstraction' },
  稳定币: { zh: '稳定币', en: 'Stablecoins' },
  安全: { zh: '安全', en: 'Security' },
  工具: { zh: '工具', en: 'Tools' },
};

export function getGlossaryDefinition(entry, lang = 'zh') {
  if (!entry) {
    return '';
  }
  return lang === 'en' && entry.definitionEn ? entry.definitionEn : entry.definition || '';
}

export function getGlossaryCategoryLabel(category, lang = 'zh') {
  const labels = GLOSSARY_CATEGORY_LABELS[category];
  if (!labels) {
    return category || '';
  }
  return lang === 'en' ? labels.en : labels.zh;
}

export function matchesGlossaryQuery(entry, rawQuery) {
  const query = String(rawQuery || '')
    .toLowerCase()
    .trim();
  if (!query) {
    return true;
  }

  const categoryEn = getGlossaryCategoryLabel(entry.category, 'en').toLowerCase();
  return (
    entry.term.toLowerCase().includes(query) ||
    entry.definition.toLowerCase().includes(query) ||
    (entry.definitionEn || '').toLowerCase().includes(query) ||
    entry.category.toLowerCase().includes(query) ||
    categoryEn.includes(query)
  );
}
