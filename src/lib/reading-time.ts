const WORDS_PER_MINUTE = 200;

/**
 * Estimates word count and reading time in minutes from raw Markdown content.
 */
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
