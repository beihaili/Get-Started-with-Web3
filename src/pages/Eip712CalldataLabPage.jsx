import { useMemo, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  FileCode2,
  Fingerprint,
  KeyRound,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import SeoHead from '../components/SeoHead';
import { useClipboard } from '../hooks/useClipboard';
import {
  CALLDATA_BUILDER_PRESETS,
  EIP712_PRESETS,
  MAX_UINT256,
  buildEvmCalldata,
  decodeEvmCalldataAdvanced,
  evaluateEip712,
  parseFunctionSignature,
} from '../utils/evmCalldataEip712';

const CALLDATA_PRESET_IDS = [
  'erc20Transfer',
  'erc20ApproveSafe',
  'erc20ApproveUnlimited',
  'erc20Permit',
  'dynamicBatchTransfer',
  'nftSetApprovalForAll',
];

const EIP712_PRESET_IDS = [
  'permitSafe',
  'permitPhishing',
  'zeroPriceOrderPhishing',
  'canonicalMail',
];

const RISK_STYLES = {
  low: 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
  medium:
    'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800',
  high: 'bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-300 dark:border-red-800',
  critical:
    'bg-rose-200 dark:bg-rose-950/70 text-rose-900 dark:text-rose-200 border-rose-400 dark:border-rose-700',
};

const ROLE_BADGE_STYLES = {
  static: 'bg-sky-100 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300',
  'head-offset': 'bg-purple-100 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300',
  'tail-length': 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300',
  'tail-data': 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300',
  'tail-element': 'bg-teal-100 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300',
  raw: 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
};

function getRoleLabel(t, role) {
  if (role === 'static') return t('eip712CalldataLab.breakdown.roleStatic');
  if (role === 'head-offset') return t('eip712CalldataLab.breakdown.roleHeadOffset');
  if (role === 'tail-length') return t('eip712CalldataLab.breakdown.roleTailLength');
  if (role === 'tail-data') return t('eip712CalldataLab.breakdown.roleTailData');
  if (role === 'tail-element') return t('eip712CalldataLab.breakdown.roleTailElement');
  return t('eip712CalldataLab.breakdown.roleRaw');
}

export default function Eip712CalldataLabPage() {
  const { lang } = useParams();
  const location = useLocation();
  const { t } = useTranslation();
  const { copied, copy } = useClipboard();

  const [activeTab, setActiveTab] = useState('calldata');

  // Calldata state
  const initialCalldataPreset = CALLDATA_BUILDER_PRESETS.erc20ApproveUnlimited;
  const initialBuilt = useMemo(
    () => buildEvmCalldata(initialCalldataPreset),
    [initialCalldataPreset]
  );
  const [calldataPresetId, setCalldataPresetId] = useState('erc20ApproveUnlimited');
  const [signatureInput, setSignatureInput] = useState(initialCalldataPreset.signature);
  const [argInputs, setArgInputs] = useState(initialCalldataPreset.args.map((v) => String(v)));
  const [rawCalldataHex, setRawCalldataHex] = useState(initialBuilt.calldata || '');
  const [decodeSigOverride, setDecodeSigOverride] = useState(initialCalldataPreset.signature);
  const [builderError, setBuilderError] = useState(null);

  // EIP-712 state
  const [eip712PresetId, setEip712PresetId] = useState('permitPhishing');
  const [activeChainId, setActiveChainId] = useState(1);
  const [eip712Json, setEip712Json] = useState(() =>
    JSON.stringify(EIP712_PRESETS.permitPhishing.typedData, null, 2)
  );

  const fromPath =
    typeof location.state?.from === 'string' && location.state.from.startsWith('/')
      ? location.state.from
      : null;

  const parsedSig = useMemo(() => parseFunctionSignature(signatureInput), [signatureInput]);

  const applyCalldataPreset = (id) => {
    const preset = CALLDATA_BUILDER_PRESETS[id];
    if (!preset) return;
    setCalldataPresetId(id);
    setSignatureInput(preset.signature);
    setDecodeSigOverride(preset.signature);
    const stringArgs = preset.args.map((v) => (typeof v === 'boolean' ? String(v) : String(v)));
    setArgInputs(stringArgs);
    const built = buildEvmCalldata({ signature: preset.signature, args: preset.args });
    if (built.ok) {
      setRawCalldataHex(built.calldata);
      setBuilderError(null);
    } else {
      setBuilderError(built.error);
    }
  };

  const rebuildCalldataFromArgs = (nextSig, nextArgs) => {
    const parsed = parseFunctionSignature(nextSig);
    if (!parsed.ok) {
      setBuilderError(parsed.error);
      return;
    }
    const coerced = parsed.params.map((p, idx) => nextArgs[idx] ?? '');
    const built = buildEvmCalldata({ signature: nextSig, args: coerced });
    if (built.ok) {
      setRawCalldataHex(built.calldata);
      setDecodeSigOverride(nextSig);
      setBuilderError(null);
    } else {
      setBuilderError(built.error);
    }
  };

  const handleSignatureChange = (val) => {
    setCalldataPresetId('custom');
    setSignatureInput(val);
    const parsed = parseFunctionSignature(val);
    if (parsed.ok) {
      const nextArgs = parsed.params.map((p, idx) => {
        if (argInputs[idx] !== undefined && argInputs[idx] !== '') return argInputs[idx];
        if (p.type === 'address') return '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045';
        if (p.type === 'bool') return 'true';
        if (p.type.endsWith('[]')) return '[]';
        const fixedBytesMatch = p.type.match(/^bytes(\d+)$/);
        if (fixedBytesMatch) return `0x${'00'.repeat(Number(fixedBytesMatch[1]))}`;
        if (p.type === 'bytes') return '0x';
        return '100';
      });
      setArgInputs(nextArgs);
      rebuildCalldataFromArgs(val, nextArgs);
    } else {
      setBuilderError(parsed.error);
    }
  };

  const handleArgChange = (index, val) => {
    setCalldataPresetId('custom');
    const nextArgs = [...argInputs];
    nextArgs[index] = val;
    setArgInputs(nextArgs);
    rebuildCalldataFromArgs(signatureInput, nextArgs);
  };

  const decodedCalldata = useMemo(
    () => decodeEvmCalldataAdvanced(rawCalldataHex, decodeSigOverride),
    [rawCalldataHex, decodeSigOverride]
  );

  const applyEip712Preset = (id) => {
    const preset = EIP712_PRESETS[id];
    if (!preset) return;
    setEip712PresetId(id);
    setActiveChainId(preset.expectedChainId);
    setEip712Json(JSON.stringify(preset.typedData, null, 2));
  };

  const eip712Evaluation = useMemo(() => {
    try {
      const parsed = JSON.parse(eip712Json);
      return evaluateEip712(parsed, {
        expectedChainId: Number(activeChainId),
        currentTimestamp: 1766700000,
      });
    } catch (error) {
      return { ok: false, error: `Invalid JSON: ${error.message}` };
    }
  }, [eip712Json, activeChainId]);

  const tabs = [
    { id: 'calldata', label: t('eip712CalldataLab.tabs.calldata'), icon: FileCode2 },
    { id: 'eip712', label: t('eip712CalldataLab.tabs.eip712'), icon: KeyRound },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <SeoHead
        title={t('eip712CalldataLab.pageTitle')}
        description={t('eip712CalldataLab.pageDesc')}
        routePath="/labs/eip712-calldata"
        type="webpage"
        lang={lang}
      />

      <PageHeader
        backTo={fromPath || `/${lang}/dashboard`}
        backLabel={fromPath ? t('nav.backToLesson') : t('nav.backToDashboard')}
      />

      <main className="container mx-auto px-4 py-6 sm:py-8 max-w-7xl space-y-5">
        {/* Hero */}
        <section className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            <Fingerprint className="w-3.5 h-3.5" />
            <span>{t('eip712CalldataLab.eyebrow')}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            {t('eip712CalldataLab.heading')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
            {t('eip712CalldataLab.subheading')}
          </p>
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{t('eip712CalldataLab.offlineBadge')}</span>
          </p>
        </section>

        {/* Tab Bar */}
        <div
          role="tablist"
          aria-label={t('eip712CalldataLab.heading')}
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
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-indigo-500/50'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: EVM Calldata Builder & Decoder */}
        {activeTab === 'calldata' && (
          <section
            className="grid grid-cols-1 xl:grid-cols-[0.92fr_1.08fr] gap-5 items-start"
            data-testid="calldata-tab-panel"
          >
            {/* Presets + Builder Card */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 shadow-sm">
              <div className="space-y-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('eip712CalldataLab.calldataPresetsLabel')}
                </span>
                <div className="flex flex-wrap gap-2">
                  {CALLDATA_PRESET_IDS.map((id) => {
                    const active = calldataPresetId === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => applyCalldataPreset(id)}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold border transition-colors ${
                          active
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                        }`}
                      >
                        {t(`eip712CalldataLab.calldataPresets.${id}`)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-4 pt-3 border-t border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-bold text-slate-950 dark:text-white flex items-center gap-2">
                  <Code2 className="w-4 h-4 text-indigo-500" />
                  <span>{t('eip712CalldataLab.builder.title')}</span>
                </h2>

                <label className="block space-y-1">
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {t('eip712CalldataLab.builder.signatureLabel')}
                  </span>
                  <input
                    type="text"
                    spellCheck={false}
                    value={signatureInput}
                    onChange={(e) => handleSignatureChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </label>

                {parsedSig.ok && parsedSig.params.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {parsedSig.params.map((param, idx) => (
                      <div
                        key={`${param.name}-${idx}`}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor={`abi-arg-${idx}`}
                            className="text-xs font-semibold text-slate-800 dark:text-slate-200"
                          >
                            <span className="font-mono text-indigo-600 dark:text-indigo-400 mr-1.5">
                              {param.type}
                            </span>
                            <span>{param.name}</span>
                          </label>
                          {param.type === 'uint256' && (
                            <button
                              type="button"
                              onClick={() => handleArgChange(idx, MAX_UINT256.toString(10))}
                              className="text-[11px] font-semibold px-2 py-0.5 rounded bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 hover:bg-red-200 transition-colors"
                            >
                              {t('eip712CalldataLab.builder.maxUintButton')}
                            </button>
                          )}
                        </div>
                        <input
                          id={`abi-arg-${idx}`}
                          type="text"
                          spellCheck={false}
                          placeholder={t('eip712CalldataLab.builder.argPlaceholder')}
                          value={argInputs[idx] ?? ''}
                          onChange={(e) => handleArgChange(idx, e.target.value)}
                          className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {builderError && (
                  <div
                    data-testid="builder-error"
                    className="rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300"
                  >
                    {builderError}
                  </div>
                )}
              </div>

              {/* Raw Calldata Hex Editor */}
              <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="raw-calldata-hex"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    {t('eip712CalldataLab.builder.rawHexLabel')}
                  </label>
                  <button
                    type="button"
                    onClick={() => copy(rawCalldataHex)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold hover:border-indigo-500 transition-colors"
                  >
                    {copied === rawCalldataHex ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>{t('eip712CalldataLab.builder.copied')}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{t('eip712CalldataLab.builder.copyCalldata')}</span>
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  id="raw-calldata-hex"
                  rows={3}
                  spellCheck={false}
                  value={rawCalldataHex}
                  onChange={(e) => {
                    setCalldataPresetId('custom');
                    setRawCalldataHex(e.target.value);
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none break-all"
                />
                <label className="block space-y-1">
                  <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {t('eip712CalldataLab.builder.decodeSignatureLabel')}
                  </span>
                  <input
                    type="text"
                    spellCheck={false}
                    value={decodeSigOverride}
                    onChange={(e) => setDecodeSigOverride(e.target.value)}
                    placeholder="transfer(address,uint256)"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </label>
              </div>
            </div>

            {/* Decoded Output */}
            <div className="space-y-4">
              {!decodedCalldata.ok ? (
                <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 text-sm text-red-700 dark:text-red-300">
                  {decodedCalldata.error}
                </div>
              ) : (
                <>
                  {/* 4-byte Selector & Keccak Summary */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t('eip712CalldataLab.breakdown.selectorTitle')}
                      </div>
                      <div
                        data-testid="decoded-selector"
                        className="mt-1 font-mono text-lg font-extrabold text-indigo-600 dark:text-indigo-400"
                      >
                        {decodedCalldata.selector}
                      </div>
                      <div className="mt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {decodedCalldata.byteLength} bytes
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t('eip712CalldataLab.risk.title')}
                      </div>
                      <div className="mt-2">
                        <span
                          data-testid="calldata-risk-badge"
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${RISK_STYLES[decodedCalldata.riskLevel]}`}
                        >
                          {decodedCalldata.riskLevel === 'low' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{t(`eip712CalldataLab.risk.${decodedCalldata.riskLevel}`)}</span>
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:col-span-2 shadow-sm">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t('eip712CalldataLab.breakdown.canonicalSigLabel')}
                      </div>
                      <div className="mt-1 font-mono text-sm font-bold text-slate-950 dark:text-white break-all">
                        {decodedCalldata.canonicalSignature || '—'}
                      </div>
                      {decodedCalldata.signatureHash && (
                        <div className="mt-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400 break-all">
                          {t('eip712CalldataLab.breakdown.fullKeccakLabel')}:{' '}
                          <span className="text-indigo-600 dark:text-indigo-400 font-bold">
                            {decodedCalldata.signatureHash.slice(0, 10)}
                          </span>
                          {decodedCalldata.signatureHash.slice(10)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Safety Warnings */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-2.5 shadow-sm">
                    <h2 className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-white">
                      <AlertTriangle className="w-4 h-4 text-amber-500" />
                      <span>{t('eip712CalldataLab.risk.title')}</span>
                    </h2>
                    {decodedCalldata.warnings.length === 0 ? (
                      <p className="text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{t('eip712CalldataLab.risk.noWarnings')}</span>
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {decodedCalldata.warnings.map((w, idx) => (
                          <li
                            key={`${w.code}-${idx}`}
                            className={`rounded-lg border px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${RISK_STYLES[w.severity] || RISK_STYLES.medium}`}
                          >
                            <span className="font-mono font-bold mr-2">[{w.code}]</span>
                            <span>{w.message}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* 32-Byte Word Breakdown (Desktop Table + Mobile Cards) */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3 shadow-sm">
                    <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                      {t('eip712CalldataLab.breakdown.wordBreakdownTitle')} (
                      {decodedCalldata.words.length})
                    </h2>

                    {/* Desktop table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                          <tr>
                            <th className="py-2 pr-3 font-semibold">
                              {t('eip712CalldataLab.breakdown.wordOffset')}
                            </th>
                            <th className="py-2 pr-3 font-semibold">
                              {t('eip712CalldataLab.breakdown.wordRole')}
                            </th>
                            <th className="py-2 pr-3 font-semibold">
                              {t('eip712CalldataLab.breakdown.wordHex')}
                            </th>
                            <th className="py-2 font-semibold">
                              {t('eip712CalldataLab.breakdown.wordValue')}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                          {decodedCalldata.words.map((word) => (
                            <tr key={word.index} data-testid={`abi-word-${word.index}`}>
                              <td className="py-2.5 pr-3 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                [{word.index}] +0x{word.argOffset.toString(16).padStart(2, '0')}
                              </td>
                              <td className="py-2.5 pr-3 whitespace-nowrap">
                                <span
                                  className={`inline-block rounded px-2 py-0.5 font-semibold text-[11px] ${
                                    ROLE_BADGE_STYLES[word.role] || ROLE_BADGE_STYLES.raw
                                  }`}
                                >
                                  {getRoleLabel(t, word.role)}
                                </span>
                              </td>
                              <td className="py-2.5 pr-3 font-mono text-slate-700 dark:text-slate-300 break-all">
                                {word.wordHex}
                              </td>
                              <td className="py-2.5 font-mono text-slate-900 dark:text-white break-all">
                                <span className="text-indigo-600 dark:text-indigo-400 mr-1.5">
                                  {word.paramName}:
                                </span>
                                <span>{word.display}</span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile cards */}
                    <div className="md:hidden space-y-2">
                      {decodedCalldata.words.map((word) => (
                        <div
                          key={word.index}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5 text-xs font-mono"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">
                              [{word.index}] +0x{word.argOffset.toString(16).padStart(2, '0')}
                            </span>
                            <span
                              className={`rounded px-2 py-0.5 font-sans font-semibold text-[11px] ${
                                ROLE_BADGE_STYLES[word.role] || ROLE_BADGE_STYLES.raw
                              }`}
                            >
                              {getRoleLabel(t, word.role)}
                            </span>
                          </div>
                          <div className="break-all text-slate-700 dark:text-slate-300">
                            {word.wordHex}
                          </div>
                          <div className="break-all text-slate-950 dark:text-white">
                            <span className="text-indigo-600 dark:text-indigo-400 mr-1">
                              {word.paramName}:
                            </span>
                            {word.display}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </section>
        )}

        {/* TAB 2: EIP-712 Typed Data & Phishing Guard */}
        {activeTab === 'eip712' && (
          <section
            className="grid grid-cols-1 xl:grid-cols-[0.92fr_1.08fr] gap-5 items-start"
            data-testid="eip712-tab-panel"
          >
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-2">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {t('eip712CalldataLab.eip712PresetsLabel')}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {EIP712_PRESET_IDS.map((id) => {
                      const active = eip712PresetId === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => applyEip712Preset(id)}
                          className={`rounded-md px-3 py-1.5 text-xs font-semibold border transition-colors ${
                            active
                              ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                          }`}
                        >
                          {t(`eip712CalldataLab.eip712Presets.${id}`)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    applyEip712Preset(
                      eip712PresetId === 'custom' ? 'permitPhishing' : eip712PresetId
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:border-indigo-500 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t('eip712CalldataLab.eip712.resetPreset')}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                <label className="block space-y-1">
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {t('eip712CalldataLab.eip712.activeChainLabel')}
                  </span>
                  <select
                    value={activeChainId}
                    onChange={(e) => setActiveChainId(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value={1}>1 (Ethereum Mainnet)</option>
                    <option value={137}>137 (Polygon PoS)</option>
                    <option value={8453}>8453 (Base)</option>
                    <option value={42161}>42161 (Arbitrum One)</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {t('eip712CalldataLab.eip712.jsonEditorLabel')}
                </span>
                <textarea
                  rows={10}
                  spellCheck={false}
                  value={eip712Json}
                  onChange={(e) => {
                    setEip712PresetId('custom');
                    setEip712Json(e.target.value);
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </label>
            </div>

            <div className="space-y-4">
              {!eip712Evaluation.ok ? (
                <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 text-sm text-red-700 dark:text-red-300">
                  {eip712Evaluation.error}
                </div>
              ) : (
                <>
                  {/* Phishing Warnings */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-white">
                        <ShieldAlert className="w-4 h-4 text-rose-500" />
                        <span>{t('eip712CalldataLab.risk.title')}</span>
                      </h2>
                      <span
                        data-testid="eip712-risk-badge"
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${RISK_STYLES[eip712Evaluation.riskLevel]}`}
                      >
                        {t(`eip712CalldataLab.risk.${eip712Evaluation.riskLevel}`)}
                      </span>
                    </div>

                    {eip712Evaluation.warnings.length === 0 ? (
                      <p className="text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{t('eip712CalldataLab.risk.noWarnings')}</span>
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {eip712Evaluation.warnings.map((w, idx) => (
                          <li
                            key={`${w.code}-${idx}`}
                            className={`rounded-lg border px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${RISK_STYLES[w.severity] || RISK_STYLES.medium}`}
                          >
                            <span className="font-mono font-bold mr-2">[{w.code}]</span>
                            <span>{w.message}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* EIP-712 Cryptographic Hashes */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1 shadow-sm">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t('eip712CalldataLab.eip712.domainSeparatorLabel')}
                      </div>
                      <code
                        data-testid="eip712-domain-separator"
                        className="block font-mono text-xs font-bold text-slate-900 dark:text-white break-all"
                      >
                        {eip712Evaluation.domainSeparator}
                      </code>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1 shadow-sm">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t('eip712CalldataLab.eip712.structHashLabel')}
                      </div>
                      <code
                        data-testid="eip712-struct-hash"
                        className="block font-mono text-xs font-bold text-slate-900 dark:text-white break-all"
                      >
                        {eip712Evaluation.structHash}
                      </code>
                    </div>

                    <div className="rounded-xl border border-indigo-300 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 p-4 space-y-1 shadow-sm">
                      <div className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                        {t('eip712CalldataLab.eip712.signingDigestLabel')}
                      </div>
                      <code
                        data-testid="eip712-signing-digest"
                        className="block font-mono text-xs font-extrabold text-indigo-950 dark:text-indigo-100 break-all"
                      >
                        {eip712Evaluation.signingDigest}
                      </code>
                    </div>
                  </div>

                  {/* encodeType + Field Word Breakdown */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 shadow-sm">
                    <div className="space-y-1">
                      <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {t('eip712CalldataLab.eip712.encodeTypeLabel')}
                      </div>
                      <code className="block rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs text-slate-800 dark:text-slate-200 break-all">
                        {eip712Evaluation.encodedMessageType}
                      </code>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {t('eip712CalldataLab.eip712.domainFieldsHeading')}
                        </h3>
                        {eip712Evaluation.domainFields.map((f, idx) => (
                          <div
                            key={`${f.name}-${idx}`}
                            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 font-mono text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-indigo-600 dark:text-indigo-400">
                                {f.name} ({f.type})
                              </span>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                                {f.note}
                              </span>
                            </div>
                            <div className="break-all text-slate-800 dark:text-slate-200">
                              {f.wordHex}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {t('eip712CalldataLab.eip712.messageFieldsHeading')}
                        </h3>
                        {eip712Evaluation.messageFields.map((f, idx) => (
                          <div
                            key={`${f.name}-${idx}`}
                            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 font-mono text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                {f.name} ({f.type})
                              </span>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                                {f.note}
                              </span>
                            </div>
                            <div className="break-all text-slate-800 dark:text-slate-200">
                              {f.wordHex}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </section>
        )}

        {/* Boundary Footer */}
        <section className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-5 space-y-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-amber-950 dark:text-amber-100">
            <AlertTriangle className="w-4 h-4" />
            <span>{t('eip712CalldataLab.boundaryTitle')}</span>
          </h2>
          <p className="text-sm text-amber-900 dark:text-amber-100 leading-relaxed">
            {t('eip712CalldataLab.boundaryKeccak')}
          </p>
          <p className="text-sm text-amber-900 dark:text-amber-100 leading-relaxed">
            {t('eip712CalldataLab.boundaryNoSign')}
          </p>
        </section>
      </main>
    </div>
  );
}
