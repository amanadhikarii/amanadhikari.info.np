const manifestUrl = 'posts/index.json';
const API_BASE = 'https://aman-blog-admin-api.amanadhikari373.workers.dev';
const AUTHOR_NAME = 'Aman Adhikari';
const AUTHOR_PHOTO = '../assets/profile.jpg';
function formatPublished(article) {
  const value = article.publishedAt || article.date;
  if (!value) return 'Date unavailable';
  const date = new Date(value.length === 10 ? value + 'T12:00:00+05:45' : value);
  if (Number.isNaN(date.getTime())) return safeText(value);
  const datePart = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kathmandu' }).format(date);
  const timePart = article.publishedAt ? new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kathmandu' }).format(date) + ' NPT' : '';
  return datePart + (timePart ? ' · ' + timePart : '');
}
function authorMarkup(article) {
  return '<div class="blog-author"><img src="' + AUTHOR_PHOTO + '" alt="" loading="lazy"><span><strong>' + AUTHOR_NAME + '</strong><small>' + formatPublished(article) + '</small></span></div>';
}
async function loadCardViews() {
  const cards = [...document.querySelectorAll('[data-view-count]')];
  await Promise.all(cards.map(async (item) => {
    try {
      const response = await fetch(API_BASE + '/api/views/' + encodeURIComponent(item.dataset.viewCount));
      if (!response.ok) { item.textContent = 'Views unavailable'; return; }
      const data = await response.json();
      item.textContent = Number(data.views || 0).toLocaleString() + ' views';
    } catch { item.textContent = 'Views unavailable'; }
  }));
}
function getVisitorId() {
  let id = localStorage.getItem('aa_blog_visitor_id');
  if (!id) {
    id = crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2) + '-' + Math.random().toString(36).slice(2);
    localStorage.setItem('aa_blog_visitor_id', id);
  }
  return id;
}
async function recordArticleView(slug) {
  const response = await fetch(API_BASE + '/api/views/' + encodeURIComponent(slug), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ visitorId: getVisitorId() })
  });
  if (!response.ok) throw new Error('Views unavailable');
  return response.json();
}
const blogList = document.getElementById('blogList');
const searchInput = document.getElementById('blogSearch');
const tagFilters = document.getElementById('tagFilters');
const emptyMessage = document.getElementById('blogEmpty');
let articles = [];
let activeTag = 'All';
let featuredSlug = '';

function safeText(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}

function renderFeaturedArticle() {
  const wrap = document.getElementById('featuredWrap');
  if (!wrap || !articles.length) return;
  const article = articles[0];
  featuredSlug = article.slug;
  document.getElementById('featuredTitle').textContent = article.title || 'Featured article';
  document.getElementById('featuredSummary').textContent = article.summary || '';
  document.getElementById('featuredDate').textContent = formatPublished(article);
  document.getElementById('featuredReadingTime').textContent = article.readingTime || '5 min read';
  document.getElementById('featuredLink').href = 'post.html?slug=' + encodeURIComponent(article.slug);
  wrap.hidden = false;
}

function renderArticles() {
  if (!blogList) return;
  const query = (searchInput?.value || '').trim().toLowerCase();
  const sourceArticles = (!query && activeTag === 'All') ? articles.filter((article) => article.slug !== featuredSlug) : articles;
  const filtered = sourceArticles.filter((article) => {
    const matchesTag = activeTag === 'All' || (article.tags || []).includes(activeTag);
    const searchable = [article.title, article.summary, ...(article.tags || [])].join(' ').toLowerCase();
    return matchesTag && searchable.includes(query);
  });

  blogList.innerHTML = filtered.map((article) => `
    <article class="blog-card">
      ${authorMarkup(article)}
      <h3>${safeText(article.title)}</h3>
      <p>${safeText(article.summary)}</p>
      <div class="blog-card-details"><span>${safeText(article.readingTime || '5 min read')}</span><span class="view-count" data-view-count="${safeText(article.slug)}">Loading views…</span></div>
      <div class="tag-list">${(article.tags || []).map((tag) => `<span>${safeText(tag)}</span>`).join('')}</div>
      <a class="blog-read" href="post.html?slug=${encodeURIComponent(article.slug)}">Read article ↗</a>
    </article>`).join('');

  emptyMessage.hidden = filtered.length > 0;
  if (!filtered.length) blogList.innerHTML = '';
  else loadCardViews();
}

