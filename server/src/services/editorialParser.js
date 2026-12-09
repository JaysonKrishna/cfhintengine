/**
 * editorialParser.js
 * Pure (no I/O) helpers that turn a Codeforces editorial blog post (HTML, as returned by
 * the official `blogEntry.view` API) into a per-problem, code-free editorial context:
 *
 *   {
 *     text:  string    // tutorial prose for ONE problem, with every code block removed
 *     hints: string[]  // author-written "Hint 1", "Hint 2", ... spoilers, in order
 *   }
 *
 * Code is stripped at parse time so raw solution code can never reach the LLM prompt,
 * the database, or the user — the guardrail is the second line of defence, not the first.
 */

const { parse } = require('node-html-parser');

// Spoiler titles whose content is never useful as a hint (polls, ratings, raw code).
const DROP_SPOILER_TITLE = /(rate|rating|feedback|poll|quality|difficulty prediction|code|implementation|c\+\+|python|java|kotlin|rust|pascal|source)/i;
const HINT_SPOILER_TITLE = /^\s*hint\s*#?\s*(\d+)?\s*:?\s*$/i;
const PLACEHOLDER = /tutorial is loading/i;

// Minimum amount of prose (chars) for an editorial section to count as "available".
const MIN_EDITORIAL_CHARS = 80;

const decodeEntities = (s) => s
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"')
  .replace(/&#39;|&apos;/g, "'")
  .replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
  .replace(/&amp;/g, '&');

/** HTML fragment → readable plain text (block elements become newlines, LaTeX $$$ → $). */
const htmlToText = (html) => {
  if (!html) return '';
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<li[^>]*>/gi, '\n- ')
      .replace(/<\/?(p|div|br|ul|ol|h[1-6]|section|tr|table|blockquote)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\$\$\$/g, '$')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

/** Remove every <pre>/<code> block — these hold solution code in CF editorials. */
const stripCode = (html) => html
  .replace(/<pre[\s\S]*?<\/pre>/gi, '')
  .replace(/<code[\s\S]*?<\/code>/gi, '');

/** Extract the numeric blog entry id from a Codeforces blog URL or a raw id. */
const parseBlogEntryId = (input) => {
  if (input === undefined || input === null) return null;
  const s = String(input).trim();
  if (/^\d+$/.test(s)) return Number(s);
  const m = s.match(/codeforces\.(?:com|ml|net)\/blog\/entry\/(\d+)/i) || s.match(/^\/?blog\/entry\/(\d+)/i);
  return m ? Number(m[1]) : null;
};

/**
 * Find every "problem header" link in the editorial, i.e. an <a> pointing at a CF problem.
 * Returns [{ start, contestId, index }] in document order.
 */
const findProblemAnchors = (html) => {
  const anchors = [];
  const re = /<a\b[^>]*href="(?:https?:\/\/[^"]*codeforces\.[a-z]+)?\/(?:contest|gym)\/(\d+)\/problem\/([A-Za-z]\d?)"[^>]*>([\s\S]*?)<\/a>|<a\b[^>]*href="(?:https?:\/\/[^"]*codeforces\.[a-z]+)?\/problemset\/problem\/(\d+)\/([A-Za-z]\d?)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    anchors.push({
      start: m.index,
      contestId: Number(m[1] || m[4]),
      index: (m[2] || m[5]).toUpperCase(),
      text: htmlToText(m[3] || m[6] || '')
    });
  }
  return anchors;
};

/**
 * Slice out the HTML section of the editorial that belongs to one problem.
 * A section starts at the first "header" link to that problem and ends at the next header
 * link to a *different* problem. Header links are links whose text looks like "1397A - Name"
 * or "A. Name"; if the editorial uses none, any problem link is treated as a header.
 *
 * Editorials of combined Div.1/Div.2 rounds list problems under the sibling contest id,
 * so when no link matches the exact contest we fall back to matching by problem name.
 */
