import { useCallback, useEffect, useRef, useState } from 'react';
import { Upload, RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useUserStore } from '../store/useUserStore';
import {
  isProgressDataEmpty,
  mergeProgress,
  normalizeProgressData,
  parseProgressImportPayload,
  ProgressImportError,
} from '../utils/mergeProgress';

const UNDO_WINDOW_MS = 10000;
const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

function readFileText(file) {
  if (typeof file.text === 'function') {
    return file.text();
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

function countCompletedLessons(progress = {}) {
  return Object.values(progress).filter(Boolean).length;
}

const ProgressImport = () => {
  const { t } = useTranslation();
  const inputRef = useRef(null);
  const mergeButtonRef = useRef(null);
  const undoTimerRef = useRef(null);
  const [errorKey, setErrorKey] = useState(null);
  const [statusKey, setStatusKey] = useState(null);
  const [pendingProgress, setPendingProgress] = useState(null);
  const [currentSnapshot, setCurrentSnapshot] = useState(null);
  const [undoSnapshot, setUndoSnapshot] = useState(null);

  const clearUndo = useCallback(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoSnapshot(null);
  }, []);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) {
        clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  const cancelDialog = useCallback(() => {
    setPendingProgress(null);
    setCurrentSnapshot(null);
    setStatusKey('dashboard.importCanceled');
  }, []);

  useEffect(() => {
    if (!pendingProgress) return;
    mergeButtonRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        cancelDialog();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pendingProgress, cancelDialog]);

  const clearMessages = () => {
    setErrorKey(null);
    setStatusKey(null);
    clearUndo();
  };

  const applyImport = (mode, incoming = pendingProgress, saveUndoSnapshot = false) => {
    if (!incoming) return;

    const currentProgress = normalizeProgressData(useUserStore.getState());
    const nextProgress = mode === 'merge' ? mergeProgress(currentProgress, incoming) : incoming;

    clearUndo();
    useUserStore.setState(nextProgress);
    setPendingProgress(null);
    setCurrentSnapshot(null);
    setStatusKey(mode === 'merge' ? 'dashboard.importMerged' : 'dashboard.imported');

    if (mode === 'replace' && saveUndoSnapshot && !isProgressDataEmpty(currentProgress)) {
      setUndoSnapshot(currentProgress);
      undoTimerRef.current = setTimeout(() => {
        setUndoSnapshot(null);
        undoTimerRef.current = null;
      }, UNDO_WINDOW_MS);
    }
  };

  const handleUndoReplace = () => {
    if (!undoSnapshot) return;
    useUserStore.setState(undoSnapshot);
    clearUndo();
    setStatusKey('dashboard.importUndone');
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    clearMessages();

    try {
      if (typeof file.size === 'number' && file.size > MAX_IMPORT_BYTES) {
        throw new ProgressImportError('invalid-json');
      }
      const text = await readFileText(file);
      if (typeof text === 'string' && text.length > MAX_IMPORT_BYTES) {
        throw new ProgressImportError('invalid-json');
      }
      const parsed = parseProgressImportPayload(JSON.parse(text));
      const currentProgress = normalizeProgressData(useUserStore.getState());

      if (isProgressDataEmpty(currentProgress)) {
        applyImport('replace', parsed, false);
      } else {
        setCurrentSnapshot(currentProgress);
        setPendingProgress(parsed);
      }
    } catch (error) {
      const key =
        error instanceof ProgressImportError && error.code === 'unsupported-version'
          ? 'dashboard.importUnsupportedVersion'
          : 'dashboard.importInvalidJson';
      setPendingProgress(null);
      setCurrentSnapshot(null);
      setErrorKey(key);
    } finally {
      event.target.value = '';
    }
  };

  const currentLessons = currentSnapshot ? countCompletedLessons(currentSnapshot.progress) : 0;
  const currentXp = currentSnapshot?.totalExperience ?? 0;
  const incomingLessons = pendingProgress ? countCompletedLessons(pendingProgress.progress) : 0;
  const incomingXp = pendingProgress?.totalExperience ?? 0;

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <input
        ref={inputRef}
        type="file"
        accept=".json"
        className="sr-only"
        aria-label={t('dashboard.importFileLabel')}
        onChange={handleFileChange}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="inline-flex items-center gap-2 rounded-lg border border-purple-500/30 bg-purple-500/10 px-3 py-2 text-sm font-medium text-purple-700 transition-colors hover:border-purple-500/50 hover:bg-purple-500/15 dark:text-purple-300"
      >
        <Upload className="h-4 w-4" />
        <span>{t('dashboard.importProgress')}</span>
      </button>
      {errorKey && (
        <p className="max-w-xs text-xs text-rose-500 dark:text-rose-300" role="alert">
          {t(errorKey)}
        </p>
      )}
      {statusKey && (
        <div className="flex flex-wrap items-center gap-2" role="status">
          <p className="text-xs text-slate-500 dark:text-slate-400">{t(statusKey)}</p>
          {undoSnapshot && (
            <button
              type="button"
              onClick={handleUndoReplace}
              className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 hover:bg-amber-500/20 dark:text-amber-300 transition-colors"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{t('dashboard.importUndoReplace')}</span>
            </button>
          )}
        </div>
      )}
      {pendingProgress && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="progress-import-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              cancelDialog();
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs px-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <h3
              id="progress-import-title"
              className="text-lg font-bold text-slate-900 dark:text-white"
            >
              {t('dashboard.importDialogTitle')}
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {t('dashboard.importDialogDesc')}
            </p>

            {/* Current vs Incoming Summary */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t('dashboard.importCurrentLabel')}
                </div>
                <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {t('dashboard.importSummary', {
                    lessons: currentLessons,
                    xp: currentXp,
                  })}
                </div>
              </div>
              <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-3">
                <div className="text-xs font-medium text-cyan-600 dark:text-cyan-400">
                  {t('dashboard.importIncomingLabel')}
                </div>
                <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {t('dashboard.importSummary', {
                    lessons: incomingLessons,
                    xp: incomingXp,
                  })}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={cancelDialog}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {t('dashboard.importCancel')}
              </button>
              <button
                type="button"
                onClick={() => applyImport('replace', pendingProgress, true)}
                className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-500/15 dark:text-rose-300"
              >
                {t('dashboard.importReplace')}
              </button>
              <button
                ref={mergeButtonRef}
                type="button"
                onClick={() => applyImport('merge', pendingProgress, false)}
                className="rounded-lg bg-cyan-600 hover:bg-cyan-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors"
              >
                {t('dashboard.importMerge')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProgressImport;
