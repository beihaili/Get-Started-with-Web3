import { useEffect, useMemo, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  Binary,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FastForward,
  Layers,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import SeoHead from '../components/SeoHead';
import {
  BITCOIN_SCRIPT_PRESETS,
  bytesToHex,
  sha256Bytes,
  traceBitcoinScript,
  utf8ToBytes,
} from '../utils/bitcoinScriptVm';

const QUICK_OPCODES = [
  'OP_DUP',
  'OP_SWAP',
  'OP_TOALTSTACK',
  'OP_FROMALTSTACK',
  'OP_ADD',
  'OP_SUB',
  'OP_HASH160',
  'OP_SHA256',
  'OP_IF',
  'OP_ELSE',
  'OP_ENDIF',
  'OP_EQUAL',
  'OP_VERIFY',
];

const PRESET_IDS = ['p2pkh', 'p2shMultisig', 'timelock', 'htlc', 'custom'];

function StackColumn({ title, items, emptyText, emptyBytesText, topTag, itemsCountText, accent }) {
  const reversed = [...items].reverse();
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col min-h-[220px] shadow-sm">
      <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <span className={`w-2.5 h-2.5 rounded-full ${accent}`} />
          <h3 className="text-sm font-bold text-slate-950 dark:text-white">{title}</h3>
        </div>
        <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
          {itemsCountText}
        </span>
      </div>

      {reversed.length === 0 ? (
        <div className="flex-1 flex items-center justify-center rounded-lg border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 text-xs text-slate-500 dark:text-slate-400">
          {emptyText}
        </div>
      ) : (
        <div className="space-y-2 flex-1">
          {reversed.map((item, revIdx) => {
            const stackIdx = items.length - 1 - revIdx;
            const isTop = revIdx === 0;
            return (
              <div
                key={`${stackIdx}-${item.hex}-${revIdx}`}
                data-testid={`stack-item-${stackIdx}`}
                className={`rounded-lg border p-2.5 font-mono text-xs transition-all ${
                  isTop
                    ? 'border-amber-500/70 bg-amber-50/80 dark:bg-amber-950/30 shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-300">
                      [{stackIdx}]
                    </span>
                    {isTop && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500 text-[10px] font-bold text-white">
                        {topTag}
                      </span>
                    )}
                    {item.label && (
                      <span className="px-1.5 py-0.5 rounded bg-cyan-100 dark:bg-cyan-950/60 text-[10px] font-semibold text-cyan-800 dark:text-cyan-300">
                        {item.label}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {item.byteLength}B{item.scriptNum !== null ? ` · int=${item.scriptNum}` : ''}
                  </span>
                </div>
                <div className="break-all text-slate-800 dark:text-slate-200 leading-relaxed">
                  {item.hex ? `0x${item.hex}` : emptyBytesText}
                </div>
                {item.ascii && (
                  <div className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-300 break-all">
                    ASCII: &ldquo;{item.ascii}&rdquo;
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function BitcoinScriptLabPage() {
  const { lang } = useParams();
  const location = useLocation();
  const { t } = useTranslation();

  const [presetId, setPresetId] = useState('p2pkh');
  const [multisigMode, setMultisigMode] = useState('valid'); // 'valid' | 'missingDummy' | 'nonZeroDummy'
  const [timelockMode, setTimelockMode] = useState('cltv'); // 'cltv' | 'csv'
  const [htlcBranch, setHtlcBranch] = useState('claim'); // 'claim' | 'refund'
  const [htlcPreimage, setHtlcPreimage] = useState(BITCOIN_SCRIPT_PRESETS.htlc.secretPreimage);
  const [sigValid, setSigValid] = useState(true);
  const [txLockTime, setTxLockTime] = useState(860010);
  const [txSequence, setTxSequence] = useState(144);
  const [format, setFormat] = useState('asm');
  const [scriptSig, setScriptSig] = useState(BITCOIN_SCRIPT_PRESETS.p2pkh.scriptSig);
  const [scriptPubKey, setScriptPubKey] = useState(BITCOIN_SCRIPT_PRESETS.p2pkh.scriptPubKey);
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const fromPath =
    typeof location.state?.from === 'string' && location.state.from.startsWith('/')
      ? location.state.from
      : null;

  const applyPreset = (nextPresetId, overrides = {}) => {
    setIsPlaying(false);
    setStepIndex(0);
    setPresetId(nextPresetId);
    setFormat('asm');

    if (nextPresetId === 'p2pkh') {
      setSigValid(overrides.sigValid ?? true);
      setScriptSig(BITCOIN_SCRIPT_PRESETS.p2pkh.scriptSig);
      setScriptPubKey(BITCOIN_SCRIPT_PRESETS.p2pkh.scriptPubKey);
    } else if (nextPresetId === 'p2shMultisig') {
      const mMode = overrides.multisigMode ?? 'valid';
      setMultisigMode(mMode);
      setScriptSig(
        mMode === 'missingDummy'
          ? BITCOIN_SCRIPT_PRESETS.p2shMultisig.scriptSigMissingDummy
          : mMode === 'nonZeroDummy'
            ? BITCOIN_SCRIPT_PRESETS.p2shMultisig.scriptSigNonZeroDummy
            : BITCOIN_SCRIPT_PRESETS.p2shMultisig.scriptSig
      );
      setScriptPubKey(BITCOIN_SCRIPT_PRESETS.p2shMultisig.scriptPubKey);
    } else if (nextPresetId === 'timelock') {
      const tlMode = overrides.timelockMode ?? 'cltv';
      setTimelockMode(tlMode);
      if (tlMode === 'cltv') {
        setTxLockTime(850100);
        setScriptSig(BITCOIN_SCRIPT_PRESETS.timelock.cltv.scriptSig);
        setScriptPubKey(BITCOIN_SCRIPT_PRESETS.timelock.cltv.scriptPubKey);
      } else {
        setTxSequence(144);
        setScriptSig(BITCOIN_SCRIPT_PRESETS.timelock.csv.scriptSig);
        setScriptPubKey(BITCOIN_SCRIPT_PRESETS.timelock.csv.scriptPubKey);
      }
    } else if (nextPresetId === 'htlc') {
      const branch = overrides.htlcBranch ?? 'claim';
      const preimage = overrides.htlcPreimage ?? BITCOIN_SCRIPT_PRESETS.htlc.secretPreimage;
      setHtlcBranch(branch);
      setHtlcPreimage(preimage);
      setTxLockTime(860010);
      const safePreimage = preimage.replace(/"/g, '');
      const claimSig = `<3044022011111111111111111111111111111111111111111111111111111111111111110220111111111111111111111111111111111111111111111111111111111111111101> "${safePreimage}" OP_TRUE`;
      setScriptSig(branch === 'claim' ? claimSig : BITCOIN_SCRIPT_PRESETS.htlc.refundScriptSig);
      setScriptPubKey(BITCOIN_SCRIPT_PRESETS.htlc.scriptPubKey);
    } else {
      setScriptSig(BITCOIN_SCRIPT_PRESETS.customAltStack.scriptSig);
      setScriptPubKey(BITCOIN_SCRIPT_PRESETS.customAltStack.scriptPubKey);
    }
  };

  const txContext = useMemo(() => {
    const baseCtx =
      presetId === 'p2pkh'
        ? { ...BITCOIN_SCRIPT_PRESETS.p2pkh.txContext }
        : presetId === 'p2shMultisig'
          ? { ...BITCOIN_SCRIPT_PRESETS.p2shMultisig.txContext }
          : presetId === 'timelock'
            ? timelockMode === 'cltv'
              ? {
                  ...BITCOIN_SCRIPT_PRESETS.timelock.cltv.txContext,
                  lockTime: Number(txLockTime) || 0,
                }
              : {
                  ...BITCOIN_SCRIPT_PRESETS.timelock.csv.txContext,
                  sequence: Number(txSequence) || 0,
                }
            : presetId === 'htlc'
              ? { ...BITCOIN_SCRIPT_PRESETS.htlc.txContext, lockTime: Number(txLockTime) || 0 }
              : {
                  // Keep built-in demo key bindings active in Custom mode while remaining fail-closed for forged signatures
                  keySigPairs: { ...BITCOIN_SCRIPT_PRESETS.p2shMultisig.txContext.keySigPairs },
                };

    if (!sigValid && presetId === 'p2pkh') {
      const sigHex = Object.values(BITCOIN_SCRIPT_PRESETS.p2pkh.txContext.keySigPairs)[0];
      baseCtx.invalidSignatureHexes = new Set([sigHex]);
    }
    return baseCtx;
  }, [presetId, timelockMode, txLockTime, txSequence, sigValid]);

  const trace = useMemo(
    () =>
      traceBitcoinScript({
        scriptSig,
        scriptPubKey,
        format,
        txContext,
      }),
    [scriptSig, scriptPubKey, format, txContext]
  );

  const maxStep = Math.max(0, trace.steps.length - 1);
  const clampedStepIndex = Math.min(stepIndex, maxStep);
  const currentStep = trace.steps[clampedStepIndex] || null;
  const effectivePlaying = isPlaying && clampedStepIndex < maxStep;

  useEffect(() => {
    if (!effectivePlaying) return undefined;
    const timer = window.setTimeout(() => {
      setStepIndex((prev) => {
        const next = Math.min(prev + 1, maxStep);
        if (next >= maxStep) {
          setIsPlaying(false);
        }
        return next;
      });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [effectivePlaying, clampedStepIndex, maxStep]);

  const handleInsertOpcode = (op) => {
    setIsPlaying(false);
    setStepIndex(0);
    setFormat('asm');
    setPresetId('custom');
    setScriptPubKey((prev) => (prev.trim() ? `${prev.trim()} ${op}` : op));
  };

  const handleHtlcPreimageChange = (val) => {
    setHtlcPreimage(val);
    setStepIndex(0);
    const safePreimage = val.replace(/"/g, '');
    setScriptSig(
      `<3044022011111111111111111111111111111111111111111111111111111111111111110220111111111111111111111111111111111111111111111111111111111111111101> "${safePreimage}" OP_TRUE`
    );
  };

  const phaseLabel = (phase) => {
    if (phase === 'init') return t('bitcoinScriptLab.tape.phaseInit');
    if (phase === 'scriptSig') return t('bitcoinScriptLab.tape.phaseScriptSig');
    if (phase === 'scriptPubKey') return t('bitcoinScriptLab.tape.phaseScriptPubKey');
    if (phase === 'p2shTransition') return t('bitcoinScriptLab.tape.phaseP2sh');
    if (phase === 'redeemScript') return t('bitcoinScriptLab.tape.phaseRedeem');
    return phase;
  };

  const phases = useMemo(() => {
    const groups = [];
    for (const tok of trace.tokens) {
      const last = groups[groups.length - 1];
      if (!last || last.phase !== tok.phase) {
        groups.push({ phase: tok.phase, tokens: [tok] });
      } else {
        last.tokens.push(tok);
      }
    }
    return groups;
  }, [trace.tokens]);

  const currentPreimageHash = useMemo(
    () => bytesToHex(sha256Bytes(utf8ToBytes(htlcPreimage))),
    [htlcPreimage]
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <SeoHead
        title={t('bitcoinScriptLab.pageTitle')}
        description={t('bitcoinScriptLab.pageDesc')}
        routePath="/labs/bitcoin-script"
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
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
            <Binary className="w-3.5 h-3.5" />
            <span>{t('bitcoinScriptLab.eyebrow')}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            {t('bitcoinScriptLab.heading')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
            {t('bitcoinScriptLab.subheading')}
          </p>
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{t('bitcoinScriptLab.offlineBadge')}</span>
          </p>
        </section>

        {/* Presets & Scenario Controls */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 shadow-sm">
          <div className="space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('bitcoinScriptLab.presetsLabel')}
            </span>
            <div className="flex flex-wrap gap-2">
              {PRESET_IDS.map((id) => {
                const active = presetId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => applyPreset(id)}
                    className={`rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold border transition-colors ${
                      active
                        ? 'border-amber-500 bg-amber-500 text-white shadow-sm'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:border-amber-400'
                    }`}
                  >
                    {t(`bitcoinScriptLab.presets.${id}`)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Preset-specific scenario toggles */}
          {presetId === 'p2pkh' && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 mr-1">
                {t('bitcoinScriptLab.scenarios.sigValidLabel')}:
              </span>
              <button
                type="button"
                aria-pressed={sigValid}
                onClick={() => applyPreset('p2pkh', { sigValid: true })}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold border ${
                  sigValid
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {t('bitcoinScriptLab.scenarios.sigValid')}
              </button>
              <button
                type="button"
                aria-pressed={!sigValid}
                onClick={() => applyPreset('p2pkh', { sigValid: false })}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold border ${
                  !sigValid
                    ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {t('bitcoinScriptLab.scenarios.sigInvalid')}
              </button>
            </div>
          )}

          {presetId === 'p2shMultisig' && (
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 mr-1">
                  {t('bitcoinScriptLab.scenarios.multisigModeLabel')}:
                </span>
                {[
                  { id: 'valid', key: 'multisigValid' },
                  { id: 'missingDummy', key: 'multisigMissingDummy' },
                  { id: 'nonZeroDummy', key: 'multisigNonZeroDummy' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={multisigMode === opt.id}
                    onClick={() => applyPreset('p2shMultisig', { multisigMode: opt.id })}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold border ${
                      multisigMode === opt.id
                        ? opt.id === 'valid'
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          : 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t(`bitcoinScriptLab.scenarios.${opt.key}`)}
                  </button>
                ))}
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  {t('bitcoinScriptLab.editor.p2shRedeemPreview')}
                </div>
                <code className="text-xs font-mono text-amber-700 dark:text-amber-300 break-all">
                  {BITCOIN_SCRIPT_PRESETS.p2shMultisig.redeemAsm}
                </code>
              </div>
            </div>
          )}

          {presetId === 'timelock' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t('bitcoinScriptLab.scenarios.timelockModeLabel')}:
                </span>
                <button
                  type="button"
                  aria-pressed={timelockMode === 'cltv'}
                  onClick={() => applyPreset('timelock', { timelockMode: 'cltv' })}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold border ${
                    timelockMode === 'cltv'
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t('bitcoinScriptLab.scenarios.timelockCltv')}
                </button>
                <button
                  type="button"
                  aria-pressed={timelockMode === 'csv'}
                  onClick={() => applyPreset('timelock', { timelockMode: 'csv' })}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold border ${
                    timelockMode === 'csv'
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t('bitcoinScriptLab.scenarios.timelockCsv')}
                </button>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span className="shrink-0">
                  {timelockMode === 'cltv'
                    ? t('bitcoinScriptLab.scenarios.txLockTimeLabel')
                    : t('bitcoinScriptLab.scenarios.txSequenceLabel')}
                </span>
                <input
                  type="number"
                  value={timelockMode === 'cltv' ? txLockTime : txSequence}
                  onChange={(e) => {
                    setStepIndex(0);
                    if (timelockMode === 'cltv') setTxLockTime(Number(e.target.value));
                    else setTxSequence(Number(e.target.value));
                  }}
                  className="w-32 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs"
                />
              </label>
            </div>
          )}

          {presetId === 'htlc' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t('bitcoinScriptLab.scenarios.htlcBranchLabel')}:
                </span>
                <button
                  type="button"
                  aria-pressed={htlcBranch === 'claim'}
                  onClick={() => applyPreset('htlc', { htlcBranch: 'claim' })}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold border ${
                    htlcBranch === 'claim'
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t('bitcoinScriptLab.scenarios.htlcClaim')}
                </button>
                <button
                  type="button"
                  aria-pressed={htlcBranch === 'refund'}
                  onClick={() => applyPreset('htlc', { htlcBranch: 'refund' })}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold border ${
                    htlcBranch === 'refund'
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t('bitcoinScriptLab.scenarios.htlcRefund')}
                </button>
              </div>
              {htlcBranch === 'claim' ? (
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <span>{t('bitcoinScriptLab.scenarios.htlcPreimageLabel')}</span>
                  <input
                    type="text"
                    value={htlcPreimage}
                    onChange={(e) => handleHtlcPreimageChange(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs"
                  />
                  <span className="mt-1 block font-mono text-[11px] text-slate-500 dark:text-slate-400 break-all">
                    SHA-256: 0x{currentPreimageHash}
                  </span>
                </label>
              ) : (
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <span className="shrink-0">
                    {t('bitcoinScriptLab.scenarios.txLockTimeLabel')}
                  </span>
                  <input
                    type="number"
                    value={txLockTime}
                    onChange={(e) => {
                      setStepIndex(0);
                      setTxLockTime(Number(e.target.value));
                    }}
                    className="w-32 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs"
                  />
                </label>
              )}
            </div>
          )}
        </section>

        {/* Step Debugger Controls Bar */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setStepIndex(0);
                }}
                disabled={clampedStepIndex === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-amber-500 disabled:opacity-40 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('bitcoinScriptLab.controls.reset')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setStepIndex((prev) => Math.max(0, prev - 1));
                }}
                disabled={clampedStepIndex === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-amber-500 disabled:opacity-40 transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>{t('bitcoinScriptLab.controls.stepBack')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setStepIndex((prev) => Math.min(maxStep, prev + 1));
                }}
                disabled={clampedStepIndex >= maxStep}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 px-3.5 py-2 text-xs font-bold text-white disabled:opacity-40 transition-colors shadow-sm"
              >
                <span>{t('bitcoinScriptLab.controls.stepForward')}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (clampedStepIndex >= maxStep) {
                    setStepIndex(0);
                    setIsPlaying(true);
                  } else {
                    setIsPlaying((prev) => !prev);
                  }
                }}
                disabled={maxStep === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-cyan-500 disabled:opacity-40 transition-colors"
              >
                {effectivePlaying ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                <span>
                  {effectivePlaying
                    ? t('bitcoinScriptLab.controls.pause')
                    : t('bitcoinScriptLab.controls.autoPlay')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setStepIndex(maxStep);
                }}
                disabled={clampedStepIndex >= maxStep}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500 disabled:opacity-40 transition-colors"
              >
                <FastForward className="w-3.5 h-3.5" />
                <span>{t('bitcoinScriptLab.controls.runToEnd')}</span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              <span
                data-testid="step-counter"
                className="font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                {t('bitcoinScriptLab.controls.stepCounter', {
                  current: clampedStepIndex,
                  total: maxStep,
                })}
              </span>
            </div>
          </div>

          {maxStep > 0 && (
            <input
              type="range"
              aria-label={t('bitcoinScriptLab.controls.stepCounter', {
                current: clampedStepIndex,
                total: maxStep,
              })}
              min={0}
              max={maxStep}
              value={clampedStepIndex}
              onChange={(e) => {
                setIsPlaying(false);
                setStepIndex(Number(e.target.value));
              }}
              className="mt-3 w-full accent-amber-500 cursor-pointer"
            />
          )}
        </section>

        {/* Compilation Error OR Two-Column Interactive Debugger Cockpit */}
        {!trace.ok ? (
          <div
            data-testid="compile-error"
            className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5"
          >
            <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold font-mono text-xs mb-0.5">[{trace.error.code}]</div>
              <div>{trace.error.message}</div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-[1.05fr_0.95fr] gap-5 items-start">
            {/* Left Column: Step Verdict + Opcode Tape */}
            <div className="space-y-4">
              {currentStep && (
                <section
                  data-testid="step-explanation-card"
                  className={`rounded-xl border p-4 space-y-2 transition-colors ${
                    currentStep.status === 'valid'
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/30'
                      : currentStep.status === 'failed'
                        ? 'border-red-300 dark:border-red-800 bg-red-50/80 dark:bg-red-950/30'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {currentStep.status === 'valid' ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                      ) : currentStep.status === 'failed' ? (
                        <XCircle className="w-5 h-5 text-red-600 dark:text-red-400" />
                      ) : (
                        <Cpu className="w-5 h-5 text-amber-500" />
                      )}
                      <span className="text-sm font-bold text-slate-950 dark:text-white">
                        {currentStep.status === 'valid'
                          ? t('bitcoinScriptLab.explanation.statusValid')
                          : currentStep.status === 'failed'
                            ? t('bitcoinScriptLab.explanation.statusFailed')
                            : t('bitcoinScriptLab.explanation.statusRunning')}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
                      <span className="px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {phaseLabel(currentStep.phase)}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {t('bitcoinScriptLab.tape.condDepth', {
                          depth: currentStep.condStack.length,
                        })}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {t('bitcoinScriptLab.tape.opCount', { count: currentStep.opCount })}
                      </span>
                    </div>
                  </div>
                  <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                    {currentStep.explanation}
                  </p>
                  {currentStep.error && (
                    <p className="font-mono text-xs text-red-700 dark:text-red-300">
                      {t('bitcoinScriptLab.explanation.errorCode')}: {currentStep.error.code}
                    </p>
                  )}
                </section>
              )}

              {/* Execution Tape with Active Opcode Highlight */}
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-sm">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-amber-500" />
                  <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                    {t('bitcoinScriptLab.tape.title')}
                  </h2>
                </div>

                <div className="space-y-3">
                  {phases.map((group) => (
                    <div key={group.phase} className="space-y-1.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {phaseLabel(group.phase)}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {group.tokens.map((tok) => {
                          const isActive = currentStep?.globalTokenIndex === tok.globalIndex;
                          const matchingStep = trace.steps.find(
                            (s) => s.globalTokenIndex === tok.globalIndex
                          );
                          const wasExecuted =
                            matchingStep && matchingStep.stepIndex <= clampedStepIndex;
                          const isSkipped = matchingStep && !matchingStep.executed;
                          const isFailedHere = isActive && currentStep?.status === 'failed';

                          return (
                            <button
                              key={tok.globalIndex}
                              type="button"
                              data-testid={`tape-token-${tok.globalIndex}`}
                              data-active={isActive ? 'true' : 'false'}
                              onClick={() => {
                                if (matchingStep) {
                                  setIsPlaying(false);
                                  setStepIndex(matchingStep.stepIndex);
                                }
                              }}
                              className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs transition-all text-left max-w-full ${
                                isFailedHere
                                  ? 'border-red-500 bg-red-100 dark:bg-red-950/60 text-red-900 dark:text-red-200 ring-2 ring-red-500/40'
                                  : isActive
                                    ? 'border-amber-500 bg-amber-100 dark:bg-amber-950/60 text-amber-950 dark:text-amber-200 ring-2 ring-amber-500/40 font-bold'
                                    : wasExecuted
                                      ? isSkipped
                                        ? 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-100/60 dark:bg-slate-900 text-slate-400 line-through'
                                        : 'border-emerald-300 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300'
                                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-amber-400'
                              }`}
                            >
                              <span>{tok.op}</span>
                              {isActive && isSkipped && (
                                <span className="ml-1.5 text-[10px] uppercase">
                                  ({t('bitcoinScriptLab.tape.skippedBadge')})
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Right Column: Main Stack + Alt Stack side-by-side */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div data-testid="main-stack-panel">
                <StackColumn
                  title={t('bitcoinScriptLab.stacks.mainTitle')}
                  items={currentStep?.mainStack || []}
                  emptyText={t('bitcoinScriptLab.stacks.empty')}
                  emptyBytesText={t('bitcoinScriptLab.stacks.emptyBytes')}
                  topTag={t('bitcoinScriptLab.stacks.topTag')}
                  itemsCountText={t('bitcoinScriptLab.stacks.itemsCount', {
                    count: currentStep?.mainStack?.length || 0,
                  })}
                  accent="bg-amber-500"
                />
              </div>
              <div data-testid="alt-stack-panel">
                <StackColumn
                  title={t('bitcoinScriptLab.stacks.altTitle')}
                  items={currentStep?.altStack || []}
                  emptyText={t('bitcoinScriptLab.stacks.empty')}
                  emptyBytesText={t('bitcoinScriptLab.stacks.emptyBytes')}
                  topTag={t('bitcoinScriptLab.stacks.topTag')}
                  itemsCountText={t('bitcoinScriptLab.stacks.itemsCount', {
                    count: currentStep?.altStack?.length || 0,
                  })}
                  accent="bg-cyan-500"
                />
              </div>
            </section>
          </div>
        )}

        {/* Editable Script Inputs */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-950 dark:text-white">
              {t('bitcoinScriptLab.editor.title')}
            </h2>
            <div className="flex items-center gap-1.5">
              {['asm', 'hex'].map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  aria-pressed={format === fmt}
                  onClick={() => {
                    setIsPlaying(false);
                    setStepIndex(0);
                    setFormat(fmt);
                    setPresetId('custom');
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold border ${
                    format === fmt
                      ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {fmt === 'asm'
                    ? t('bitcoinScriptLab.editor.formatAsm')
                    : t('bitcoinScriptLab.editor.formatHex')}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {t('bitcoinScriptLab.editor.scriptSigLabel')}
              </span>
              <textarea
                rows={3}
                spellCheck={false}
                value={scriptSig}
                onChange={(e) => {
                  setIsPlaying(false);
                  setStepIndex(0);
                  setPresetId('custom');
                  setScriptSig(e.target.value);
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-amber-500 focus:outline-none break-all"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {t('bitcoinScriptLab.editor.scriptPubKeyLabel')}
              </span>
              <textarea
                rows={3}
                spellCheck={false}
                value={scriptPubKey}
                onChange={(e) => {
                  setIsPlaying(false);
                  setStepIndex(0);
                  setPresetId('custom');
                  setScriptPubKey(e.target.value);
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-amber-500 focus:outline-none break-all"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t('bitcoinScriptLab.editor.quickInsertLabel')}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_OPCODES.map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => handleInsertOpcode(op)}
                  className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-700 dark:text-slate-300 hover:border-amber-500 hover:text-amber-600 dark:hover:text-amber-300 transition-colors"
                >
                  + {op}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Consensus & Scope Boundary */}
        <section className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-5 space-y-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-amber-950 dark:text-amber-100">
            <AlertTriangle className="w-4 h-4" />
            <span>{t('bitcoinScriptLab.boundaryTitle')}</span>
          </h2>
          <p className="text-sm text-amber-900 dark:text-amber-100 leading-relaxed">
            {t('bitcoinScriptLab.boundaryDeterministic')}
          </p>
          <p className="text-sm text-amber-900 dark:text-amber-100 leading-relaxed">
            {t('bitcoinScriptLab.boundarySig')}
          </p>
        </section>
      </main>
    </div>
  );
}
