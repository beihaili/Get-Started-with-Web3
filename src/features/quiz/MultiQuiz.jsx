import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BrainCircuit, CheckCircle, X } from 'lucide-react';
import { QUIZ_BANK } from './quizData';

const INITIAL_SESSION = {
  lessonId: null,
  quizState: 'idle', // idle, active, completed
  currentQuestion: 0,
  answers: [],
  selectedAnswer: null,
  showFeedback: false,
  score: 0,
  focusedAnswer: 0,
};

function getLocalizedQuestion(question, language) {
  const lang = language?.split('-')[0];
  const localized = question.translations?.[lang];

  if (!localized) {
    return question;
  }

  return {
    ...question,
    question: localized.question || question.question,
    options:
      Array.isArray(localized.options) && localized.options.length === question.options.length
        ? localized.options
        : question.options,
    explanation: localized.explanation || question.explanation,
  };
}

/**
 * 全对通关测验系统
 * 切换课程时自动重置状态；全部答对后自动触发一次 onPass 回调标记本课完成。
 */
const MultiQuiz = ({ lessonId, onPass, onNextLesson = null }) => {
  const { t, i18n } = useTranslation();
  const [session, setSession] = useState(() => ({ ...INITIAL_SESSION, lessonId }));
  const optionRefs = useRef([]);
  const passedLessonRef = useRef(null);

  const currentQuiz = QUIZ_BANK[lessonId] || QUIZ_BANK['default'];
  const activeSession = session.lessonId === lessonId ? session : { ...INITIAL_SESSION, lessonId };
  const {
    quizState,
    currentQuestion,
    answers,
    selectedAnswer,
    showFeedback,
    score,
    focusedAnswer,
  } = activeSession;

  const updateSession = (updater) => {
    setSession((prev) => {
      const base = prev.lessonId === lessonId ? prev : { ...INITIAL_SESSION, lessonId };
      return typeof updater === 'function' ? updater(base) : { ...base, ...updater };
    });
  };

  const startQuiz = () => {
    passedLessonRef.current = null;
    setSession({
      ...INITIAL_SESSION,
      lessonId,
      quizState: 'active',
    });
  };

  const selectAnswer = (answerIndex) => {
    updateSession({
      selectedAnswer: answerIndex,
      focusedAnswer: answerIndex,
    });
  };

  const focusAnswer = (answerIndex) => {
    updateSession({ focusedAnswer: answerIndex });
    requestAnimationFrame(() => {
      optionRefs.current[answerIndex]?.focus();
    });
  };

  const handleOptionKeyDown = (event) => {
    const lastIndex = currentQuiz[currentQuestion].options.length - 1;

    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      event.preventDefault();
      focusAnswer(focusedAnswer === lastIndex ? 0 : focusedAnswer + 1);
      return;
    }

    if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      event.preventDefault();
      focusAnswer(focusedAnswer === 0 ? lastIndex : focusedAnswer - 1);
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      selectAnswer(focusedAnswer);
    }
  };

  const submitAnswer = () => {
    const isCorrect = selectedAnswer === currentQuiz[currentQuestion].correctAnswer;
    const newAnswers = [...answers];
    newAnswers[currentQuestion] = {
      selected: selectedAnswer,
      correct: isCorrect,
    };

    updateSession((prev) => ({
      ...prev,
      answers: newAnswers,
      score: isCorrect ? prev.score + 1 : prev.score,
      showFeedback: true,
    }));
  };

  const nextQuestion = () => {
    if (currentQuestion < currentQuiz.length - 1) {
      updateSession((prev) => ({
        ...prev,
        currentQuestion: prev.currentQuestion + 1,
        selectedAnswer: null,
        focusedAnswer: 0,
        showFeedback: false,
      }));
    } else {
      // 测验结束，全部答对时自动标记完成（仅触发一次）
      updateSession({ quizState: 'completed' });
      if (
        currentQuiz.length > 0 &&
        score === currentQuiz.length &&
        passedLessonRef.current !== lessonId
      ) {
        passedLessonRef.current = lessonId;
        onPass?.(score, currentQuiz.length);
      }
    }
  };

  const resetQuiz = () => {
    passedLessonRef.current = null;
    setSession({ ...INITIAL_SESSION, lessonId });
  };

  // 检查是否全对
  const isPerfectScore = currentQuiz.length > 0 && score === currentQuiz.length;

  if (quizState === 'idle') {
    return (
      <div className="space-y-4">
        <div className="bg-slate-100/80 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-6 text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <BrainCircuit className="w-6 h-6 text-purple-600 dark:text-purple-400" />
            <h4 className="text-slate-900 dark:text-white font-bold">{t('quiz.title')}</h4>
          </div>
          <p
            className="text-slate-600 dark:text-slate-300 mb-6 [&_strong]:text-slate-900 dark:[&_strong]:text-white"
            dangerouslySetInnerHTML={{
              __html: t('quiz.description', { count: currentQuiz.length }),
            }}
          />
          <button
            type="button"
            onClick={startQuiz}
            className="bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white font-bold py-3 px-8 rounded-lg transition-all transform hover:scale-105 shadow-lg shadow-purple-500/20"
          >
            {t('quiz.startChallenge')}
          </button>
        </div>
      </div>
    );
  }

  if (quizState === 'active') {
    const currentQ = getLocalizedQuestion(currentQuiz[currentQuestion], i18n.language);

    return (
      <div className="space-y-6">
        <div className="bg-slate-100/80 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-6">
          {/* 进度条与退出按钮 */}
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <span className="text-sm text-slate-600 dark:text-slate-400">
              {t('quiz.questionProgress', {
                current: currentQuestion + 1,
                total: currentQuiz.length,
              })}
            </span>
            <div className="flex items-center gap-3">
              <span className="text-sm text-cyan-700 dark:text-cyan-400 font-mono font-medium">
                {t('quiz.score', { score, total: currentQuiz.length })}
              </span>
              <button
                type="button"
                onClick={resetQuiz}
                className="text-xs px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                {t('quiz.exitQuiz')}
              </button>
            </div>
          </div>

          <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded-full mb-6 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-500 ease-out"
              style={{ width: `${((currentQuestion + 1) / currentQuiz.length) * 100}%` }}
            />
          </div>

          {!showFeedback ? (
            <>
              <h5 className="text-lg font-semibold text-slate-900 dark:text-white mb-6">
                {currentQ.question}
              </h5>

              <div
                className="space-y-3 mb-6"
                role="radiogroup"
                aria-label={t('quiz.selectAnswer')}
                onKeyDown={handleOptionKeyDown}
              >
                {currentQ.options.map((option, index) => (
                  <button
                    key={index}
                    type="button"
                    ref={(el) => {
                      optionRefs.current[index] = el;
                    }}
                    role="radio"
                    aria-checked={selectedAnswer === index}
                    tabIndex={focusedAnswer === index ? 0 : -1}
                    onFocus={() => updateSession({ focusedAnswer: index })}
                    onClick={() => selectAnswer(index)}
                    className={`w-full text-left p-4 rounded-lg border transition-all ${
                      selectedAnswer === index
                        ? 'border-cyan-600 dark:border-cyan-500 bg-cyan-50 dark:bg-cyan-500/20 text-cyan-950 dark:text-cyan-200 shadow-sm dark:shadow-lg dark:shadow-cyan-500/10'
                        : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700/50 text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700/80'
                    } focus:outline-none focus:ring-2 focus:ring-cyan-500 dark:focus:ring-cyan-400 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-slate-900`}
                  >
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-sm font-mono mr-3 ${
                        selectedAnswer === index
                          ? 'bg-cyan-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-600 text-slate-700 dark:text-white'
                      }`}
                    >
                      {String.fromCharCode(65 + index)}
                    </span>
                    {option}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={submitAnswer}
                disabled={selectedAnswer === null}
                className="w-full bg-green-600 hover:bg-green-500 disabled:bg-slate-300 dark:disabled:bg-slate-600 disabled:text-slate-500 dark:disabled:text-slate-400 disabled:cursor-not-allowed text-white font-bold py-3 px-6 rounded-lg transition-colors"
              >
                {t('quiz.confirmAnswer')}
              </button>
            </>
          ) : (
            <>
              <div
                className={`p-4 rounded-xl border mb-6 ${
                  answers[currentQuestion]?.correct
                    ? 'bg-green-50 dark:bg-green-500/10 border-green-300 dark:border-green-500/20 text-green-800 dark:text-green-400'
                    : 'bg-red-50 dark:bg-red-500/10 border-red-300 dark:border-red-500/20 text-red-800 dark:text-red-400'
                }`}
              >
                <div className="flex items-center gap-2 mb-2">
                  {answers[currentQuestion]?.correct ? (
                    <CheckCircle className="w-5 h-5" />
                  ) : (
                    <X className="w-5 h-5" />
                  )}
                  <span className="font-bold">
                    {answers[currentQuestion]?.correct ? t('quiz.correct') : t('quiz.wrong')}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {currentQ.explanation}
                </p>
              </div>

              <button
                type="button"
                onClick={nextQuestion}
                className="w-full bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-3 px-6 rounded-lg transition-colors"
              >
                {currentQuestion < currentQuiz.length - 1
                  ? t('quiz.nextQuestion')
                  : t('quiz.viewResult')}
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  if (quizState === 'completed') {
    return (
      <div className="space-y-6">
        <div
          className={`p-8 rounded-xl border text-center ${
            isPerfectScore
              ? 'bg-green-50 dark:bg-green-500/10 border-green-300 dark:border-green-500/20'
              : 'bg-orange-50 dark:bg-orange-500/10 border-orange-300 dark:border-orange-500/20'
          }`}
        >
          {isPerfectScore ? (
            <>
              <div className="text-6xl mb-4">🎉</div>
              <h3 className="text-2xl font-bold text-green-700 dark:text-green-400 mb-2">
                {t('quiz.perfectTitle')}
              </h3>
              <p className="text-green-800 dark:text-green-300 mb-6">
                {t('quiz.perfectDesc', { count: currentQuiz.length })}
              </p>
              <div className="flex flex-wrap gap-3 justify-center items-center">
                {onNextLesson ? (
                  <button
                    type="button"
                    onClick={onNextLesson}
                    className="bg-green-600 hover:bg-green-500 text-white font-bold py-3 px-8 rounded-lg transition-colors shadow-lg"
                  >
                    {t('quiz.continueNextLesson')}
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-green-600/15 dark:bg-green-500/20 border border-green-500/30 text-green-800 dark:text-green-300 font-semibold">
                    <CheckCircle className="w-5 h-5" />
                    {t('quiz.quizCompleted')}
                  </span>
                )}
                <button
                  type="button"
                  onClick={startQuiz}
                  className="bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-white font-medium py-3 px-6 rounded-lg transition-colors"
                >
                  {t('quiz.retry')}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="text-6xl mb-4">😔</div>
              <h3 className="text-2xl font-bold text-orange-700 dark:text-orange-400 mb-2">
                {t('quiz.needMoreTitle')}
              </h3>
              <p className="text-orange-800 dark:text-orange-300 mb-6">
                {t('quiz.needMoreDesc', { score, total: currentQuiz.length })}
              </p>
              <div className="flex flex-wrap gap-4 justify-center">
                <button
                  type="button"
                  onClick={startQuiz}
                  className="bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-3 px-6 rounded-lg transition-colors"
                >
                  {t('quiz.retry')}
                </button>
                {import.meta.env.DEV && (
                  <button
                    type="button"
                    onClick={() => {
                      if (passedLessonRef.current !== lessonId) {
                        passedLessonRef.current = lessonId;
                        onPass?.(score, currentQuiz.length);
                      }
                      resetQuiz();
                    }}
                    className="bg-slate-600 hover:bg-slate-500 text-white py-3 px-6 rounded-lg transition-colors"
                  >
                    {t('quiz.skipDebug')}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  return null;
};

export default MultiQuiz;
