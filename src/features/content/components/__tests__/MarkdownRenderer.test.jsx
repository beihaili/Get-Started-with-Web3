import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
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

describe('MarkdownRenderer XSS sanitization whitelist', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('strips script, style, iframe, svg tags and inline event handlers while keeping safe content', () => {
    const payload = [
      '<script>window.__xssScript = true;</script>',
      '<style>body { display: none; }</style>',
      '<iframe src="https://evil.example/embed"></iframe>',
      '<svg onload="window.__xssSvg = true"><circle r="10" /></svg>',
      '<img src="./img/safe.png" alt="Safe diagram" width="480" height="270" class="lesson-diagram" onerror="window.__xssImg = true" onload="window.__xssLoad = true" />',
      '<a href="https://bhbtc.xyz" onclick="window.__xssClick = true">Safe Link</a>',
      '<a href="javascript:alert(1)">Bad JS Link</a>',
      '<a href="  JAVASCRIPT:alert(2)">Bad Uppercase JS Link</a>',
      '<img src="javascript:alert(3)" alt="Bad JS Image" />',
      '<img src="data:image/svg+xml,<svg onload=alert(4)>" alt="Bad Data Image" />',
      '<div id="clobber-target" onmouseover="window.__xssHover = true">Safe Text</div>',
    ].join('\n\n');

    const { container } = render(
      <MarkdownRenderer basePath="/content/zh/lesson/" content={payload} />
    );

    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('style')).toBeNull();
    expect(container.querySelector('iframe')).toBeNull();
    expect(container.querySelector('svg[onload]')).toBeNull();
    expect(container.textContent).not.toContain('window.__xssScript');
    expect(container.textContent).not.toContain('display: none');

    const safeImg = screen.getByRole('img', { name: 'Safe diagram' });
    expect(safeImg).toHaveAttribute('src', '/content/zh/lesson/img/safe.png');
    expect(safeImg).toHaveAttribute('width', '480');
    expect(safeImg).toHaveAttribute('height', '270');
    expect(safeImg).toHaveClass('lesson-diagram');
    expect(safeImg).not.toHaveAttribute('onerror');
    expect(safeImg).not.toHaveAttribute('onload');

    const safeLink = screen.getByRole('link', { name: /Safe Link/ });
    expect(safeLink).toHaveAttribute('href', 'https://bhbtc.xyz');
    expect(safeLink).not.toHaveAttribute('onclick');

    const badJsLink = screen.getByText('Bad JS Link').closest('a');
    expect(badJsLink).not.toHaveAttribute('href');
    const badUpperLink = screen.getByText('Bad Uppercase JS Link').closest('a');
    expect(badUpperLink).not.toHaveAttribute('href');

    const badJsImg = screen.getByRole('img', { name: 'Bad JS Image' });
    expect(badJsImg).not.toHaveAttribute('src');
    const badDataImg = screen.getByRole('img', { name: 'Bad Data Image' });
    expect(badDataImg).not.toHaveAttribute('src');

    const safeDiv = screen.getByText('Safe Text');
    expect(safeDiv).not.toHaveAttribute('onmouseover');
    expect(safeDiv).not.toHaveAttribute('id');

    const html = container.innerHTML;
    expect(html).not.toMatch(/\son[a-z]+\s*=/i);
    expect(html).not.toMatch(/javascript:/i);
  });

  it('preserves interactive custom elements, HTML tables, and heading ids alongside sanitized payloads', async () => {
    const markdown = [
      '## <script>alert(1)</script>Safe Heading',
      '',
      '<h3 id="custom-anchor" onclick="alert(2)">Explicit Anchor Heading</h3>',
      '',
      '<merkle-tree-builder onclick="alert(3)"></merkle-tree-builder>',
      '',
      '<gas-fee-calculator onerror="alert(4)"></gas-fee-calculator>',
      '',
      '<table><thead><tr><th scope="col">Layer</th><th scope="col" colspan="2">Details</th></tr></thead><tbody><tr><td>L1</td><td>Bitcoin</td><td>UTXO</td></tr></tbody></table>',
    ].join('\n');

    const { container } = render(<MarkdownRenderer lang="en" content={markdown} />);

    const safeHeading = screen.getByRole('heading', { level: 2, name: 'Safe Heading' });
    expect(safeHeading).toHaveAttribute('id', 'safe-heading');

    const explicitHeading = screen.getByRole('heading', {
      level: 3,
      name: 'Explicit Anchor Heading',
    });
    expect(explicitHeading).toHaveAttribute('id', 'custom-anchor');
    expect(explicitHeading).not.toHaveAttribute('onclick');

    expect(await screen.findByRole('heading', { name: 'Merkle Tree Builder' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Gas Fee Calculator' })).toBeInTheDocument();

    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Layer' })).toHaveAttribute('scope', 'col');
    expect(screen.getByRole('columnheader', { name: 'Details' })).toHaveAttribute('colspan', '2');
    expect(screen.getByText('UTXO')).toBeInTheDocument();
    expect(container.querySelector('script')).toBeNull();
    expect(container.innerHTML).not.toMatch(/\son[a-z]+\s*=/i);
  });

  it('blocks picture/source srcset XSS vectors and ./scheme image bypasses when basePath is empty', () => {
    const payload = [
      '<picture><source srcset="javascript:alert(1)" /><source srcset="data:image/svg+xml,<svg onload=alert(2)>" /><img src="./img/safe.png" alt="Picture Fallback" /></picture>',
      '<img src="./data:image/svg+xml,<svg onload=alert(3)>" alt="Dot Slash Data" />',
      '<img src="./javascript:alert(4)" alt="Dot Slash JS" />',
      '<img src="./   javascript:alert(5)" alt="Dot Slash Spaced JS" />',
    ].join('\n\n');

    const { container } = render(<MarkdownRenderer content={payload} />);

    expect(container.querySelector('picture')).toBeNull();
    expect(container.querySelector('source')).toBeNull();

    const fallbackImg = screen.getByRole('img', { name: 'Picture Fallback' });
    expect(fallbackImg).toHaveAttribute('src', 'img/safe.png');

    expect(screen.getByRole('img', { name: 'Dot Slash Data' })).not.toHaveAttribute('src');
    expect(screen.getByRole('img', { name: 'Dot Slash JS' })).not.toHaveAttribute('src');
    expect(screen.getByRole('img', { name: 'Dot Slash Spaced JS' })).not.toHaveAttribute('src');

    expect(container.innerHTML).not.toMatch(/javascript:/i);
    expect(container.innerHTML).not.toMatch(/data:image\/svg\+xml/i);
  });

  it('blocks control-character ./scheme image bypasses and strips img longDesc while keeping safe images', () => {
    const payload = [
      '<img src="./&#x01;data:image/svg+xml,<svg onload=alert(1)>" alt="C0 Data" />',
      '<img src="./&#x0e;data:image/svg+xml,<svg onload=alert(1)>" alt="0E Data" />',
      '<img src="./&#x01;javascript:alert(1)" alt="C0 JS" />',
      '<img src="./java&#x09;script:alert(1)" alt="Tab JS" />',
      '<img src="./da&#x0a;ta:image/svg+xml,<svg onload=alert(1)>" alt="LF Data" />',
      '<img src="././javascript:alert(1)" alt="Double Dot Slash JS" />',
      '<img src="https://ok.example/a.png" longdesc="./&#x01;javascript:alert(1)" alt="C0 LongDesc" />',
      '<img src="./img/safe.png" alt="Safe Relative Image" />',
    ].join('\n\n');

    const { container } = render(<MarkdownRenderer content={payload} />);

    expect(screen.getByRole('img', { name: 'C0 Data' })).not.toHaveAttribute('src');
    expect(screen.getByRole('img', { name: '0E Data' })).not.toHaveAttribute('src');
    expect(screen.getByRole('img', { name: 'C0 JS' })).not.toHaveAttribute('src');
    expect(screen.getByRole('img', { name: 'Tab JS' })).not.toHaveAttribute('src');
    expect(screen.getByRole('img', { name: 'LF Data' })).not.toHaveAttribute('src');
    expect(screen.getByRole('img', { name: 'Double Dot Slash JS' })).not.toHaveAttribute('src');

    const longDescImg = screen.getByRole('img', { name: 'C0 LongDesc' });
    expect(longDescImg).toHaveAttribute('src', 'https://ok.example/a.png');
    expect(longDescImg).not.toHaveAttribute('longdesc');
    expect(longDescImg).not.toHaveAttribute('longDesc');

    expect(screen.getByRole('img', { name: 'Safe Relative Image' })).toHaveAttribute(
      'src',
      'img/safe.png'
    );

    expect(container.innerHTML).not.toMatch(/javascript:/i);
    expect(container.innerHTML).not.toMatch(/data:image\/svg\+xml/i);
    expect(container.innerHTML).not.toMatch(/\slongdesc\s*=/i);

    const ssrHtml = renderToStaticMarkup(<MarkdownRenderer content={payload} />);
    expect(ssrHtml).not.toMatch(/javascript:/i);
    expect(ssrHtml).not.toMatch(/data:image\/svg\+xml/i);
    expect(ssrHtml).not.toMatch(/\slongdesc\s*=/i);
    expect(ssrHtml.replace(/\n/g, '')).not.toMatch(/\p{Cc}/u);
    expect(ssrHtml).toContain('https://ok.example/a.png');
    expect(ssrHtml).toContain('img/safe.png');

    cleanup();
    render(
      <MarkdownRenderer
        basePath="/content/zh/lesson/"
        content={[
          '<img src="./&#x01;javascript:alert(1)" alt="Prefixed C0 JS" />',
          '<img src="./img/safe.png" alt="Prefixed Safe" />',
        ].join('\n\n')}
      />
    );
    expect(screen.getByRole('img', { name: 'Prefixed C0 JS' })).not.toHaveAttribute('src');
    expect(screen.getByRole('img', { name: 'Prefixed Safe' })).toHaveAttribute(
      'src',
      '/content/zh/lesson/img/safe.png'
    );
  });

  it('blocks Unicode format-char ./scheme bypasses on both img src and a href', () => {
    const payload = [
      '<img src="./&#x200b;javascript:alert(1)" alt="ZWSP Img" />',
      '<img src="./&#xfeff;data:image/svg+xml,<svg onload=alert(2)>" alt="BOM Img" />',
      '<a href="./&#x01;javascript:alert(3)">C0 Link</a>',
      '<a href="./&#x200b;javascript:alert(4)">ZWSP Link</a>',
      '<a href="./&#xfeff;data:text/html,<script>alert(5)</script>">BOM Data Link</a>',
      '<a href="./&#x09;vbscript:msgbox(1)">VBS Link</a>',
      '<a href="./&#x61c;javascript:alert(6)">ALM Link</a>',
      '<a href="./&#x2060;javascript:alert(7)">WJ Link</a>',
      '<a href="./&#x202e;javascript:alert(9)">RLO Link</a>',
      '<a href="./&#x00ad;javascript:alert(10)">SHY Link</a>',
      '<a href="./&#x200f;javascript:alert(11)">RLM Link</a>',
      '<a href="./&#x2066;javascript:alert(12)">LRI Link</a>',
      '<img src="./&#x202e;javascript:alert(13)" alt="RLO Img" />',
      '<img src="./&#x00ad;data:image/svg+xml,<svg onload=alert(14)>" alt="SHY Img" />',
      '<a href="./&#xe0041;data:text/html;base64,PHNjcmlwdD4=">Tag Data Link</a>',
      '<a href="&#106&#97&#118&#97&#115&#99&#114&#105&#112&#116&#58alert(8)">Dec Entity Link</a>',
      '<a href="./mailto:hi@bhbtc.xyz">DotSlash Mail Link</a>',
      '<a href="mailto:hi@bhbtc.xyz">Good Mail</a>',
      '<a href="https://bhbtc.xyz">Good Link</a>',
      '<a href="#section-1">Good Anchor</a>',
    ].join('\n\n');

    const { container } = render(<MarkdownRenderer content={payload} />);

    expect(screen.getByRole('img', { name: 'ZWSP Img' })).not.toHaveAttribute('src');
    expect(screen.getByRole('img', { name: 'BOM Img' })).not.toHaveAttribute('src');
    expect(screen.getByText('C0 Link').closest('a')).not.toHaveAttribute('href');
    expect(screen.getByText('ZWSP Link').closest('a')).not.toHaveAttribute('href');
    expect(screen.getByText('BOM Data Link').closest('a')).not.toHaveAttribute('href');
    expect(screen.getByText('VBS Link').closest('a')).not.toHaveAttribute('href');
    expect(screen.getByText('ALM Link').closest('a')).not.toHaveAttribute('href');
    expect(screen.getByText('WJ Link').closest('a')).not.toHaveAttribute('href');
    expect(screen.getByText('RLO Link').closest('a')).not.toHaveAttribute('href');
    expect(screen.getByText('SHY Link').closest('a')).not.toHaveAttribute('href');
    expect(screen.getByText('RLM Link').closest('a')).not.toHaveAttribute('href');
    expect(screen.getByText('LRI Link').closest('a')).not.toHaveAttribute('href');
    expect(screen.getByRole('img', { name: 'RLO Img' })).not.toHaveAttribute('src');
    expect(screen.getByRole('img', { name: 'SHY Img' })).not.toHaveAttribute('src');
    expect(screen.getByText('Tag Data Link').closest('a')).not.toHaveAttribute('href');
    expect(screen.getByText('Dec Entity Link').closest('a')).not.toHaveAttribute('href');
    expect(screen.getByText('DotSlash Mail Link').closest('a')).not.toHaveAttribute('href');

    expect(screen.getByRole('link', { name: /Good Mail/ })).toHaveAttribute(
      'href',
      'mailto:hi@bhbtc.xyz'
    );
    expect(screen.getByRole('link', { name: /Good Link/ })).toHaveAttribute(
      'href',
      'https://bhbtc.xyz'
    );
    expect(screen.getByRole('link', { name: 'Good Anchor' })).toHaveAttribute('href', '#section-1');

    expect(container.innerHTML).not.toMatch(/javascript:/i);
    expect(container.innerHTML).not.toMatch(/vbscript:/i);
    expect(container.innerHTML).not.toMatch(/data:/i);
  });

  it('blocks protocol-relative //, backslash authority /\\ and \\\\, and U+2028/U+2029 URL smuggling', () => {
    const payload = [
      '<a href="//evil.example/phish">ProtoRel Link</a>',
      '<a href="/\\evil.example/phish">SlashBackslash Link</a>',
      '<a href="\\\\evil.example/phish">DoubleBackslash Link</a>',
      '<a href="./ //evil.example/phish">DotSlash ProtoRel Link</a>',
      '<a href="./&#x2028;javascript:alert(1)">LS JS Link</a>',
      '<img src="//evil.example/tracker.png" alt="ProtoRel Img" />',
      '<img src="./ //evil.example/tracker.png" alt="DotSlash ProtoRel Img" />',
    ].join('\n\n');

    render(<MarkdownRenderer content={payload} />);

    expect(screen.getByText('ProtoRel Link').closest('a')).not.toHaveAttribute('href');
    expect(screen.getByText('SlashBackslash Link').closest('a')).not.toHaveAttribute('href');
    expect(screen.getByText('DoubleBackslash Link').closest('a')).not.toHaveAttribute('href');
    expect(screen.getByText('DotSlash ProtoRel Link').closest('a')).not.toHaveAttribute('href');
    expect(screen.getByText('LS JS Link').closest('a')).not.toHaveAttribute('href');
    expect(screen.getByRole('img', { name: 'ProtoRel Img' })).not.toHaveAttribute('src');
    expect(screen.getByRole('img', { name: 'DotSlash ProtoRel Img' })).not.toHaveAttribute('src');
  });

  it('ignores prototype keys during imageMetadata lookup', () => {
    const inheritedMetadata = Object.create({
      'en/GetStartedWithBitcoin/03_BitcoinTx/img/proto.png': {
        width: 999,
        height: 888,
      },
      constructor: { width: 777, height: 666 },
    });
    render(
      <MarkdownRenderer
        content={'![proto](./img/proto.png)\n\n![ctor](constructor)'}
        basePath="/content/en/GetStartedWithBitcoin/03_BitcoinTx/"
        imageMetadataBase="en/GetStartedWithBitcoin/03_BitcoinTx/"
        imageMetadata={inheritedMetadata}
      />
    );
    const protoImg = screen.getByRole('img', { name: 'proto' });
    expect(protoImg).not.toHaveAttribute('width');
    expect(protoImg).not.toHaveAttribute('height');
    const ctorImg = screen.getByRole('img', { name: 'ctor' });
    expect(ctorImg).not.toHaveAttribute('width');
    expect(ctorImg).not.toHaveAttribute('height');
  });

  it('preserves GFM and HTML table column alignment via style textAlign without dead align attributes', () => {
    const markdown = [
      '| Default | Left | Center | Right |',
      '| --- | :--- | :---: | ---: |',
      '| d | l | c | r |',
      '',
      '<table><thead><tr><th align="center" style="color: red">HTML H</th></tr></thead><tbody><tr><td align="right" style="background: yellow">HTML D</td></tr></tbody></table>',
    ].join('\n');

    render(<MarkdownRenderer lang="en" content={markdown} />);

    const defaultTh = screen.getByRole('columnheader', { name: 'Default' });
    const leftTh = screen.getByRole('columnheader', { name: 'Left' });
    const centerTh = screen.getByRole('columnheader', { name: 'Center' });
    const rightTh = screen.getByRole('columnheader', { name: 'Right' });

    expect(defaultTh).toHaveClass('text-left');
    expect(defaultTh).not.toHaveAttribute('align');
    expect(defaultTh.style.textAlign).toBe('');

    expect(leftTh.style.textAlign).toBe('left');
    expect(leftTh).not.toHaveAttribute('align');

    expect(centerTh.style.textAlign).toBe('center');
    expect(centerTh).not.toHaveClass('text-left');
    expect(centerTh).not.toHaveAttribute('align');

    expect(rightTh.style.textAlign).toBe('right');
    expect(rightTh).not.toHaveClass('text-left');
    expect(rightTh).not.toHaveAttribute('align');

    expect(screen.getByRole('cell', { name: 'c' }).style.textAlign).toBe('center');
    expect(screen.getByRole('cell', { name: 'r' }).style.textAlign).toBe('right');

    const htmlTh = screen.getByRole('columnheader', { name: 'HTML H' });
    const htmlTd = screen.getByRole('cell', { name: 'HTML D' });
    expect(htmlTh.style.textAlign).toBe('center');
    expect(htmlTh.style.color).toBe('');
    expect(htmlTd.style.textAlign).toBe('right');
    expect(htmlTd.style.background).toBe('');
  });
});