const extractProblemSection = (html, { contestId, index, name }) => {
  const all = findProblemAnchors(html);
  if (all.length === 0) return null;

  const looksLikeHeader = (a) => /^\s*(\d+\s*)?[A-Z]\d?\s*[-–—.:]/.test(a.text) || (name && a.text.toLowerCase().includes(name.toLowerCase()));
  const headers = all.some(looksLikeHeader) ? all.filter(looksLikeHeader) : all;

  const key = (a) => `${a.contestId}:${a.index}`;
  const idx = String(index).toUpperCase();
  let target = headers.find((a) => a.contestId === Number(contestId) && a.index === idx);
  if (!target && name) {
    const lc = name.toLowerCase();
    target = headers.find((a) => a.text.toLowerCase().includes(lc));
  }
  if (!target) return null;

  const next = headers.find((a) => a.start > target.start && key(a) !== key(target));
  return html.slice(target.start, next ? next.start : html.length);
};

/**
 * Turn a problem's editorial section HTML into { text, hints }.
 */
const summarizeSection = (sectionHtml) => {
  const root = parse(stripCode(sectionHtml));
  const hints = [];

  // Spoilers: collect author hints, drop code/poll spoilers, label the rest.
  for (const spoiler of root.querySelectorAll('.spoiler')) {
    const titleEl = spoiler.querySelector('.spoiler-title');
    const title = titleEl ? htmlToText(titleEl.innerHTML) : '';
    const contentEl = spoiler.querySelector('.spoiler-content');
    const content = contentEl ? htmlToText(contentEl.innerHTML) : '';

    const hintMatch = title.match(HINT_SPOILER_TITLE);
    if (hintMatch && content && !PLACEHOLDER.test(content)) {
      hints.push({ order: hintMatch[1] ? Number(hintMatch[1]) : hints.length + 1, text: content });
      spoiler.remove();
    } else if (DROP_SPOILER_TITLE.test(title) && !/^\s*solution\b/i.test(title) && !/^\s*tutorial\b/i.test(title)) {
      spoiler.remove();
    } else if (titleEl) {
      titleEl.set_content(`[${title}] `);
    }
  }

  // Drop the dynamic "Tutorial is loading..." placeholder (CF loads it client-side).
  for (const ph of root.querySelectorAll('.problemTutorial')) ph.remove();

  const text = htmlToText(root.innerHTML)
    .split('\n')
    .filter((line) => !PLACEHOLDER.test(line))
    // The first line is the problem header link ("1397A - Juggling Letters") — not useful prose.
    .filter((line, i) => !(i === 0 && /^\s*\d*\s*[A-Z]\d?\s*[-–—.:]/.test(line)))
    .join('\n')
    .replace(/\[[^\]]*\]\s*(?=\n|$)/g, '') // spoiler labels left with no content
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    text,
    hints: hints.sort((a, b) => a.order - b.order).map((h) => h.text)
  };
};

/**
 * Full pipeline: editorial blog HTML → per-problem { text, hints } or null when the
 * editorial has no usable prose for this problem (e.g. only code, or "Tutorial is loading").
 */
const parseEditorialForProblem = (blogHtml, problem) => {
  if (!blogHtml) return null;
  const section = extractProblemSection(blogHtml, problem);
  if (!section) return null;
  const { text, hints } = summarizeSection(section);
  if (text.length < MIN_EDITORIAL_CHARS && hints.length === 0) return null;
  return { text: text.substring(0, 6000), hints: hints.slice(0, 6).map((h) => h.substring(0, 1500)) };
};

/** True when the blog post links to at least one problem of the given contest. */
const blogCoversContest = (blogHtml, contestId) =>
  findProblemAnchors(blogHtml || '').some((a) => a.contestId === Number(contestId));

module.exports = {
  htmlToText,
  stripCode,
  parseBlogEntryId,
  findProblemAnchors,
  extractProblemSection,
  summarizeSection,
  parseEditorialForProblem,
  blogCoversContest,
  MIN_EDITORIAL_CHARS
};
