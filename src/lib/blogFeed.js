// Blogs: the latest published articles of the owner's blog, shown as a list in
// the widget. The widget is a shop window only. Every article lives on the
// owner's own blog (for example https://blog.example.com/<slug>/), and each
// item links there, so the article page is what search engines index.
//
// The list arrives with the public widget settings (settings.blog), so no
// extra request is made. Everything is validated here because it comes from
// stored data and is shown on third-party websites.

export const MAX_POSTS = 5;

const HTTPS_URL = /^https:\/\/[^\s"'<>]+$/i;

const text = (value, max) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

function httpsUrl(value) {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!HTTPS_URL.test(raw) || raw.length > 2048) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
    return parsed;
  } catch {
    return null;
  }
}

function isoDate(value) {
  if (typeof value !== 'string' || !value) return '';
  const time = Date.parse(value);
  return Number.isNaN(time) ? '' : new Date(time).toISOString();
}

/**
 * The owner's blog and its latest published articles, or null when the blog
 * is switched off for the widget or not connected yet.
 *
 * An article is shown only with a title and an https address on the blog's
 * own host: the widget never links visitors anywhere the blog does not live.
 */
export function readBlogFeed(settings) {
  const raw = settings?.blog;
  if (!raw || typeof raw !== 'object' || raw.enabled !== true) return null;
  const blog = httpsUrl(raw.blog_url);
  if (!blog) return null;

  const rows = Array.isArray(raw.posts) ? raw.posts : [];
  const seen = new Set();
  const posts = [];
  for (const row of rows) {
    if (posts.length >= MAX_POSTS) break;
    if (!row || typeof row !== 'object') continue;
    const title = text(row.title, 120);
    const link = httpsUrl(row.url);
    if (!title || !link || link.host !== blog.host || seen.has(link.href)) continue;
    seen.add(link.href);
    const image = httpsUrl(row.image_url);
    posts.push({
      title,
      excerpt: text(row.excerpt, 220),
      url: link.href,
      publishedAt: isoDate(row.published_at),
      imageUrl: image ? image.href : '',
      imageAlt: text(row.image_alt, 120),
    });
  }
  return { blogUrl: blog.href, posts };
}

/** "Dec 18, 2026" in the visitor's language, or '' for a missing date. */
export function formatPostDate(iso, locale) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

// Local preview only: ?dev=true&blogDemo=1 on localhost shows sample articles
// without a backend setting, so the list can be checked by eye. Ignored on any
// real website.
export function readDevBlogFeed(search, hostname) {
  if (!['localhost', '127.0.0.1'].includes(hostname)) return null;
  const params = new URLSearchParams(search);
  if (params.get('dev') !== 'true' || params.get('blogDemo') !== '1') return null;
  const empty = params.get('blogEmpty') === '1';
  return readBlogFeed({
    blog: {
      enabled: true,
      blog_url: 'https://blog.example.com/',
      posts: empty ? [] : [
        { title: 'Small business tax deadlines for 2027', excerpt: 'Every federal filing date a small business owner needs this year, in one place.', url: 'https://blog.example.com/small-business-tax-deadlines-2027/', published_at: '2026-12-18T15:00:00Z' },
        { title: 'Year-end payroll checklist', excerpt: 'Five things to check before you run the last payroll of the year.', url: 'https://blog.example.com/year-end-payroll-checklist/', published_at: '2026-12-11T15:00:00Z' },
        { title: 'When should a sole proprietor become an S corporation?', excerpt: 'How the numbers work, and the questions to ask before you change your business structure.', url: 'https://blog.example.com/sole-proprietor-to-s-corporation/', published_at: '2026-12-04T15:00:00Z' },
      ],
    },
  });
}
