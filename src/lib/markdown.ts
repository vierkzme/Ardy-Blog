import { Marked, type RendererThis, type Tokens } from 'marked';
import sanitizeHtml, { type IOptions } from 'sanitize-html';
import { slugify } from './validation';

export interface TocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface RenderedMarkdown {
  html: string;
  toc: TocItem[];
  wordCount: number;
  readingTimeMinutes: number;
}

const WORDS_PER_MINUTE = 200;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function calculateReadingStats(markdown: string): {
  wordCount: number;
  readingTimeMinutes: number;
} {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_~\-|]/g, ' ')
    .trim();

  const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
  const readingTimeMinutes = Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
  return { wordCount: words, readingTimeMinutes };
}

const SANITIZE_OPTIONS: IOptions = {
  allowedTags: [
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'p',
    'br',
    'hr',
    'blockquote',
    'pre',
    'code',
    'ul',
    'ol',
    'li',
    'strong',
    'b',
    'em',
    'i',
    'del',
    's',
    'a',
    'img',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
    'div',
    'span',
    'kbd',
    'mark',
    'sup',
    'sub',
  ],
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
    h1: ['id'],
    h2: ['id'],
    h3: ['id'],
    h4: ['id'],
    h5: ['id'],
    h6: ['id'],
    div: ['class', 'data-language'],
    code: ['class'],
    th: ['align'],
    td: ['align'],
  },
  allowedClasses: {
    div: ['code-block'],
    code: [/^language-[a-z0-9+#.-]+$/i],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: {
    img: ['http', 'https'],
  },
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  transformTags: {
    a: (_tagName, attribs) => {
      const href = attribs.href ?? '';
      const isExternal = /^https?:\/\//i.test(href);
      return {
        tagName: 'a',
        attribs: {
          ...attribs,
          ...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {}),
        },
      };
    },
    img: (_tagName, attribs) => ({
      tagName: 'img',
      attribs: {
        ...attribs,
        loading: 'lazy',
      },
    }),
  },
};

export function renderMarkdown(markdown: string): RenderedMarkdown {
  const toc: TocItem[] = [];
  const usedIds = new Map<string, number>();

  const instance = new Marked({
    gfm: true,
    breaks: false,
  });

  instance.use({
    renderer: {
      heading(this: RendererThis, token: Tokens.Heading): string {
        const inlineHtml = this.parser.parseInline(token.tokens);
        const plainText = stripHtmlTags(inlineHtml);
        const baseId = slugify(plainText) || `section-${token.depth}`;
        const count = usedIds.get(baseId) ?? 0;
        usedIds.set(baseId, count + 1);
        const id = count === 0 ? baseId : `${baseId}-${count + 1}`;

        if (token.depth === 2 || token.depth === 3) {
          toc.push({
            id,
            text: plainText,
            level: token.depth,
          });
        }

        return `<h${token.depth} id="${id}">${inlineHtml}</h${token.depth}>\n`;
      },

      code(token: Tokens.Code): string {
        const rawLang = (token.lang ?? '').trim().split(/\s+/)[0] ?? '';
        const safeLang = /^[a-z0-9+#.-]{1,24}$/i.test(rawLang)
          ? rawLang.toLowerCase()
          : 'text';
        const codeContent = token.escaped ? token.text : escapeHtml(token.text);

        return `<div class="code-block" data-language="${safeLang}"><pre><code class="language-${safeLang}">${codeContent}</code></pre></div>\n`;
      },
    },
  });

  const rawHtml = instance.parse(markdown, { async: false });
  const sanitizedHtml = sanitizeHtml(rawHtml, SANITIZE_OPTIONS);
  const { wordCount, readingTimeMinutes } = calculateReadingStats(markdown);

  return {
    html: sanitizedHtml,
    toc,
    wordCount,
    readingTimeMinutes,
  };
}
