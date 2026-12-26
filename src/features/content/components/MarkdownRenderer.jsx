import { useMemo, memo } from 'react';
import { useTranslation } from 'react-i18next';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import { ExternalLink, ChevronRight, Copy, Check } from 'lucide-react';
import { GasFeeCalculator, MerkleTreeBuilder } from '../../../components/interactive';
import { createHeadingSlugger } from '../../../config/markdownSlug';
import { useClipboard } from '../../../hooks/useClipboard';

/**
 * Markdown 渲染器组件
 * 基于 react-markdown，完整支持 GFM (GitHub Flavored Markdown)
 */

const CopyButton = ({ text }) => {
  const { t } = useTranslation();
  const { copied, copy } = useClipboard();
  const isCopied = copied === text;

  return (
    <button
      type="button"
      onClick={() => copy(text)}
      aria-label={isCopied ? t('markdown.copied') : t('markdown.copyCode')}
      className={`absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-1.5 rounded border text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
        isCopied
          ? 'opacity-100 bg-slate-800 border-green-500/40 text-green-400'
          : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 bg-slate-800/90 hover:bg-slate-700 border-slate-600/80 text-slate-200 hover:text-white'
      }`}
      title={isCopied ? t('markdown.copied') : t('markdown.copyCodeTitle')}
    >
      {isCopied ? (
        <>
          <Check className="w-3.5 h-3.5 text-green-400" />
          <span>{t('markdown.copied')}</span>
        </>
      ) : (
        <Copy className="w-3.5 h-3.5" />
      )}
    </button>
  );
};

const mergeClassNames = (...classNames) => classNames.filter(Boolean).join(' ');

const extractNodeText = (node) => {
  if (!node) return '';
  if (typeof node.value === 'string') return node.value;
  if (Array.isArray(node.children)) {
    return node.children.map(extractNodeText).join('');
  }
  return '';
};

const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const TABLE_TEXT_ALIGNS = new Set(['left', 'center', 'right']);
const INVISIBLE_CHAR_PATTERN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu;
const URL_SCHEME_PATTERN = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
const PROTOCOL_RELATIVE_OR_BACKSLASH_PATTERN = /^(?:\/\/|\/\\|\\)/;
const HTTP_URL_PATTERN = /^https?:\/\//i;
const SAFE_LINK_SCHEME_PATTERN = /^(?:https?:\/\/|mailto:)/i;
const ALLOWED_IMAGE_PROTOCOLS = new Set(['http:', 'https:']);
const ALLOWED_LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

const isSafeUrlWithProtocols = (url, allowedProtocols, allowMailto = false) => {
  if (PROTOCOL_RELATIVE_OR_BACKSLASH_PATTERN.test(url)) {
    return false;
  }
  const hasMailto = allowMailto && /^mailto:/i.test(url);
  if (URL_SCHEME_PATTERN.test(url) && !HTTP_URL_PATTERN.test(url) && !hasMailto) {
    return false;
  }
  try {
    const parsed = new URL(url, 'https://example.invalid/');
    return allowedProtocols.has(parsed.protocol);
  } catch {
    return false;
  }
};

const stripRelativeDotPrefix = (cleanedUrl) => cleanedUrl.replace(/^(?:\.\/\s*)+/, '').trim();

const resolveImageSrc = (src, basePath = '') => {
  if (typeof src !== 'string') return undefined;
  const cleanedSrc = src.replace(INVISIBLE_CHAR_PATTERN, '').trim();
  if (!cleanedSrc || PROTOCOL_RELATIVE_OR_BACKSLASH_PATTERN.test(cleanedSrc)) return undefined;
  if (HTTP_URL_PATTERN.test(cleanedSrc)) {
    return isSafeUrlWithProtocols(cleanedSrc, ALLOWED_IMAGE_PROTOCOLS) ? cleanedSrc : undefined;
  }
  const relativePath = stripRelativeDotPrefix(cleanedSrc);
  if (
    !relativePath ||
    PROTOCOL_RELATIVE_OR_BACKSLASH_PATTERN.test(relativePath) ||
    !isSafeUrlWithProtocols(relativePath, ALLOWED_IMAGE_PROTOCOLS)
  ) {
    return undefined;
  }
  const resolved = `${basePath}${relativePath}`;
  return isSafeUrlWithProtocols(resolved, ALLOWED_IMAGE_PROTOCOLS) ? resolved : undefined;
};