function renderFilters() {
  const tags = ['All', ...new Set(articles.flatMap((article) => article.tags || []))];
  tagFilters.innerHTML = tags.map((tag) => `<button class="tag-filter ${tag === activeTag ? 'active' : ''}" type="button" data-tag="${safeText(tag)}" aria-pressed="${tag === activeTag}">${safeText(tag)}</button>`).join('');
  tagFilters.querySelectorAll('button').forEach((button) => {
    button.addEventListener('click', () => {
      activeTag = button.dataset.tag;
      renderFilters();
      renderArticles();
    });
  });
}

async function loadBlogList() {
  try {
    const response = await fetch(manifestUrl);
    if (!response.ok) throw new Error('Could not load the article list.');
    articles = await response.json();
    articles.sort((a, b) => String(b.publishedAt || b.date).localeCompare(String(a.publishedAt || a.date)));
    renderFeaturedArticle();
    renderFilters();
    renderArticles();
  } catch (error) {
    blogList.innerHTML = '<p class="blog-loading">Articles could not be loaded. Please refresh the page.</p>';
  }
}

function renderArticleExtras(article, posts) {
  const currentUrl = window.location.href;
  const shareUrl = new URL('share/' + encodeURIComponent(article.slug) + '/', window.location.href).href;
  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedTitle = encodeURIComponent(article.title || 'Article by Aman Adhikari');
  const shareLinks = {
    shareWhatsApp: 'https://wa.me/?text=' + encodedTitle + '%20' + encodedUrl,
    shareLinkedIn: 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodedUrl,
    shareFacebook: 'https://www.facebook.com/sharer/sharer.php?u=' + encodedUrl
  };
  Object.entries(shareLinks).forEach(([id, url]) => {
    const link = document.getElementById(id);
    if (link) link.href = url;
  });
  const copyButton = document.getElementById('copyArticleLink');
  const copyStatus = document.getElementById('copyLinkStatus');
  copyButton?.addEventListener('click', async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const field = document.createElement('textarea');
        field.value = shareUrl;
        field.setAttribute('readonly', '');
        field.style.position = 'absolute';
        field.style.left = '-9999px';
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand('copy');
        field.remove();
        if (!copied) throw new Error('Copy unavailable');
      }
      copyStatus.textContent = 'Article link copied.';
    } catch {
      copyStatus.textContent = 'Could not copy automatically. You can copy the page address from your browser.';
    }
  });

  const currentTags = new Set(article.tags || []);
  const related = posts
    .filter((post) => post.slug !== article.slug)
    .map((post) => ({ post, matches: (post.tags || []).filter((tag) => currentTags.has(tag)).length }))
    .filter((item) => item.matches > 0)
    .sort((a, b) => b.matches - a.matches || String(b.post.publishedAt || b.post.date).localeCompare(String(a.post.publishedAt || a.post.date)))
    .slice(0, 3);
  const section = document.getElementById('relatedSection');
  const grid = document.getElementById('relatedArticles');
  if (!section || !grid || !related.length) return;
  grid.innerHTML = related.map(({ post }) => `
    <article class="related-card">
      <p class="related-date">${safeText(formatPublished(post))}</p>
      <h3>${safeText(post.title || 'Untitled article')}</h3>
      <p>${safeText(post.summary || '')}</p>
      <div class="related-tags">${(post.tags || []).slice(0, 3).map((tag) => '<span>' + safeText(tag) + '</span>').join('')}</div>
      <a href="post.html?slug=${encodeURIComponent(post.slug)}">Read article ↗</a>
    </article>`).join('');
  section.hidden = false;
}


