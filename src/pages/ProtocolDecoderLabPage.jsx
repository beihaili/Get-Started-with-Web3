import { useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Binary,
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
  Fingerprint,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import SeoHead from '../components/SeoHead';
import { useClipboard } from '../hooks/useClipboard';
import {
  decodeBitcoinScript,
  decodeEvmCalldata,
  inspectWeb3Address,
} from '../utils/protocolDecoder';

const CALLDATA_PRESETS = [
  {
    id: 'erc20Transfer',
    value:
      '0xa9059cbb000000000000000000000000d8da6bf26964af9d7eed9e03e53415d37aa960450000000000000000000000000000000000000000000000000000000005f5e100',
  },
  {
    id: 'unlimitedApprove',
    value:
      '0x095ea7b30000000000000000000000001111111254fb6c44bac0bed2854e76f90643097dffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
  },
  {
    id: 'nftApproveAll',
    value:
      '0xa22cb4650000000000000000000000001e0049783f008a0085193e00003d00cd54003c710000000000000000000000000000000000000000000000000000000000000001',
  },
  {
    id: 'unknownSelector',
    value: '0xdeadbeef000000000000000000000000000000000000000000000000000000000000002a',
  },
];

const SCRIPT_PRESETS = [
  {
    id: 'genesisCoinbase',
    value:
      '04ffff001d0104455468652054696d65732030332f4a616e2f32303039204368616e63656c6c6f72206f6e206272696e6b206f66207365636f6e64206261696c6f757420666f722062616e6b73',
  },
  {
    id: 'p2pkh',
    value: '76a91489abcdefabbaabbaabbaabbaabbaabbaabbaabba88ac',
  },
  {
    id: 'p2wpkh',
    value: '0014751e76e8199196d454941c45d1b3a323f1433bd6',
  },
  {
    id: 'p2tr',
    value: '5120a60869f0dbcf1dc659c9cecbaf8050135ea9e8cdc487053f1dc6880949dc684c',
  },
  {
    id: 'opReturn',
    value: '6a0d48656c6c6f20426974636f696e',
  },
];

const ADDRESS_PRESETS = [
  {
    id: 'btcTaproot',
    value: 'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0',
  },
  {
    id: 'btcSegwit',
    value: 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4',
  },
  {
    id: 'btcLegacy',
    value: '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa',
  },
  {
    id: 'evmChecksum',
    value: '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045',
  },
  {
    id: 'evmZero',
    value: '0x0000000000000000000000000000000000000000',
  },
];

const RISK_STYLES = {
  low: 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
  medium:
    'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800',
  high: 'bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-300 dark:border-red-800',
};

export default function ProtocolDecoderLabPage() {
  const { lang } = useParams();
  const location = useLocation();
  const { t } = useTranslation();
  const { copied, copy } = useClipboard();

  const [activeTab, setActiveTab] = useState('calldata');
  const [calldataInput, setCalldataInput] = useState(CALLDATA_PRESETS[1].value);
  const [scriptInput, setScriptInput] = useState(SCRIPT_PRESETS[0].value);
  const [addressInput, setAddressInput] = useState(ADDRESS_PRESETS[0].value);

  const fromPath =
    typeof location.state?.from === 'string' && location.state.from.startsWith('/')
      ? location.state.from
      : null;

  const calldataResult = useMemo(() => decodeEvmCalldata(calldataInput), [calldataInput]);
  const scriptResult = useMemo(() => decodeBitcoinScript(scriptInput), [scriptInput]);
  const addressResult = useMemo(() => inspectWeb3Address(addressInput), [addressInput]);

  const tabs = [
    { id: 'calldata', label: t('protocolDecoderLab.tabs.calldata'), icon: FileCode2 },
    { id: 'script', label: t('protocolDecoderLab.tabs.script'), icon: Binary },
    { id: 'address', label: t('protocolDecoderLab.tabs.address'), icon: Fingerprint },
  ];

  const currentPresets =
    activeTab === 'calldata'
      ? CALLDATA_PRESETS
      : activeTab === 'script'
        ? SCRIPT_PRESETS
        : ADDRESS_PRESETS;

  const currentValue =
    activeTab === 'calldata' ? calldataInput : activeTab === 'script' ? scriptInput : addressInput;

  const handleInputChange = (val) => {
    if (activeTab === 'calldata') setCalldataInput(val);
    else if (activeTab === 'script') setScriptInput(val);
    else setAddressInput(val);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <SeoHead
        title={t('protocolDecoderLab.pageTitle')}
        description={t('protocolDecoderLab.pageDesc')}
        routePath="/labs/protocol-decoder"
        type="webpage"
        lang={lang}
      />

      <PageHeader
        backTo={fromPath || `/${lang}/dashboard`}
        backLabel={fromPath ? t('nav.backToLesson') : t('nav.backToDashboard')}
      />

      <main className="container mx-auto px-4 py-8 sm:py-10 max-w-5xl space-y-6">
        {/* Hero */}
        <section className="space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <Terminal className="w-3.5 h-3.5" />
            <span>{t('protocolDecoderLab.eyebrow')}</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            {t('protocolDecoderLab.heading')}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
            {t('protocolDecoderLab.subheading')}
          </p>
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{t('protocolDecoderLab.offlineBadge')}</span>
          </p>
        </section>

        {/* Tab Bar */}
        <div
          role="tablist"
          aria-label={t('protocolDecoderLab.heading')}
          className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3"
        >
          {tabs.map(({ id, label, icon: Icon }) => {
            const selected = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
                  selected
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Presets + Input Card */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
          <div className="space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('protocolDecoderLab.presetsLabel')}
            </span>
            <div className="flex flex-wrap gap-2">
              {currentPresets.map((preset) => {
                const isActive = currentValue.trim() === preset.value;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleInputChange(preset.value)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold border transition-colors ${
                      isActive
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:border-emerald-400'
                    }`}
                  >
                    {t(`protocolDecoderLab.presets.${preset.id}`)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="protocol-decoder-input"
              className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
            >
              {t(`protocolDecoderLab.inputLabel.${activeTab}`)}
            </label>
            <textarea
              id="protocol-decoder-input"
              rows={activeTab === 'address' ? 2 : 3}
              value={currentValue}
              onChange={(e) => handleInputChange(e.target.value)}
              spellCheck={false}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 break-all"
            />
          </div>
        </section>

        {/* Tab 1 Output: EVM Calldata */}
        {activeTab === 'calldata' && (
          <section className="space-y-4" data-testid="calldata-output">
            {!calldataResult.ok ? (
              <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 text-sm text-red-700 dark:text-red-300">
                {calldataResult.error}
              </div>
            ) : (
              <>
                {/* Top Summary Metrics */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {t('protocolDecoderLab.labels.selector')}
                    </div>
                    <div className="mt-1 font-mono text-sm font-bold text-slate-950 dark:text-white">
                      {calldataResult.selector}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:col-span-2">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {t('protocolDecoderLab.labels.signature')}
                    </div>
                    <div className="mt-1 font-mono text-sm font-bold text-slate-950 dark:text-white break-all">
                      {calldataResult.recognized
                        ? calldataResult.signature
                        : t('protocolDecoderLab.labels.unrecognized')}
                    </div>
                    {calldataResult.standard && (
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {t('protocolDecoderLab.labels.standard')}: {calldataResult.standard}
                      </div>
                    )}
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {t('protocolDecoderLab.labels.riskLevel')}
                    </div>
                    <div className="mt-1.5">
                      <span
                        data-testid="calldata-risk-badge"
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${RISK_STYLES[calldataResult.riskLevel]}`}
                      >
                        {calldataResult.riskLevel === 'low' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <ShieldAlert className="w-3.5 h-3.5" />
                        )}
                        {t(`protocolDecoderLab.risk.${calldataResult.riskLevel}`)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Security Findings */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-white">
                    <AlertTriangle className="w-4 h-4 text-amber-500" />
                    <span>{t('protocolDecoderLab.labels.warnings')}</span>
                  </h2>
                  {calldataResult.warnings.length === 0 ? (
                    <p className="text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{t('protocolDecoderLab.labels.noWarnings')}</span>
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {calldataResult.warnings.map((w, idx) => (
                        <li
                          key={`${w.code}-${idx}`}
                          className={`rounded-lg border px-3.5 py-2.5 text-sm leading-relaxed ${RISK_STYLES[w.severity] || RISK_STYLES.medium}`}
                        >
                          <span className="font-mono text-xs font-bold mr-2">[{w.code}]</span>
                          <span>{w.message}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Decoded Parameters */}
                {calldataResult.params.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                    <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                      {t('protocolDecoderLab.labels.parameters')}
                    </h2>
                    <div className="space-y-2">
                      {calldataResult.params.map((param) => (
                        <div
                          key={param.name}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                        >
                          <div>
                            <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                              {param.type}
                            </span>{' '}
                            <span className="font-semibold text-sm text-slate-900 dark:text-white">
                              {param.name}
                            </span>
                            {param.label && (
                              <span className="ml-2 inline-block rounded bg-red-100 dark:bg-red-950/60 px-2 py-0.5 text-[11px] font-bold text-red-700 dark:text-red-300">
                                {param.label}
                              </span>
                            )}
                          </div>
                          <code className="font-mono text-xs text-slate-700 dark:text-slate-300 break-all">
                            {String(param.value)}
                          </code>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Raw 32-byte ABI Words */}
                {calldataResult.rawWords.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
                    <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                      {t('protocolDecoderLab.labels.rawWords')} ({calldataResult.rawWords.length})
                    </h2>
                    <div className="space-y-1.5">
                      {calldataResult.rawWords.map((word, index) => (
                        <div
                          key={`${index}-${word}`}
                          className="font-mono text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-3 py-1.5 break-all text-slate-700 dark:text-slate-300"
                        >
                          <span className="text-slate-400 mr-2">[{index}]</span>
                          {word}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* Tab 2 Output: Bitcoin Script */}
        {activeTab === 'script' && (
          <section className="space-y-4" data-testid="script-output">
            {!scriptResult.ok ? (
              <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 text-sm text-red-700 dark:text-red-300">
                {scriptResult.error}
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t('protocolDecoderLab.labels.scriptType')}
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <span
                          data-testid="script-type-badge"
                          className="rounded-md bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 px-2.5 py-0.5 font-mono text-sm font-bold text-amber-800 dark:text-amber-300"
                        >
                          {scriptResult.scriptType}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {scriptResult.byteLength} bytes
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copy(scriptResult.asm)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:border-emerald-500 transition-colors"
                    >
                      {copied === scriptResult.asm ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          <span>{t('protocolDecoderLab.labels.copied')}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>{t('protocolDecoderLab.labels.copy')} ASM</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {scriptResult.summary}
                  </p>

                  {/* ASM */}
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {t('protocolDecoderLab.labels.asm')}
                    </div>
                    <code className="block rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs text-slate-800 dark:text-slate-200 break-all leading-relaxed">
                      {scriptResult.asm}
                    </code>
                  </div>
                </div>

                {/* Extracted ASCII */}
                {scriptResult.extractedAscii.length > 0 && (
                  <div className="rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-1.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                      {t('protocolDecoderLab.labels.asciiPayload')}
                    </div>
                    {scriptResult.extractedAscii.map((msg, idx) => (
                      <p
                        key={`${idx}-${msg}`}
                        data-testid="script-ascii-payload"
                        className="font-mono text-sm font-semibold text-amber-950 dark:text-amber-100 break-all"
                      >
                        &ldquo;{msg}&rdquo;
                      </p>
                    ))}
                  </div>
                )}

                {/* Token Breakdown */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                    {t('protocolDecoderLab.labels.tokens')} ({scriptResult.tokens.length})
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {scriptResult.tokens.map((token, idx) => (
                      <div
                        key={`${idx}-${token.op}`}
                        className={`rounded-lg border px-3 py-2 text-xs font-mono ${
                          token.kind === 'opcode'
                            ? 'border-cyan-300 dark:border-cyan-800 bg-cyan-50 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-200'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 max-w-full'
                        }`}
                      >
                        <div className="font-bold">
                          {token.op}
                          {token.opcodeHex ? ` (${token.opcodeHex})` : ` (${token.byteLength}B)`}
                        </div>
                        {token.hex && (
                          <div className="mt-1 text-[11px] opacity-80 break-all">{token.hex}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </section>
        )}

        {/* Tab 3 Output: Multi-Chain Address Inspector */}
        {activeTab === 'address' && (
          <section className="space-y-4" data-testid="address-output">
            {!addressResult.ok ? (
              <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 text-sm text-red-700 dark:text-red-300">
                {addressResult.error}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    data-testid="address-validity-badge"
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                      addressResult.valid ? RISK_STYLES.low : RISK_STYLES.high
                    }`}
                  >
                    {addressResult.valid ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <ShieldAlert className="w-3.5 h-3.5" />
                    )}
                    {addressResult.valid
                      ? t('protocolDecoderLab.labels.addressValid')
                      : t('protocolDecoderLab.labels.addressInvalid')}
                  </span>
                  <span className="font-mono text-sm font-bold text-slate-950 dark:text-white">
                    {addressResult.addressType}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {t('protocolDecoderLab.labels.ecosystem')}
                    </div>
                    <div className="mt-1 font-mono text-sm font-semibold uppercase">
                      {addressResult.ecosystem}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {t('protocolDecoderLab.labels.network')}
                    </div>
                    <div className="mt-1 font-mono text-sm font-semibold">
                      {addressResult.network}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {t('protocolDecoderLab.labels.checksum')}
                    </div>
                    <div className="mt-1 font-mono text-sm font-semibold">
                      {addressResult.encoding
                        ? `${addressResult.encoding}${addressResult.checksumVerified ? ' ✓' : ''}`
                        : addressResult.checksumFormat || '—'}
                    </div>
                  </div>
                </div>

                {addressResult.witnessProgramHex && (
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {t('protocolDecoderLab.labels.witnessProgram')} (v
                      {addressResult.witnessVersion})
                    </div>
                    <code className="block rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs break-all">
                      {addressResult.witnessProgramHex}
                    </code>
                  </div>
                )}

                {addressResult.warnings?.length > 0 && (
                  <ul className="space-y-2">
                    {addressResult.warnings.map((warning) => (
                      <li
                        key={warning}
                        className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-sm text-amber-900 dark:text-amber-200"
                      >
                        {warning}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        )}

        {/* Offline & MCP 2.0 Parity Footer */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-sm text-slate-600 dark:text-slate-300">
          <h2 className="font-bold text-slate-950 dark:text-white">
            {t('protocolDecoderLab.boundaryTitle')}
          </h2>
          <p>{t('protocolDecoderLab.boundaryOffline')}</p>
          <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
            {t('protocolDecoderLab.boundaryMcp')}
          </p>
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('protocolDecoderLab.flagshipTitle')}
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to={`/${lang}/labs/bitcoin-script`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:border-amber-500 transition-colors"
              >
                <Binary className="w-3.5 h-3.5" />
                <span>{t('protocolDecoderLab.flagshipBitcoinScriptCta')}</span>
              </Link>
              <Link
                to={`/${lang}/labs/eip712-calldata`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 px-3 py-1.5 text-xs font-semibold text-indigo-800 dark:text-indigo-300 hover:border-indigo-500 transition-colors"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                <span>{t('protocolDecoderLab.flagshipEip712Cta')}</span>
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
