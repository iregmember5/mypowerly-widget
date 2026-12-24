import { formatPostDate } from '../lib/blogFeed';

const cardClass = 'group flex items-start gap-3 rounded-[14px] border border-[#4f8aaa] bg-[#e8f2fb] p-4 text-left text-[#0b1d51] transition-colors hover:bg-[#dcebf9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b3c81]';

function Arrow() {
  return (
    <svg aria-hidden="true" className="mt-0.5 shrink-0 text-[#0b3c81] transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

/**
 * The owner's latest published articles. Each one opens the real article page
 * on the owner's blog in the visitor's own tab, the same as the site's own
 * Blog link would.
 */
export default function BlogPosts({ feed }) {
  const locale = typeof navigator !== 'undefined' ? navigator.language : undefined;
  const { blogUrl, posts } = feed;

  return (
    <section aria-labelledby="blog-posts-title" className="flex flex-1 flex-col gap-4 text-[#0b1d51]">
      <div className="space-y-1">
        <h2 id="blog-posts-title" className="text-[29px] font-bold leading-[1.16] text-[#111a3a]">Blogs</h2>
        <p className="text-[15px] leading-[1.4] text-[#1f2937]">
          {posts.length ? 'Our latest articles.' : 'Articles from our blog will appear here.'}
        </p>
      </div>

      {posts.length > 0 ? (
        <ul className="space-y-3" aria-label="Latest articles">
          {posts.map(post => {
            const date = formatPostDate(post.publishedAt, locale);
            return (
              <li key={post.url}>
                <a href={post.url} target="_top" className={cardClass}>
                  {post.imageUrl && (
                    <img
                      src={post.imageUrl}
                      alt={post.imageAlt}
                      width="56"
                      height="56"
                      loading="lazy"
                      className="h-14 w-14 shrink-0 rounded-lg object-cover"
                      onError={event => { event.currentTarget.style.display = 'none'; }}
                    />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-bold leading-snug">{post.title}</span>
                    {post.excerpt && <span className="mt-1 line-clamp-2 block text-sm leading-5 text-[#334155]">{post.excerpt}</span>}
                    {date && (
                      <time dateTime={post.publishedAt} className="mt-2 block text-xs font-medium text-[#64748b]">
                        {date}
                      </time>
                    )}
                  </span>
                  <Arrow />
                </a>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="rounded-[14px] border border-[#4f8aaa] bg-[#e8f2fb] p-5">
          <p className="font-bold">No articles yet.</p>
          <p className="mt-2 text-sm leading-6 text-[#334155]">New articles are listed here as soon as they are published.</p>
        </div>
      )}

      <a
        href={blogUrl}
        target="_top"
        className="mt-auto flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#0b3c81] px-3 py-2.5 text-sm font-bold text-white hover:bg-[#082f67] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b3c81]"
      >
        {posts.length ? 'See all articles' : 'Visit our blog'}
        <svg aria-hidden="true" width="22" height="14" viewBox="0 0 26 16" fill="none" stroke="#f5a623" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 8h20M16 2l6 6-6 6" />
        </svg>
      </a>
    </section>
  );
}