const resolveLinkHref = (href) => {
  if (typeof href !== 'string') return undefined;
  const cleanedHref = href.replace(INVISIBLE_CHAR_PATTERN, '').trim();
  if (!cleanedHref || PROTOCOL_RELATIVE_OR_BACKSLASH_PATTERN.test(cleanedHref)) return undefined;
  if (cleanedHref.startsWith('#')) {
    return cleanedHref;
  }
  if (SAFE_LINK_SCHEME_PATTERN.test(cleanedHref)) {
    return isSafeUrlWithProtocols(cleanedHref, ALLOWED_LINK_PROTOCOLS, true)
      ? cleanedHref
      : undefined;
  }
  const relativePath = stripRelativeDotPrefix(cleanedHref);
  if (
    !relativePath ||
    PROTOCOL_RELATIVE_OR_BACKSLASH_PATTERN.test(relativePath) ||
    !isSafeUrlWithProtocols(relativePath, ALLOWED_LINK_PROTOCOLS, false)
  ) {
    return undefined;
  }
  return cleanedHref;
};

const getSafeTableTextAlign = (style) => {
  const align = style?.textAlign;
  if (typeof align !== 'string') return undefined;
  const normalized = align.toLowerCase();
  return TABLE_TEXT_ALIGNS.has(normalized) ? normalized : undefined;
};

const GLOBAL_SAFE_ATTRIBUTES = (defaultSchema.attributes?.['*'] || []).filter(
  (attr) =>
    !['id', 'name', 'action', 'method', 'encType', 'formAction', 'useMap', 'isMap'].includes(attr)
);

const HEADING_SAFE_ID = ['id', /^[^\s"'<>`]+$/];

const SAFE_DEFAULT_ATTRIBUTES = Object.fromEntries(
  Object.entries(defaultSchema.attributes || {}).filter(
    ([tag]) => tag !== 'picture' && tag !== 'source'
  )
);

const MARKDOWN_SANITIZE_SCHEMA = {
  ...defaultSchema,
  strip: ['script', 'style'],
  clobber: ['ariaDescribedBy', 'ariaLabelledBy', 'name'],
  tagNames: [
    ...(defaultSchema.tagNames || []).filter((tag) => tag !== 'picture' && tag !== 'source'),
    'merkle-tree-builder',
    'gas-fee-calculator',
  ],
  protocols: {
    cite: ['http', 'https'],
    href: ['http', 'https', 'mailto'],
    src: ['http', 'https'],
  },
  attributes: {
    ...SAFE_DEFAULT_ATTRIBUTES,
    '*': GLOBAL_SAFE_ATTRIBUTES,
    h1: [...(defaultSchema.attributes?.h1 || []), HEADING_SAFE_ID],
    h2: [...(defaultSchema.attributes?.h2 || []), HEADING_SAFE_ID],
    h3: [...(defaultSchema.attributes?.h3 || []), HEADING_SAFE_ID],
    h4: [...(defaultSchema.attributes?.h4 || []), HEADING_SAFE_ID],
    h5: [...(defaultSchema.attributes?.h5 || []), HEADING_SAFE_ID],
    h6: [...(defaultSchema.attributes?.h6 || []), HEADING_SAFE_ID],
    img: [
      ...(defaultSchema.attributes?.img || []).filter((attr) => attr !== 'longDesc'),
      ['className', /^[a-zA-Z0-9_-]+$/],
      ['loading', 'lazy', 'eager'],
      ['decoding', 'async', 'sync', 'auto'],
    ],
    th: [...(defaultSchema.attributes?.th || []), 'align', 'colSpan', 'rowSpan', 'scope'],
    td: [...(defaultSchema.attributes?.td || []), 'align', 'colSpan', 'rowSpan', 'headers'],
    'merkle-tree-builder': [],
    'gas-fee-calculator': [],
  },
};

const rehypeHeadingIds = () => (tree) => {
  const slugify = createHeadingSlugger();

  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'element' && HEADING_TAGS.has(node.tagName)) {
      const properties = node.properties || (node.properties = {});
      if (!properties.id) {
        const slug = slugify(extractNodeText(node));
        if (slug) {
          properties.id = slug;
        }
      }
    }
    if (Array.isArray(node.children)) {
      node.children.forEach(visit);
    }
  };

  visit(tree);
};

