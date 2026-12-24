import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_POSTS, formatPostDate, readBlogFeed, readDevBlogFeed } from '../src/lib/blogFeed.js';

const BLOG = 'https://blog.example.com/';
const post = (slug, extra = {}) => ({ title: `Post ${slug}`, url: `${BLOG}${slug}/`, ...extra });
const feed = (blog) => readBlogFeed({ blog });

test('no feed when the blog is off, missing or has no safe address', () => {
  assert.equal(readBlogFeed(undefined), null);
  assert.equal(readBlogFeed({}), null);
  assert.equal(feed({ enabled: false, blog_url: BLOG, posts: [post('a')] }), null);
  assert.equal(feed({ enabled: 'true', blog_url: BLOG }), null);
  assert.equal(feed({ enabled: true }), null);
  assert.equal(feed({ enabled: true, blog_url: 'http://blog.example.com/' }), null);
  assert.equal(feed({ enabled: true, blog_url: 'javascript:alert(1)' }), null);
  assert.equal(feed({ enabled: true, blog_url: 'https://user:pass@blog.example.com/' }), null);
});

test('an enabled blog with no articles yet is still shown', () => {
  assert.deepEqual(feed({ enabled: true, blog_url: BLOG }), { blogUrl: BLOG, posts: [] });
  assert.deepEqual(feed({ enabled: true, blog_url: BLOG, posts: 'nope' }), { blogUrl: BLOG, posts: [] });
});

test('reads articles and keeps their order', () => {
  const result = feed({
    enabled: true,
    blog_url: BLOG,
    posts: [
      post('one', { excerpt: '  Short   summary ', published_at: '2026-12-18T15:00:00Z', image_url: 'https://cdn.example.com/a.jpg', image_alt: 'Desk' }),
      post('two'),
    ],
  });
  assert.equal(result.posts.length, 2);
  assert.deepEqual(result.posts[0], {
    title: 'Post one',
    excerpt: 'Short summary',
    url: `${BLOG}one/`,
    publishedAt: '2026-12-18T15:00:00.000Z',
    imageUrl: 'https://cdn.example.com/a.jpg',
    imageAlt: 'Desk',
  });
  assert.equal(result.posts[1].url, `${BLOG}two/`);
  assert.equal(result.posts[1].excerpt, '');
  assert.equal(result.posts[1].publishedAt, '');
});

test('links only to the blog itself, over https', () => {
  const result = feed({
    enabled: true,
    blog_url: BLOG,
    posts: [
      post('ok'),
      { title: 'Elsewhere', url: 'https://evil.example/phish/' },
      { title: 'Plain http', url: 'http://blog.example.com/x/' },
      { title: 'Script', url: 'javascript:alert(1)' },
      { title: '', url: `${BLOG}untitled/` },
      { title: 'No address' },
      null,
      'text',
    ],
  });
  assert.deepEqual(result.posts.map(p => p.url), [`${BLOG}ok/`]);
});

test('accepts a blog that lives under a path on the main site', () => {
  const result = feed({ enabled: true, blog_url: 'https://example.com/blog/', posts: [{ title: 'A', url: 'https://example.com/blog/a/' }] });
  assert.equal(result.posts.length, 1);
});

test('drops duplicates, caps the list and ignores unsafe images', () => {
  const many = Array.from({ length: 9 }, (_, i) => post(String(i)));
  assert.equal(feed({ enabled: true, blog_url: BLOG, posts: many }).posts.length, MAX_POSTS);
  const dup = feed({ enabled: true, blog_url: BLOG, posts: [post('a'), post('a'), post('b')] });
  assert.deepEqual(dup.posts.map(p => p.url), [`${BLOG}a/`, `${BLOG}b/`]);
  const img = feed({ enabled: true, blog_url: BLOG, posts: [post('a', { image_url: 'http://cdn.example.com/a.jpg' })] });
  assert.equal(img.posts[0].imageUrl, '');
});

test('trims long text', () => {
  const result = feed({ enabled: true, blog_url: BLOG, posts: [post('a', { title: 'x'.repeat(500), excerpt: 'y'.repeat(500) })] });
  assert.equal(result.posts[0].title.length, 120);
  assert.equal(result.posts[0].excerpt.length, 220);
});

test('formats dates and tolerates bad ones', () => {
  assert.equal(formatPostDate('2026-12-18T15:00:00Z', 'en-US'), 'Dec 18, 2026');
  assert.equal(formatPostDate('', 'en-US'), '');
  assert.equal(formatPostDate('not a date', 'en-US'), '');
  assert.equal(feed({ enabled: true, blog_url: BLOG, posts: [post('a', { published_at: 'soon' })] }).posts[0].publishedAt, '');
});

test('dev preview works only on localhost with dev=true and blogDemo=1', () => {
  assert.equal(readDevBlogFeed('?dev=true&blogDemo=1', 'localhost').posts.length, 3);
  assert.equal(readDevBlogFeed('?dev=true&blogDemo=1&blogEmpty=1', '127.0.0.1').posts.length, 0);
  assert.equal(readDevBlogFeed('?dev=true&blogDemo=1', 'example.com'), null);
  assert.equal(readDevBlogFeed('?blogDemo=1', 'localhost'), null);
  assert.equal(readDevBlogFeed('?dev=true', 'localhost'), null);
});