function setArticleSeo(article) {
  const title = (article.title || "Article") + " | Aman Adhikari";
  const description = String(article.summary || "Technical article by Aman Adhikari.").replace(/\s+/g, " ").trim().slice(0, 300);
  const canonicalUrl = new URL(window.location.href);
  canonicalUrl.hash = "";
  const setMeta = (selector, attribute, key, value) => {
    let node = document.head.querySelector(selector);
    if (!node) {
      node = document.createElement("meta");
      node.setAttribute(attribute, key);
      document.head.appendChild(node);
    }
    if (value) node.setAttribute("content", value);
  };
  document.title = title;
  setMeta('meta[name="description"]', "name", "description", description);
  setMeta('meta[name="author"]', "name", "author", "Aman Adhikari");
  setMeta('meta[property="og:type"]', "property", "og:type", "article");
  setMeta('meta[property="og:title"]', "property", "og:title", title);
  setMeta('meta[property="og:description"]', "property", "og:description", description);
  setMeta('meta[property="og:url"]', "property", "og:url", canonicalUrl.href);
  setMeta('meta[name="twitter:card"]', "name", "twitter:card", "summary_large_image");
  setMeta('meta[name="twitter:title"]', "name", "twitter:title", title);
  setMeta('meta[name="twitter:description"]', "name", "twitter:description", description);
  let canonical = document.head.querySelector('link[rel="canonical"]');
  if (!canonical) { canonical = document.createElement("link"); canonical.rel = "canonical"; document.head.appendChild(canonical); }
  canonical.href = canonicalUrl.href;
  const image = document.querySelector("#articleContent img");
  const imageUrl = image ? new URL(image.getAttribute("src"), window.location.href).href : new URL("share/" + encodeURIComponent(article.slug) + "/preview.png", window.location.href).href;
  if (imageUrl) {
    setMeta('meta[property="og:image"]', "property", "og:image", imageUrl);
    setMeta('meta[property="og:image:alt"]', "property", "og:image:alt", article.title || "Article by Aman Adhikari");
    setMeta('meta[name="twitter:image"]', "name", "twitter:image", imageUrl);
  }
  const published = article.publishedAt || article.date;
  const modified = article.updatedAt || published;
  if (published) setMeta('meta[property="article:published_time"]', "property", "article:published_time", new Date(published).toISOString());
  if (modified) setMeta('meta[property="article:modified_time"]', "property", "article:modified_time", new Date(modified).toISOString());
  const schema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "headline": article.title || "Article by Aman Adhikari",
    "description": description,
    "datePublished": published ? new Date(published).toISOString() : undefined,
    "dateModified": modified ? new Date(modified).toISOString() : undefined,
    "author": { "@type": "Person", "name": "Aman Adhikari", "url": window.location.origin + "/" },
    "publisher": { "@type": "Person", "name": "Aman Adhikari", "url": window.location.origin + "/" },
    "mainEntityOfPage": canonicalUrl.href,
    "url": canonicalUrl.href,
    "keywords": Array.isArray(article.tags) ? article.tags.join(", ") : undefined,
    ...(imageUrl ? { "image": [imageUrl] } : {})
  };
  let structured = document.getElementById("articleStructuredData");
  if (!structured) { structured = document.createElement("script"); structured.id = "articleStructuredData"; structured.type = "application/ld+json"; document.head.appendChild(structured); }
  structured.textContent = JSON.stringify(schema);
}

