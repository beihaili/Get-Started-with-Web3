import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BrainCircuit, X, Send, Loader2, KeyRound, ExternalLink } from 'lucide-react';
import { callGemini } from '../../utils/geminiApi';
import { useAppStore } from '../../store/useAppStore';

/**
 * AI助教组件
 * 支持浏览器本地保存 Gemini API Key 或读取环境变量 VITE_GEMINI_API_KEY
 */
const AiTutor = ({ lessonContext = '' }) => {
  const { t } = useTranslation();
  const geminiApiKey = useAppStore((s) => s.geminiApiKey);
  const setGeminiApiKey = useAppStore((s) => s.setGeminiApiKey);
  const clearGeminiApiKey = useAppStore((s) => s.clearGeminiApiKey);

  const [isOpen, setIsOpen] = useState(false);
  const [showKeySettings, setShowKeySettings] = useState(false);
  const [keyDraft, setKeyDraft] = useState('');
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const chatInputRef = useRef(null);
  const keyInputRef = useRef(null);
  const messagesContainerRef = useRef(null);

  const envApiKey =
    (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_GEMINI_API_KEY : '') || '';
  const hasApiKey = Boolean(geminiApiKey || String(envApiKey).trim());
  const showingKeySetup = !hasApiKey || showKeySettings;

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const focusTimer = window.setTimeout(() => {
      if (showingKeySetup) {
        keyInputRef.current?.focus();
      } else {
        chatInputRef.current?.focus();
      }
    }, 0);

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        setShowKeySettings(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, showingKeySetup]);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages, isLoading]);

  const handleSaveKey = (event) => {
    event.preventDefault();
    const trimmed = keyDraft.trim();
    if (!trimmed) {
      return;
    }

    setGeminiApiKey(trimmed);
    setKeyDraft('');
    setShowKeySettings(false);
  };

  const handleClearKey = () => {
    clearGeminiApiKey();
    setKeyDraft('');
    setShowKeySettings(false);
  };

  const sendMessage = async () => {
    const question = inputValue.trim();
    if (!question || isLoading || !hasApiKey) {
      return;
    }

    const userMessage = { role: 'user', content: question };
    setMessages((prev) => [...prev, userMessage]);
    setInputValue('');
    setIsLoading(true);

    try {
      const contextSlice = lessonContext.slice(0, 1500);
      const prompt = t('ai.promptTemplate', { question, context: contextSlice });
      const systemInstruction = t('ai.systemInstruction');

      const response = await callGemini(prompt, systemInstruction, false, {
        apiKey: geminiApiKey || undefined,
      });

      const assistantMessage = { role: 'assistant', content: response };
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (error) {
      const detail = error?.code === 'MISSING_API_KEY' ? t('ai.apiKeyAlert') : error.message;
      const errorMessage = {
        role: 'assistant',
        content: `${t('ai.errorPrefix')}${detail}`,
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) {
    return (
      <div className="fixed bottom-6 right-6 z-50">
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label={t('ai.title')}
          title={t('ai.title')}
          className="bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white p-4 rounded-full shadow-2xl shadow-purple-500/20 transition-all transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-purple-400 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-slate-950"
        >
          <BrainCircuit className="w-6 h-6" />
        </button>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-label={t('ai.title')}
      className="fixed bottom-6 right-6 z-50 w-80 sm:w-96 max-w-[calc(100vw-3rem)] max-h-[28rem] flex flex-col bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-slate-700/50 rounded-2xl shadow-2xl shadow-slate-900/15 dark:shadow-cyan-500/10"
    >
      <div className="p-4 border-b border-slate-200 dark:border-slate-700/50 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BrainCircuit className="w-5 h-5 text-purple-600 dark:text-purple-400" />
          <h3 className="font-bold text-slate-900 dark:text-white">{t('ai.title')}</h3>
        </div>
        <div className="flex items-center gap-1">
          {Boolean(geminiApiKey) && (
            <button
              type="button"
              onClick={() => setShowKeySettings((prev) => !prev)}
              aria-label={t('ai.manageKey')}
              title={t('ai.manageKey')}
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <KeyRound className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              setShowKeySettings(false);
            }}
            aria-label={t('ai.close')}
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showingKeySetup ? (
        <div className="p-4 space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-slate-50 dark:bg-slate-800/60 p-4 space-y-3">
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {t('ai.setupKeyHint')}
            </p>
            {Boolean(geminiApiKey) && (
              <p className="text-xs text-green-700 dark:text-green-400">{t('ai.keySavedStatus')}</p>
            )}
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 dark:text-cyan-400 hover:text-cyan-600 dark:hover:text-cyan-300 underline underline-offset-2"
            >
              <span>{t('ai.getApiKeyLink')}</span>
              <ExternalLink className="w-3 h-3" />
            </a>

            <form onSubmit={handleSaveKey} className="space-y-3 pt-1">
              <input
                ref={keyInputRef}
                type="password"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder={t('ai.apiKeyPlaceholder')}
                aria-label={t('ai.apiKeyPlaceholder')}
                autoComplete="off"
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
              />
              <button
                type="submit"
                disabled={!keyDraft.trim()}
                className="w-full bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 dark:disabled:text-slate-400 disabled:cursor-not-allowed text-white font-medium text-sm py-2 px-4 rounded-lg transition-colors"
              >
                {t('ai.saveKey')}
              </button>
            </form>

            {Boolean(geminiApiKey) && (
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-700/60">
                <button
                  type="button"
                  onClick={handleClearKey}
                  className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 transition-colors"
                >
                  {t('ai.clearKey')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowKeySettings(false)}
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  {t('ai.backToChat')}
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          <div ref={messagesContainerRef} className="h-64 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 && (
              <div className="text-slate-500 dark:text-slate-400 text-sm text-center py-8">
                {t('ai.greeting')}
              </div>
            )}

            {messages.map((message, index) => (
              <div
                key={index}
                className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] p-3 rounded-lg text-sm whitespace-pre-wrap break-words ${
                    message.role === 'user'
                      ? 'bg-cyan-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {message.content}
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex justify-start">
                <div className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 p-3 rounded-lg text-sm flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t('ai.thinking')}
                </div>
              </div>
            )}
          </div>

          <div className="p-4 border-t border-slate-200 dark:border-slate-700/50">
            <div className="flex gap-2">
              <input
                ref={chatInputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent?.isComposing && !isLoading) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder={t('ai.placeholder')}
                className="flex-1 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-200 placeholder:text-slate-400 text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20"
              />
              <button
                type="button"
                onClick={sendMessage}
                disabled={!inputValue.trim() || isLoading}
                aria-label={t('ai.sendMessage')}
                className="bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-300 dark:disabled:bg-slate-600 disabled:text-slate-500 dark:disabled:text-slate-400 disabled:cursor-not-allowed text-white p-2 rounded-lg transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default AiTutor;
