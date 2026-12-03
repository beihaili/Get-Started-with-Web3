import { describe, it, expect, afterEach, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import MultiQuiz from '../MultiQuiz';
import { QUIZ_BANK } from '../quizData';
import i18n from '../../../i18n';
import { loadI18nSections } from '../../../i18n/namespaceLoaders';

function answerAllQuestions(lessonId, { perfect = true } = {}) {
  const quiz = QUIZ_BANK[lessonId] || QUIZ_BANK.default;

  quiz.forEach((question, index) => {
    const options = screen.getAllByRole('radio');
    const chosenIndex = perfect
      ? question.correctAnswer
      : (question.correctAnswer + 1) % question.options.length;
    fireEvent.click(options[chosenIndex]);
    fireEvent.click(screen.getByRole('button', { name: /Confirm Answer/i }));
    fireEvent.click(
      screen.getByRole('button', {
        name: index < quiz.length - 1 ? /Next Question/i : /View Results/i,
      })
    );
  });
}

describe('MultiQuiz', () => {
  afterEach(async () => {
    cleanup();
    await i18n.changeLanguage('zh');
  });

  it('renders English question copy when the current language is English', async () => {
    await i18n.changeLanguage('en');
    await loadI18nSections(i18n, ['quiz'], 'en');

    render(<MultiQuiz lessonId="8-2" onPass={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Start Challenge/i }));

    expect(screen.getByText(/What does AMM stand for/i)).toBeInTheDocument();
    expect(screen.getByText(/Automated Market Maker/i)).toBeInTheDocument();
  });

  it('supports keyboard navigation for answers', async () => {
    await i18n.changeLanguage('en');
    await loadI18nSections(i18n, ['quiz'], 'en');

    render(<MultiQuiz lessonId="8-2" onPass={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Start Challenge/i }));

    const optionGroup = screen.getByRole('radiogroup');
    const options = screen.getAllByRole('radio');

    expect(options[0]).toHaveAttribute('tabindex', '0');

    fireEvent.keyDown(optionGroup, { key: 'ArrowDown' });
    await waitFor(() => expect(options[1]).toHaveFocus());

    fireEvent.keyDown(optionGroup, { key: ' ' });
    expect(options[1]).toHaveAttribute('aria-checked', 'true');

    fireEvent.keyDown(optionGroup, { key: 'ArrowUp' });
    await waitFor(() => expect(options[0]).toHaveFocus());
  });

  it('resets quiz state when lessonId changes and allows exiting mid-quiz', async () => {
    await i18n.changeLanguage('en');
    await loadI18nSections(i18n, ['quiz'], 'en');

    const { rerender } = render(<MultiQuiz lessonId="8-2" onPass={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Start Challenge/i }));
    expect(screen.getByRole('radiogroup')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Exit Quiz/i }));
    expect(screen.getByRole('button', { name: /Start Challenge/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Start Challenge/i }));
    expect(screen.getByRole('radiogroup')).toBeInTheDocument();

    rerender(<MultiQuiz lessonId="1-1" onPass={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Start Challenge/i })).toBeInTheDocument();
  });

  it('auto-calls onPass once on perfect score and triggers onNextLesson when provided', async () => {
    await i18n.changeLanguage('en');
    await loadI18nSections(i18n, ['quiz'], 'en');

    const onPass = vi.fn();
    const onNextLesson = vi.fn();
    render(<MultiQuiz lessonId="8-2" onPass={onPass} onNextLesson={onNextLesson} />);

    fireEvent.click(screen.getByRole('button', { name: /Start Challenge/i }));
    answerAllQuestions('8-2', { perfect: true });

    const total = QUIZ_BANK['8-2'].length;
    expect(onPass).toHaveBeenCalledTimes(1);
    expect(onPass).toHaveBeenCalledWith(total, total);
    expect(screen.getByText(/Perfect Score!/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Continue to Next Lesson/i }));
    expect(onNextLesson).toHaveBeenCalledTimes(1);
  });

  it('shows Quiz Completed status when perfect score has no next lesson', async () => {
    await i18n.changeLanguage('en');
    await loadI18nSections(i18n, ['quiz'], 'en');

    const onPass = vi.fn();
    render(<MultiQuiz lessonId="8-2" onPass={onPass} onNextLesson={null} />);

    fireEvent.click(screen.getByRole('button', { name: /Start Challenge/i }));
    answerAllQuestions('8-2', { perfect: true });

    expect(onPass).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Quiz Completed/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Continue to Next Lesson/i })
    ).not.toBeInTheDocument();
  });
});