async function loadArticle() {
  const articleContent = document.getElementById('articleContent');
  if (!articleContent) return;
  const params = new URLSearchParams(window.location.search);
  const slug = params.get('slug');
  try {
    const response = await fetch(manifestUrl);
    if (!response.ok) throw new Error('Could not load the article list.');
    const posts = await response.json();
    const article = posts.find((post) => post.slug === slug);
    if (!article) throw new Error('Article not found.');
    const markdownResponse = await fetch(article.file);
    if (!markdownResponse.ok) throw new Error('Could not load this article.');
    const markdown = await markdownResponse.text();
    // The visual editor stores rich HTML in the article file. Render that HTML directly
    // (sanitized) so image alignment, wrapping, captions and formatting survive publishing.
    const looksLikeRichHtml = /<(p|h[1-6]|ul|ol|blockquote|pre|img|figure|table|div)\b/i.test(markdown);
    if (looksLikeRichHtml) {
      articleContent.innerHTML = window.DOMPurify ? DOMPurify.sanitize(markdown, { ADD_ATTR: ["data-image-width", "data-image-align", "data-image-id", "data-for-image", "data-figure", "style"] }) : articleContent.textContent = markdown;
      articleContent.querySelectorAll("[src], [href]").forEach(function(node) { ["src", "href"].forEach(function(attr) { const value = node.getAttribute(attr); if (value && (value.startsWith("assets/") || value.startsWith("./assets/"))) node.setAttribute(attr, "/blogs/" + (value.startsWith("./") ? value.slice(2) : value)); }); });
      // Pair each optional figure caption with its image in a single floated figure.
      // This keeps the caption attached when the image is left/right aligned and text wraps.
      articleContent.querySelectorAll("img").forEach(function(img) {
        const src = img.getAttribute("src");
        const imageId = img.getAttribute("data-image-id");
        const caption = Array.from(articleContent.querySelectorAll("p.ql-figure-caption[data-for-image], p.ql-figure-caption[data-image-id]"))
          .find(function(node) {
            const key = node.getAttribute("data-for-image") || node.getAttribute("data-image-id");
            return (imageId && key === imageId) || key === src;
          });
        if (img.closest("figure.published-figure") || (!caption && !img.hasAttribute("data-image-align"))) return;
        const figure = document.createElement("figure");
        figure.className = "published-figure";
        const align = img.getAttribute("data-image-align") || "center";
        const width = img.getAttribute("data-image-width") || img.style.width || "auto";
        figure.dataset.align = align;
        if (/^(25|40|60|80|100)%$/.test(width)) figure.style.width = width;
        // The figure owns the saved width; the image fills that figure instead of
        // applying the same percentage a second time inside the wrapper.
        img.style.width = "100%";
        img.style.float = "none";
        img.parentNode.insertBefore(figure, img);
        figure.appendChild(img);
        if (caption) {
          const figcaption = document.createElement("figcaption");
          figcaption.textContent = caption.textContent || "";
          figure.appendChild(figcaption);
          caption.remove();
        }
        const parent = figure.parentElement;
        if (parent && parent.tagName === "P" && !parent.textContent.trim() && !parent.querySelector("img, a, strong, em, code")) {
          parent.remove();
        }
      });
    } else if (window.marked) {
      marked.setOptions({ gfm: true, breaks: false });
      const rendered = marked.parse(markdown);
      articleContent.innerHTML = window.DOMPurify ? DOMPurify.sanitize(rendered) : ""; if (!window.DOMPurify) articleContent.textContent = markdown;
    } else {
      articleContent.textContent = markdown;
    }
    setArticleSeo(article);
    document.getElementById('articleTitle').textContent = article.title;
    document.getElementById('articleSummary').textContent = article.summary;
    document.getElementById('articleDate').textContent = formatPublished(article);
    document.getElementById('articleReadingTime').textContent = article.readingTime || '5 min read';
    document.getElementById('articleTags').innerHTML = (article.tags || []).map((tag) => `<span>${safeText(tag)}</span>`).join('');
    renderArticleExtras(article, posts);
    try {
      const viewData = await recordArticleView(article.slug);
      document.getElementById('articleViews').textContent = Number(viewData.views || 0).toLocaleString() + ' views';
    } catch {
      document.getElementById('articleViews').textContent = 'Views unavailable';
    }
  } catch (error) {
    document.getElementById('articleTitle').textContent = 'Article not found';
    document.getElementById('articleSummary').textContent = 'This article may have been moved or the link may be incorrect.';
    articleContent.textContent = 'Please return to the blog page and choose an available article.';
  }
}

if (blogList) {
  searchInput?.addEventListener('input', renderArticles);
  loadBlogList();
}
loadArticle();
