/**
 * cfScraper.js
 * On-demand scraper for Codeforces problem statements and editorials.
 *
 * CF does not expose statements via API — they live in the HTML of each problem page.
 * We scrape once, then store permanently in the CFProblem MongoDB document.
 *
 * Scraping is intentional educational use; we respect a 2-second minimum between
 * requests via the caller (cfController) and include a User-Agent identifying the tool.
 */

const { parse } = require('node-html-parser');

const CF_BASE = 'https://codeforces.com';
const FETCH_TIMEOUT_MS = 20000;

/**
 * Convert HTML node inner text to clean readable text,
 * preserving newlines and stripping scripts/styles.
 */
const htmlToText = (html) => {
  if (!html) return '';
  return html
    // Remove script and style content
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    // Replace block elements with newlines
    .replace(/<\/?(p|div|br|li|h[1-6]|section)[^>]*>/gi, '\n')
    // Remove remaining tags
    .replace(/<[^>]+>/g, '')
    // Decode HTML entities
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    // Collapse excess blank lines
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

/**
 * Fetch raw HTML from a URL with a timeout.
 */
const fetchHtml = async (url) => {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'cf-hint-engine/1.0 (educational-use)',
      'Accept': 'text/html'
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }

  return res.text();
};

/**
 * Scrape the problem statement and sample test cases from the CF problem page.
 *
 * @param {number} contestId
 * @param {string} index     - e.g. "A", "B1"
 * @returns {{ statement: string, sampleTestCases: Array<{input:string,output:string}> }}
 */
const scrapeStatement = async (contestId, index) => {
  const url = `${CF_BASE}/contest/${contestId}/problem/${index.toUpperCase()}`;

  let html;
  try {
    html = await fetchHtml(url);
  } catch (err) {
    // Try the problemset URL as fallback
    const fallbackUrl = `${CF_BASE}/problemset/problem/${contestId}/${index.toUpperCase()}`;
    html = await fetchHtml(fallbackUrl);
  }

  const root = parse(html);

  // --- Statement ---
  const stmtDiv = root.querySelector('.problem-statement');
  let statement = '';

  if (stmtDiv) {
    // Remove the title header (already stored as `name`)
    const titleEl = stmtDiv.querySelector('.title');
    if (titleEl) titleEl.remove();

    // Extract each section: problem body, input spec, output spec, note
    const sections = [];

    const bodyDiv = stmtDiv.querySelector('.problem-statement > div:not(.sample-tests):not(.note)');
    if (bodyDiv) {
      sections.push(htmlToText(bodyDiv.innerHTML));
    }

    const inputSpec = stmtDiv.querySelector('.input-specification');
    if (inputSpec) {
      sections.push('Input:\n' + htmlToText(inputSpec.innerHTML));
    }

    const outputSpec = stmtDiv.querySelector('.output-specification');
    if (outputSpec) {
      sections.push('Output:\n' + htmlToText(outputSpec.innerHTML));
    }

    const note = stmtDiv.querySelector('.note');
    if (note) {
      sections.push('Note:\n' + htmlToText(note.innerHTML));
    }

    // Fallback: take everything if section selectors all fail
    statement = sections.filter(Boolean).join('\n\n') || htmlToText(stmtDiv.innerHTML);
  } else {
    // Raw fallback: strip all HTML from entire body
    const body = root.querySelector('body');
    statement = body ? htmlToText(body.innerHTML).substring(0, 3000) : 'Statement unavailable.';
  }

  // --- Sample test cases ---
  const sampleTestCases = [];
  const sampleDiv = root.querySelector('.sample-tests');
  if (sampleDiv) {
    const inputs = sampleDiv.querySelectorAll('.input pre');
    const outputs = sampleDiv.querySelectorAll('.output pre');
    const count = Math.min(inputs.length, outputs.length);
    for (let i = 0; i < count; i++) {
      sampleTestCases.push({
        input: htmlToText(inputs[i].innerHTML),
        output: htmlToText(outputs[i].innerHTML)
      });
    }
  }

  return { statement: statement.trim(), sampleTestCases };
};

/**
 * Try to find and scrape the editorial for a given contest.
 * CF editorials are blog posts linked from the contest page.
 *
 * Returns editorial text, or null if not found.
 *
 * @param {number} contestId
 * @returns {Promise<string|null>}
 */
const scrapeEditorial = async (contestId) => {
  try {
    // The contest page lists materials including the editorial blog post link
    const contestPageUrl = `${CF_BASE}/contest/${contestId}`;
    const html = await fetchHtml(contestPageUrl);
    const root = parse(html);

    // Look for "Tutorial" or "Editorial" link in the sidebar or materials section
    let editorialUrl = null;

    const allLinks = root.querySelectorAll('a');
    for (const link of allLinks) {
      const text = link.text.toLowerCase().trim();
      const href = link.getAttribute('href') || '';
      if ((text.includes('editorial') || text.includes('tutorial')) && href.includes('/blog/entry/')) {
        editorialUrl = href.startsWith('http') ? href : `${CF_BASE}${href}`;
        break;
      }
    }

    if (!editorialUrl) {
      return null; // No editorial link found
    }

    // Fetch the editorial blog post
    const editorialHtml = await fetchHtml(editorialUrl);
    const editorialRoot = parse(editorialHtml);

    // Blog post content lives in .ttypography or .blog-entry
    const contentEl =
      editorialRoot.querySelector('.ttypography') ||
      editorialRoot.querySelector('.blog-entry .content') ||
      editorialRoot.querySelector('.entry-content');

    if (!contentEl) return null;

    const text = htmlToText(contentEl.innerHTML);
    // Cap at 8000 chars to stay within LLM context budget
    return text.substring(0, 8000).trim() || null;
  } catch (err) {
    console.warn(`⚠️ Editorial scrape failed for contest ${contestId}:`, err.message);
    return null;
  }
};

module.exports = { scrapeStatement, scrapeEditorial };