const REMARK_PLUGINS = [remarkGfm];
const REHYPE_PLUGINS = [rehypeRaw, [rehypeSanitize, MARKDOWN_SANITIZE_SCHEMA], rehypeHeadingIds];

const normalizeImageMetadataKey = (src, imageMetadataBase) => {
  if (!src || src.startsWith('http') || src.startsWith('/')) {
    return null;
  }

  const cleanSrc = src.split('#')[0].split('?')[0].replace(/^\.\//, '');
  const cleanBase = imageMetadataBase.replace(/^\/+|\/+$/g, '');
  return [cleanBase, cleanSrc].filter(Boolean).join('/');
};

const MarkdownRendererInner = ({
  content,
  basePath = '',
  imageMetadata = {},
  imageMetadataBase = '',
  lang = 'en',
}) => {
  const components = useMemo(() => {
    return {
      // 标题
      h1: ({ id, children }) => (
        <h1
          id={id}
          className="scroll-mt-24 text-3xl md:text-4xl font-black text-slate-900 dark:text-white mt-12 mb-8 border-b border-slate-200 dark:border-slate-800 pb-4"
        >
          {children}
        </h1>
      ),
      h2: ({ id, children }) => (
        <h2
          id={id}
          className="scroll-mt-24 text-2xl md:text-3xl font-bold text-slate-900 dark:text-white mt-10 mb-6"
        >
          {children}
        </h2>
      ),
      h3: ({ id, children }) => (
        <h3
          id={id}
          className="scroll-mt-24 text-xl md:text-2xl font-bold text-cyan-700 dark:text-cyan-400 mt-8 mb-4 flex items-center gap-2"
        >
          <ChevronRight className="w-5 h-5 shrink-0" />
          {children}
        </h3>
      ),
      h4: ({ id, children }) => (
        <h4
          id={id}
          className="scroll-mt-24 text-lg md:text-xl font-bold text-cyan-800 dark:text-cyan-200 mt-6 mb-3 pl-4 border-l-2 border-cyan-500/50 dark:border-cyan-500/30"
        >
          {children}
        </h4>
      ),
      h5: ({ id, children }) => (
        <h5
          id={id}
          className="scroll-mt-24 text-base md:text-lg font-bold text-slate-800 dark:text-slate-200 mt-4 mb-2"
        >
          {children}
        </h5>
      ),
      h6: ({ id, children }) => (
        <h6
          id={id}
          className="scroll-mt-24 text-sm font-bold text-slate-700 dark:text-slate-300 mt-3 mb-1"
        >
          {children}
        </h6>
      ),

      // 段落
      p: ({ children, node }) => {
        const hasOnlyMerkleTreeBuilder =
          node.children?.length === 1 && node.children[0]?.tagName === 'merkle-tree-builder';
        if (hasOnlyMerkleTreeBuilder) {
          return <MerkleTreeBuilder lang={lang} />;
        }

        const hasOnlyGasFeeCalculator =
          node.children?.length === 1 && node.children[0]?.tagName === 'gas-fee-calculator';
        if (hasOnlyGasFeeCalculator) {
          return <GasFeeCalculator lang={lang} />;
        }

        // 检测是否是纯图片段落
        const hasOnlyImages =
          node.children?.length > 0 &&
          node.children.every(
            (child) => child.tagName === 'img' || (child.type === 'text' && !child.value.trim())
          );
        if (hasOnlyImages) {
          return <div className="flex flex-wrap justify-center gap-2 my-6">{children}</div>;
        }
        return <p className="mb-4 text-slate-700 dark:text-slate-300 leading-7">{children}</p>;
      },

      // 链接
      a: ({ href, children }) => {
        const safeHref = resolveLinkHref(href);
        if (safeHref?.startsWith('#')) {
          const handleAnchorClick = (event) => {
            const rawId = safeHref.slice(1);
            if (!rawId) return;
            let decodedId = rawId;
            try {
              decodedId = decodeURIComponent(rawId);
            } catch {
              decodedId = rawId;
            }
            const target = document.getElementById(decodedId) || document.getElementById(rawId);
            if (target) {
              event.preventDefault();
              target.scrollIntoView({ behavior: 'smooth', block: 'start' });
              if (typeof window !== 'undefined' && window.history?.replaceState) {
                window.history.replaceState(null, '', `#${encodeURIComponent(decodedId)}`);
              }
            }
          };

          return (
            <a
              href={safeHref}
              onClick={handleAnchorClick}
              className="text-cyan-700 dark:text-cyan-400 hover:text-cyan-600 dark:hover:text-cyan-300 underline underline-offset-4 decoration-cyan-600/40 dark:decoration-cyan-500/30 transition-colors"
            >
              {children}
            </a>
          );
        }

        return (
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="text-cyan-700 dark:text-cyan-400 hover:text-cyan-600 dark:hover:text-cyan-300 underline underline-offset-4 decoration-cyan-600/40 dark:decoration-cyan-500/30 transition-colors inline-flex items-center gap-1"
          >
            {children} <ExternalLink className="w-3 h-3" />
          </a>
        );
      },

      // 图片
      img: ({
        src,
        alt,
        width,
        height,
        className,
        loading,
        decoding,
        style,
        node: _node,
        ...props
      }) => {
        const metadataKey = normalizeImageMetadataKey(src, imageMetadataBase);
        const dimensions =
          metadataKey && Object.hasOwn(imageMetadata, metadataKey)
            ? imageMetadata[metadataKey]
            : null;
        const imageWidth = width || dimensions?.width;
        const imageHeight = height || dimensions?.height;
        const imageStyle = style && typeof style === 'object' ? style : {};

        return (
          <span className="inline-flex m-1 align-middle">
            <img
              {...props}
              src={resolveImageSrc(src, basePath)}
              alt={alt || 'Image'}
              loading={loading || 'lazy'}
              decoding={decoding || 'async'}
              width={imageWidth || undefined}
              height={imageHeight || undefined}
              className={mergeClassNames('rounded-lg max-w-full h-auto shadow-lg', className)}
              style={{ maxHeight: '500px', ...imageStyle }}
            />
          </span>
        );
      },

      // 粗体
      strong: ({ children }) => (
        <strong className="text-slate-900 dark:text-white font-bold">{children}</strong>
      ),

      // 代码（块级代码由 pre 统一包裹，行内代码使用明暗高对比样式）
      code: ({ children, className }) => {
        if (className && className.includes('language-')) {
          return <code className={className}>{children}</code>;
        }
        return (
          <code className="bg-slate-100 dark:bg-slate-800 text-cyan-800 dark:text-cyan-300 px-1.5 py-0.5 rounded text-sm font-mono border border-slate-200 dark:border-slate-700">
            {children}
          </code>
        );
      },

      // pre 标签（包裹代码块）
      pre: ({ children, node }) => {
        const codeNode = node?.children?.[0];
        const codeText = extractNodeText(codeNode || node).replace(/\n$/, '');
        const classNames = codeNode?.properties?.className;
        const langClass = Array.isArray(classNames)
          ? classNames.find((cls) => String(cls).startsWith('language-'))
          : '';
        const codeLang = langClass ? String(langClass).replace('language-', '') : '';

        return (
          <div className="relative my-6 group">
            {codeLang && (
              <div className="absolute top-0 left-0 px-3 py-1 bg-slate-800 text-slate-300 text-xs font-mono rounded-tl-lg rounded-br-lg z-10">
                {codeLang}
              </div>
            )}
            <CopyButton text={codeText} />
            <pre className="bg-slate-900 dark:bg-slate-950 p-4 pt-10 rounded-lg font-mono text-sm border border-slate-300 dark:border-slate-800 text-emerald-300 dark:text-green-400 overflow-x-auto shadow-inner [&_code]:bg-transparent [&_code]:p-0 [&_code]:border-0 [&_code]:text-inherit">
              {children}
            </pre>
          </div>
        );
      },

      // 列表
      ul: ({ children }) => (
        <ul className="ml-2 mb-4 space-y-1 text-slate-700 dark:text-slate-300">{children}</ul>
      ),
      ol: ({ children }) => (
        <ol className="ml-2 mb-4 space-y-1 counter-reset-list text-slate-700 dark:text-slate-300">
          {children}
        </ol>
      ),
      li: ({ children, ordered, index }) => {
        if (ordered) {
          return (
            <li className="ml-4 flex gap-3 mb-1 text-slate-700 dark:text-slate-300">
              <span className="font-bold text-cyan-600 dark:text-cyan-500 shrink-0 font-mono">
                {(index ?? 0) + 1}.
              </span>
              <div className="flex-1">{children}</div>
            </li>
          );
        }
        return (
          <li className="ml-4 flex items-start gap-3 mb-1 text-slate-700 dark:text-slate-300">
            <div className="w-1.5 h-1.5 rounded-full bg-cyan-600 dark:bg-cyan-500 mt-2.5 shrink-0"></div>
            <div className="flex-1">{children}</div>
          </li>
        );
      },

      // 引用
      blockquote: ({ children }) => (
        <blockquote className="border-l-4 border-cyan-500/60 dark:border-cyan-500/30 bg-slate-100/80 dark:bg-slate-900/50 p-4 text-slate-700 dark:text-slate-400 rounded-r-lg my-4 text-base italic">
          {children}
        </blockquote>
      ),

      // 表格
      table: ({ children }) => (
        <div className="my-6 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
          <table className="w-full text-sm">{children}</table>
        </div>
      ),
      thead: ({ children }) => (
        <thead className="bg-slate-100 dark:bg-slate-800/80">{children}</thead>
      ),
      tbody: ({ children }) => (
        <tbody className="divide-y divide-slate-200 dark:divide-slate-800 [&_tr:nth-child(even)]:bg-slate-50 [&_tr:nth-child(odd)]:bg-white dark:[&_tr:nth-child(even)]:bg-slate-900/40 dark:[&_tr:nth-child(odd)]:bg-slate-900/20">
          {children}
        </tbody>
      ),
      tr: ({ children }) => <tr>{children}</tr>,
      th: ({ children, style, colSpan, rowSpan, scope }) => {
        const textAlign = getSafeTableTextAlign(style);
        return (
          <th
            colSpan={colSpan}
            rowSpan={rowSpan}
            scope={scope}
            style={textAlign ? { textAlign } : undefined}
            className={mergeClassNames(
              'px-4 py-3 text-slate-900 dark:text-slate-200 font-bold border-b border-slate-200 dark:border-slate-700',
              !textAlign && 'text-left'
            )}
          >
            {children}
          </th>
        );
      },
      td: ({ children, style, colSpan, rowSpan, headers }) => {
        const textAlign = getSafeTableTextAlign(style);
        return (
          <td
            colSpan={colSpan}
            rowSpan={rowSpan}
            headers={headers}
            style={textAlign ? { textAlign } : undefined}
            className="px-4 py-3 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800"
          >
            {children}
          </td>
        );
      },

      // 水平线
      hr: () => <hr className="my-8 border-slate-200 dark:border-slate-800" />,

      // 分隔
      br: () => <br />,

      'merkle-tree-builder': () => <MerkleTreeBuilder lang={lang} />,
      'gas-fee-calculator': () => <GasFeeCalculator lang={lang} />,
    };
  }, [basePath, imageMetadata, imageMetadataBase, lang]);

  return (
    <div className="font-sans text-base text-slate-700 dark:text-slate-300 markdown-content">
      <Markdown
        remarkPlugins={REMARK_PLUGINS}
        rehypePlugins={REHYPE_PLUGINS}
        components={components}
      >
        {content}
      </Markdown>
    </div>
  );
};

const MarkdownRenderer = memo(MarkdownRendererInner);
export default MarkdownRenderer;
