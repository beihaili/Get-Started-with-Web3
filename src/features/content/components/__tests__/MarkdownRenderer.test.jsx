import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MarkdownRenderer from '../MarkdownRenderer';
import i18n from '../../../../i18n';
import { loadI18nSections } from '../../../../i18n/namespaceLoaders';

describe('MarkdownRenderer images', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders lesson images with lazy loading, async decoding, dimensions, and preserved attributes', () => {
    render(
      <MarkdownRenderer
        basePath="/Get-Started-with-Web3/en/GetStartedWithBitcoin/03_BitcoinTx/"
        content={
          '<img src="./img/tx.png" alt="Transaction structure" class="lesson-diagram" width="640" height="360" />'
        }
      />
    );

    const image = screen.getByRole('img', { name: 'Transaction structure' });

    expect(image).toHaveAttribute(
      'src',
      '/Get-Started-with-Web3/en/GetStartedWithBitcoin/03_BitcoinTx/img/tx.png'
    );
    expect(image).toHaveAttribute('loading', 'lazy');
    expect(image).toHaveAttribute('decoding', 'async');
    expect(image).toHaveAttribute('width', '640');
    expect(image).toHaveAttribute('height', '360');
    expect(image).toHaveClass('lesson-diagram');
    expect(image).toHaveClass('rounded-lg');
  });

  it('uses image metadata to add dimensions to markdown images without inline attrs', () => {
    render(
      <MarkdownRenderer
        basePath="/Get-Started-with-Web3/content/en/GetStartedWithBitcoin/03_BitcoinTx/"
        imageMetadataBase="en/GetStartedWithBitcoin/03_BitcoinTx/"
        imageMetadata={{
          'en/GetStartedWithBitcoin/03_BitcoinTx/img/tx.png': {
            width: 1280,
            height: 720,
          },
        }}
        content="![Transaction chain](./img/tx.png)"
      />
    );

    const image = screen.getByRole('img', { name: 'Transaction chain' });

    expect(image).toHaveAttribute(
      'src',
      '/Get-Started-with-Web3/content/en/GetStartedWithBitcoin/03_BitcoinTx/img/tx.png'
    );
    expect(image).toHaveAttribute('width', '1280');
    expect(image).toHaveAttribute('height', '720');
    expect(image).toHaveAttribute('loading', 'lazy');
    expect(image).toHaveAttribute('decoding', 'async');
  });
});

describe('MarkdownRenderer light mode & code copy UX', () => {
  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    await i18n.changeLanguage('zh');
  });

  it('applies light-mode readable text classes alongside dark-mode pairs', () => {
    const markdown = [
      '# Main Heading',
      '',
      'Regular **bold** paragraph with `inlineCode` and [link](https://bhbtc.xyz).',
      '',
      '> Quoted insight',
      '',
      '| Col A | Col B |',
      '| --- | --- |',
      '| Cell 1 | Cell 2 |',
    ].join('\n');

    render(<MarkdownRenderer lang="en" content={markdown} />);

    const heading = screen.getByRole('heading', { level: 1, name: 'Main Heading' });
    expect(heading).toHaveClass('text-slate-900', 'dark:text-white');

    const bold = screen.getByText('bold');
    expect(bold).toHaveClass('text-slate-900', 'dark:text-white');

    const inlineCode = screen.getByText('inlineCode');
    expect(inlineCode).toHaveClass('bg-slate-100', 'dark:bg-slate-800');

    const cell = screen.getByText('Cell 1');
    expect(cell).toHaveClass('text-slate-700', 'dark:text-slate-300');
  });

  it('renders a single mobile-visible copy button per code block and shows Copied feedback', async () => {
    await i18n.changeLanguage('en');
    await loadI18nSections(i18n, ['markdown'], 'en');

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(<MarkdownRenderer lang="en" content={'```js\nconst blockHeight = 840000;\n```'} />);

    const copyButtons = screen.getAllByRole('button', { name: 'Copy code' });
    expect(copyButtons).toHaveLength(1);
    expect(copyButtons[0]).toHaveClass('opacity-100', 'sm:opacity-0', 'focus-visible:opacity-100');

    fireEvent.click(copyButtons[0]);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('const blockHeight = 840000;');
      expect(screen.getByText('Copied')).toBeInTheDocument();
    });
  });
});

describe('MarkdownRenderer interactive components', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders the Merkle tree builder custom element', async () => {
    render(<MarkdownRenderer lang="en" content="<merkle-tree-builder></merkle-tree-builder>" />);

    expect(await screen.findByRole('heading', { name: 'Merkle Tree Builder' })).toBeInTheDocument();
  });

  it('renders the gas fee calculator custom element', () => {
    render(<MarkdownRenderer lang="en" content="<gas-fee-calculator></gas-fee-calculator>" />);

    expect(screen.getByRole('heading', { name: 'Gas Fee Calculator' })).toBeInTheDocument();
  });
});

describe('MarkdownRenderer heading slugs & TOC anchor links', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('assigns GitHub-compatible IDs with duplicate suffixes and scrolls smoothly on #anchor clicks', () => {
    const markdown = [
      '- [什么是 DAO](#什么是-dao)',
      '- [外部文档](https://bhbtc.xyz)',
      '',
      '## 什么是 DAO',
      '',
      '### 常见问题',
      '',
      '### 常见问题',
    ].join('\n');

    render(<MarkdownRenderer lang="zh" content={markdown} />);

    const daoHeading = screen.getByRole('heading', { level: 2, name: '什么是 DAO' });
    expect(daoHeading).toHaveAttribute('id', '什么是-dao');
    expect(daoHeading).toHaveClass('scroll-mt-24');

    const faqHeadings = screen.getAllByRole('heading', { level: 3, name: '常见问题' });
    expect(faqHeadings[0]).toHaveAttribute('id', '常见问题');
    expect(faqHeadings[1]).toHaveAttribute('id', '常见问题-1');

    const tocLink = screen.getByRole('link', { name: '什么是 DAO' });
    expect(tocLink).not.toHaveAttribute('target');
    expect(decodeURIComponent(tocLink.getAttribute('href') || '')).toBe('#什么是-dao');

    const externalLink = screen.getByRole('link', { name: /外部文档/ });
    expect(externalLink).toHaveAttribute('target', '_blank');

    const scrollSpy = vi.fn();
    daoHeading.scrollIntoView = scrollSpy;
    fireEvent.click(tocLink);
    expect(scrollSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
  });

  it('preserves GitHub consecutive hyphens (& / +) and leading hyphen from emoji headings', () => {
    const markdown = [
      '## Multi-Node Broadcasting & Practical Experience',
      '',
      '## 🌱 入门阶段 (1-2 个月)',
    ].join('\n');

    render(<MarkdownRenderer lang="en" content={markdown} />);

    expect(
      screen.getByRole('heading', {
        level: 2,
        name: 'Multi-Node Broadcasting & Practical Experience',
      })
    ).toHaveAttribute('id', 'multi-node-broadcasting--practical-experience');
    expect(
      screen.getByRole('heading', { level: 2, name: '🌱 入门阶段 (1-2 个月)' })
    ).toHaveAttribute('id', '-入门阶段-1-2-个月');
  });
});
