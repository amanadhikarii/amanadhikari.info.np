const manifestUrl = 'posts/index.json';
const blogList = document.getElementById('blogList');
const searchInput = document.getElementById('blogSearch');
const tagFilters = document.getElementById('tagFilters');
const emptyMessage = document.getElementById('blogEmpty');
let articles = [];
let activeTag = 'All';

function safeText(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}

function renderArticles() {
  if (!blogList) return;
  const query = (searchInput?.value || '').trim().toLowerCase();
  const filtered = articles.filter((article) => {
    const matchesTag = activeTag === 'All' || (article.tags || []).includes(activeTag);
    const searchable = [article.title, article.summary, ...(article.tags || [])].join(' ').toLowerCase();
    return matchesTag && searchable.includes(query);
  });

  blogList.innerHTML = filtered.map((article) => `
    <article class="blog-card">
      <div class="blog-card-meta"><span>${safeText(article.date)}</span><span>·</span><span>${safeText(article.readingTime || '5 min read')}</span></div>
      <h3>${safeText(article.title)}</h3>
      <p>${safeText(article.summary)}</p>
      <div class="tag-list">${(article.tags || []).map((tag) => `<span>${safeText(tag)}</span>`).join('')}</div>
      <a class="blog-read" href="post.html?slug=${encodeURIComponent(article.slug)}">Read article ↗</a>
    </article>`).join('');

  emptyMessage.hidden = filtered.length > 0;
  if (!filtered.length) blogList.innerHTML = '';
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
    articles.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    renderFilters();
    renderArticles();
  } catch (error) {
    blogList.innerHTML = '<p class="blog-loading">Articles could not be loaded. Please refresh the page.</p>';
  }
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
    if (window.marked) {
      marked.setOptions({ gfm: true, breaks: false });
      const rendered = marked.parse(markdown);\n      articleContent.innerHTML = window.DOMPurify ? DOMPurify.sanitize(rendered) : rendered;
    } else {
      articleContent.textContent = markdown;
    }
    document.title = article.title + ' | Aman Adhikari';
    document.getElementById('articleTitle').textContent = article.title;
    document.getElementById('articleSummary').textContent = article.summary;
    document.getElementById('articleDate').textContent = article.date;
    document.getElementById('articleReadingTime').textContent = article.readingTime || '5 min read';
    document.getElementById('articleTags').innerHTML = (article.tags || []).map((tag) => `<span>${safeText(tag)}</span>`).join('');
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
