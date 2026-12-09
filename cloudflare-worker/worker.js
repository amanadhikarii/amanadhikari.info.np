const COOKIE_NAME = "aa_blog_session";
const SESSION_TTL = 60 * 60 * 24 * 30;
const STATE_TTL = 600;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }
  });
}
function randomToken(bytes = 32) {
  const data = new Uint8Array(bytes);
  crypto.getRandomValues(data);
  return [...data].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function cookies(request) {
  return Object.fromEntries((request.headers.get("Cookie") || "").split(";").map((part) => {
    const i = part.indexOf("=");
    return i < 0 ? ["", ""] : [part.slice(0, i).trim(), decodeURIComponent(part.slice(i + 1).trim())];
  }));
}
function cookie(name, value, maxAge, sameSite = "Lax") {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=${sameSite}; Max-Age=${maxAge}`;
}
function allowedOrigin(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = [...new Set(["https://amanadhikari.info.np", "https://amanadhikari-info-np.pages.dev", ...(env.ALLOWED_ORIGINS || "").split(",").map((x) => x.trim()).filter(Boolean)])];
  if (allowed.includes(origin)) return origin;

  // Allow HTTPS preview deployments belonging to this Cloudflare Pages project.
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol === "https:" && !parsed.port && host.endsWith(".amanadhikari-info-np.pages.dev")) {
      return origin;
    }
  } catch {
    // Invalid Origin headers are rejected.
  }
  return "";
}
function corsHeaders(origin) {
  return origin ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Credentials": "true", "Access-Control-Allow-Headers": "Content-Type, X-CSRF-Token", "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS", "Vary": "Origin" } : {};
}
function base64Utf8(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
function decodeBase64Utf8(value) {
  const binary = atob(value.replace(/\n/g, ""));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
async function githubFetch(path, token, options = {}) {
  return fetch(`https://api.github.com${path}`, {
    ...options,
    headers: {
      "Accept": "application/vnd.github+json",
      "Authorization": `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "Aman-Blog-Admin",
      ...(options.headers || {})
    }
  });
}
async function getSession(request, env) {
  const id = cookies(request)[COOKIE_NAME];
  if (!id) return null;
  const raw = await env.BLOG_SESSIONS.get(`session:${id}`);
  if (!raw) return null;
  try { return { id, ...JSON.parse(raw) }; } catch { return null; }
}

async function consumeKvLimit(env, key, limit, ttlSeconds) {
  const current = Number(await env.BLOG_SESSIONS.get(key) || "0");
  if (!Number.isSafeInteger(current) || current >= limit) return false;
  await env.BLOG_SESSIONS.put(key, String(current + 1), { expirationTtl: ttlSeconds });
  return true;
}
function slugify(value) {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70);
}

function escapeShareText(value) {
  return String(value || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function wrapShareText(value, maxChars, maxLines) {
  const words = String(value || "").split(/\s+/).filter(Boolean);
  const lines = []; let line = "";
  for (let index = 0; index < words.length; index++) {
    const word = words[index];
    const next = line ? line + " " + word : word;
    if (next.length > maxChars && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines - 1 && index < words.length - 1) {
        lines.push(line.replace(/[.,;:]?$/, "…"));
        return lines;
      }
    } else line = next;
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) lines[maxLines - 1] = lines[maxLines - 1].replace(/[.,;:]?$/, "…");
  return lines;
}
function createSharePreviewSvg(post) {
  const titleLines = wrapShareText(post.title,  30, 3);
  const summaryLines = wrapShareText(post.summary,  70, 3);
  const title = titleLines.map((line, index) => '<tspan x="84" dy="' + (index ? 58 : 0) + '">' + escapeShareText(line) + '</tspan>').join("");
  const summary = summaryLines.map((line, index) => '<tspan x="86" dy="' + (index ? 31 : 0) + '">' + escapeShareText(line) + '</tspan>').join("");
  const titleY = 235;
  const summaryY = titleY + titleLines.length * 58 + 34;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0f2ff"/><stop offset="1" stop-color="#eaf5f5"/></linearGradient></defs><rect width="1200" height="630" fill="url(#bg)"/><rect x="48" y="48" width="1104" height="534" rx="30" fill="#ffffff" opacity=".76"/><text x="86" y="142" fill="#625bb7" font-family="Arial,sans-serif" font-size="22" font-weight="700" letter-spacing="5">ARTICLE PREVIEW</text><path d="M86 174h1028" stroke="#d9deee" stroke-width="2"/><text x="84" y="' + titleY + '" fill="#202943" font-family="Arial,sans-serif" font-size="48" font-weight="700">' + title + '</text><text x="86" y="' + summaryY + '" fill="#59647a" font-family="Arial,sans-serif" font-size="25">' + summary + '</text><text x="86" y="535" fill="#777e9a" font-family="Arial,sans-serif" font-size="20">Aman Adhikari · Technical article</text></svg>';
}
function extractShareImage(markdown, siteOrigin, slug) {
  const htmlMatch = String(markdown || "").match(/<img\b[^>]*?src\s*=\s*["']([^"']+)["']/i);
  const markdownMatch = String(markdown || "").match(/!\[[^\]]*\]\((https?:\/\/[^)]+)\)/i);
  const raw = htmlMatch?.[1] || markdownMatch?.[1] || "";
  if (!raw) return siteOrigin + "/blogs/share/" + slug + "/preview.svg";
  try {
    const resolved = new URL(raw, siteOrigin + "/blogs/");
    return ["https:", "http:"].includes(resolved.protocol) ? resolved.href : siteOrigin + "/blogs/share/" + slug + "/preview.svg";
  } catch { return siteOrigin + "/blogs/share/" + slug + "/preview.svg"; }
}
async function putShareFile(owner, repo, branch, token, path, content, message, skipExisting, contentIsBase64 = false) {
  const apiPath = `/repos/${owner}/${repo}/contents/${path}`;
  const current = await githubFetch(apiPath + "?ref=" + encodeURIComponent(branch), token);
  if (skipExisting && current.ok) return false;
  if (!current.ok && current.status !== 404) throw new Error("Could not check share preview file " + path + ".");
  const existing = current.ok ? await current.json() : null;
  const response = await githubFetch(apiPath, token, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, content: contentIsBase64 ? content : base64Utf8(content), branch, ...(existing?.sha ? { sha: existing.sha } : {}) })
  });
  if (!response.ok) throw new Error("Could not save share preview file " + path + ".");
  return true;
}
async function writeArticleSharePage(owner, repo, branch, token, post, markdown, siteOrigin, skipExisting = false, previewPngBase64 = "") {
  const slug = String(post.slug || "");
  if (!/^[a-z0-9-]{1,70}$/.test(slug)) throw new Error("Invalid article identifier for share preview.");
  const base = siteOrigin.replace(/\/$/, "");
  const shareUrl = base + "/blogs/share/" + slug + "/";
  const articleUrl = base + "/blogs/post.html?slug=" + encodeURIComponent(slug);
  const pngPath = `blogs/share/${slug}/preview.png`;
  const existingPng = previewPngBase64 ? null : await githubFetch(`/repos/${owner}/${repo}/contents/${pngPath}?ref=${encodeURIComponent(branch)}`, token);
  const hasPng = !!previewPngBase64 || !!existingPng?.ok;
  let imageUrl = hasPng ? base + "/blogs/share/" + slug + "/preview.png" : extractShareImage(markdown, base, slug);
  const imageIsFallback = imageUrl.endsWith("/preview.svg");
  if (previewPngBase64) {
    await putShareFile(owner, repo, branch, token, pngPath, previewPngBase64, "Create article share snapshot: " + post.title, skipExisting, true);
  } else if (imageIsFallback) {
    await putShareFile(owner, repo, branch, token, `blogs/share/${slug}/preview.svg`, createSharePreviewSvg(post), "Create article share snapshot: " + post.title, skipExisting);
  }
  const title = escapeShareText(post.title);
  const description = escapeShareText(post.summary);
  const publishedAt = post.publishedAt || post.date || "";
  const modifiedAt = post.updatedAt || publishedAt;
  const schema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "headline": post.title || "Article by Aman Adhikari",
    "description": post.summary || "",
    "datePublished": publishedAt ? new Date(publishedAt).toISOString() : undefined,
    "dateModified": modifiedAt ? new Date(modifiedAt).toISOString() : undefined,
    "author": { "@type": "Person", "name": "Aman Adhikari", "url": base + "/" },
    "publisher": { "@type": "Person", "name": "Aman Adhikari", "url": base + "/" },
    "mainEntityOfPage": articleUrl,
    "url": articleUrl,
    "image": imageUrl
  };
  const schemaJson = JSON.stringify(schema).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
  const page = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + ' | Aman Adhikari</title><meta name="description" content="' + description + '"><meta name="author" content="Aman Adhikari"><link rel="canonical" href="' + articleUrl + '"><meta property="og:type" content="article"><meta property="og:title" content="' + title + '"><meta property="og:description" content="' + description + '"><meta property="og:url" content="' + shareUrl + '"><meta property="og:image" content="' + imageUrl + '"><meta property="og:image:alt" content="' + title + '"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="article:published_time" content="' + (publishedAt ? new Date(publishedAt).toISOString() : "") + '"><meta property="article:modified_time" content="' + (modifiedAt ? new Date(modifiedAt).toISOString() : "") + '"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="' + title + '"><meta name="twitter:description" content="' + description + '"><meta name="twitter:image" content="' + imageUrl + '"><script type="application/ld+json">' + schemaJson + '</script></head><body><h1>' + title + '</h1><p>' + description + '</p><p>By Aman Adhikari</p><a href="' + articleUrl + '">Read the full article</a><script>location.replace(' + JSON.stringify(articleUrl) + ');</script></body></html>';
  const sharePagePath = `blogs/share/${slug}/index.html`;
  let skipExistingPage = skipExisting;
  if (skipExisting) {
    const existingPage = await githubFetch(`/repos/${owner}/${repo}/contents/${sharePagePath}?ref=${encodeURIComponent(branch)}`, token);
    if (existingPage.ok) {
      const existingPageData = await existingPage.json();
      skipExistingPage = decodeBase64Utf8(existingPageData.content).includes("application/ld+json");
    } else if (existingPage.status !== 404) {
      throw new Error("Could not check the existing article share page.");
    } else {
      skipExistingPage = false;
    }
  }
  await putShareFile(owner, repo, branch, token, sharePagePath, page, "Refresh article share page: " + post.title, skipExistingPage);
  return { shareUrl, imageUrl };
}


function xmlEscape(value) {
  return String(value || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
async function updateSitemap(owner, repo, branch, token, posts, configuredOrigin) {
  const site = new URL(configuredOrigin || "https://amanadhikari.info.np").origin;
  const today = new Date().toISOString().slice(0, 10);
  const entries = [
    { loc: site + "/", changefreq: "monthly", priority: "1.0" },
    { loc: site + "/blogs/", changefreq: "weekly", priority: "0.9" },
    { loc: site + "/lab/", changefreq: "monthly", priority: "0.6" }
  ];
  for (const post of posts) {
    if (!post || !/^[a-z0-9-]{1,70}$/.test(String(post.slug || ""))) continue;
    entries.push({ loc: site + "/blogs/post.html?slug=" + encodeURIComponent(post.slug), changefreq: "monthly", priority: "0.7", lastmod: post.updatedAt || post.publishedAt || post.date || today });
  }
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    entries.map(entry => '  <url><loc>' + xmlEscape(entry.loc) + '</loc>' +
      (entry.lastmod ? '<lastmod>' + xmlEscape(String(entry.lastmod).slice(0, 10)) + '</lastmod>' : '') +
      '<changefreq>' + entry.changefreq + '</changefreq><priority>' + entry.priority + '</priority></url>').join("\n") +
    '\n</urlset>\n';
  const path = "sitemap.xml";
  const current = await githubFetch('/repos/' + owner + '/' + repo + '/contents/' + path + '?ref=' + encodeURIComponent(branch), token);
  if (!current.ok && current.status !== 404) throw new Error("Could not check the sitemap file.");
  const existing = current.ok ? await current.json() : null;
  const response = await githubFetch('/repos/' + owner + '/' + repo + '/contents/' + path, token, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "Update XML sitemap", content: base64Utf8(xml), branch, ...(existing?.sha ? { sha: existing.sha } : {}) })
  });
  if (!response.ok) throw new Error("Could not update the XML sitemap.");
  return true;
}

async function handle(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const origin = allowedOrigin(request, env);
  if (request.method === "OPTIONS") {
    if (!origin) return new Response(null, { status: 403 });
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  const headers = corsHeaders(origin);
  if (request.headers.get("Origin") && !origin) return json({ error: "Origin not allowed." }, 403);

  // Public contact form submission. Messages are stored in the private KV namespace.
  if (path === "/api/contact" && request.method === "POST") {
    const declaredLength = Number(request.headers.get("Content-Length") || "0");
    if (declaredLength > 8192) return json({ error: "Message request is too large." }, 413, headers);
    if (!(request.headers.get("Content-Type") || "").toLowerCase().includes("application/json")) {
      return json({ error: "Please submit the message as JSON." }, 415, headers);
    }
    let rawBody, body;
    try {
      rawBody = await request.text();
      if (new TextEncoder().encode(rawBody).byteLength > 8192) return json({ error: "Message request is too large." }, 413, headers);
      body = JSON.parse(rawBody);
    } catch { return json({ error: "Invalid message request." }, 400, headers); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Invalid message request." }, 400, headers);
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const message = String(body.message || "").trim();
    const website = String(body.website || "").trim();
    if (website) return json({ ok: true }, 201, headers);
    if (name.length < 2 || name.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120 || message.length < 10 || message.length > 3000) {
      return json({ error: "Please provide a valid name, email address, and message (10–3,000 characters)." }, 400, headers);
    }
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const edgeLimit = await env.BLOG_API_LIMITER.limit({ key: "contact:" + ip });
    if (!edgeLimit.success) return json({ error: "Too many requests. Please try again shortly." }, 429, { ...headers, "Retry-After": "60" });
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
    const rateHash = [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
    const now = Date.now();
    const minuteBucket = Math.floor(now / 60000);
    const hourBucket = Math.floor(now / 3600000);
    const dayBucket = new Date(now).toISOString().slice(0, 10);
    const minuteTtl = Math.max(60, Math.ceil(((minuteBucket + 1) * 60000 - now) / 1000));
    const hourTtl = Math.max(60, Math.ceil(((hourBucket + 1) * 3600000 - now) / 1000));
    const dayEnd = Date.parse(dayBucket + "T00:00:00.000Z") + 86400000;
    const dayTtl = Math.max(60, Math.ceil((dayEnd - now) / 1000));
    const prefix = "contact-limit:" + rateHash + ":";
    if (!(await consumeKvLimit(env, prefix + "minute:" + minuteBucket, 1, minuteTtl))) {
      return json({ error: "Please wait a little before sending another message." }, 429, headers);
    }
    if (!(await consumeKvLimit(env, prefix + "hour:" + hourBucket, 3, hourTtl))) {
      return json({ error: "You've reached the contact form limit. Please try again later." }, 429, headers);
    }
    if (!(await consumeKvLimit(env, prefix + "day:" + dayBucket, 5, dayTtl))) {
      return json({ error: "The daily contact form limit has been reached. Please try again tomorrow." }, 429, headers);
    }
    const id = randomToken(12);
    const record = { id, name, email, message, read: false, createdAt: new Date().toISOString() };
    await env.BLOG_SESSIONS.put("contact:" + id, JSON.stringify(record));
    return json({ ok: true, message: "Your message has been received." }, 201, headers);
  }

  if (path.startsWith("/api/views/") && (request.method === "GET" || request.method === "POST")) {
    const slug = decodeURIComponent(path.slice("/api/views/".length));
    if (!/^[a-z0-9-]{1,70}$/.test(slug)) return json({ error: "Invalid article identifier." }, 400, headers);
    const countKey = "blog-views:" + slug;
    if (request.method === "POST") {
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const edgeLimit = await env.BLOG_API_LIMITER.limit({ key: "views:" + ip + ":" + slug });
      if (!edgeLimit.success) return json({ error: "Too many view updates. Please try again shortly." }, 429, { ...headers, "Retry-After": "60" });
      let body; try { body = await request.json(); } catch { return json({ error: "Invalid view request." }, 400, headers); }
      const visitorId = String(body.visitorId || "");
      if (visitorId.length < 20 || visitorId.length > 160) return json({ error: "Invalid visitor identifier." }, 400, headers);
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(visitorId));
      const visitorHash = [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
      const visitorKey = "blog-viewer:" + slug + ":" + visitorHash;
      if (!(await env.BLOG_SESSIONS.get(visitorKey))) {
        // Add per-IP limits so a caller cannot inflate counts by rotating visitor IDs.
        // Existing browser deduplication remains in place for 24 hours.
        const ip = request.headers.get("CF-Connecting-IP") || "";
        if (ip) {
          const ipDigest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
          const ipHash = [...new Uint8Array(ipDigest)].map(x => x.toString(16).padStart(2, "0")).join("");
          const now = Date.now();
          const hourBucket = Math.floor(now / 3600000);
          const dayBucket = new Date(now).toISOString().slice(0, 10);
          const hourTtl = Math.max(60, Math.ceil((3600000 - (now % 3600000)) / 1000));
          const dayTtl = Math.max(60, Math.ceil((86400000 - (now % 86400000)) / 1000));
          const ipPrefix = "blog-view-ip:" + slug + ":" + ipHash + ":";
          const withinHour = await consumeKvLimit(env, ipPrefix + "hour:" + hourBucket, 30, hourTtl);
          const withinDay = withinHour && await consumeKvLimit(env, ipPrefix + "day:" + dayBucket, 100, dayTtl);
          if (!withinHour || !withinDay) {
            return json({ slug, views: Number(await env.BLOG_SESSIONS.get(countKey) || 0), counted: false }, 200, headers);
          }
        }
        const views = Number(await env.BLOG_SESSIONS.get(countKey) || 0) + 1;
        await env.BLOG_SESSIONS.put(visitorKey, "1", { expirationTtl: 86400 });
        await env.BLOG_SESSIONS.put(countKey, String(views));
        const day = new Date().toISOString().slice(0, 10);
        const dailyKey = "blog-views-daily:" + day + ":" + slug;
        const dailyViews = Number(await env.BLOG_SESSIONS.get(dailyKey) || 0) + 1;
        await env.BLOG_SESSIONS.put(dailyKey, String(dailyViews), { expirationTtl: 34560000 });
      }
    }
    return json({ slug, views: Number(await env.BLOG_SESSIONS.get(countKey) || 0) }, 200, headers);
  }

  if (path === "/api/views-summary" && request.method === "GET") {
    const session = await getSession(request, env);
    if (!session) return json({ error: "Please sign in again." }, 401, headers);
    const today = new Date();
    const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 29));
    const keys = await env.BLOG_SESSIONS.list({ prefix: "blog-views-daily:", limit: 1000 });
    const totals = new Map();
    for (const key of keys.keys) {
      const match = key.name.match(/^blog-views-daily:(\d{4}-\d{2}-\d{2}):[a-z0-9-]{1,70}$/);
      if (!match) continue;
      const date = match[1];
      if (date < start.toISOString().slice(0, 10)) continue;
      const value = Number(await env.BLOG_SESSIONS.get(key.name) || 0);
      totals.set(date, (totals.get(date) || 0) + value);
    }
    const days = [];
    for (let offset = 0; offset < 30; offset++) {
      const date = new Date(start.getTime() + offset * 86400000).toISOString().slice(0, 10);
      days.push({ date, views: totals.get(date) || 0 });
    }
    return json({ days, trackedSince: days.find(day => day.views > 0)?.date || null }, 200, headers);
  }

  if (path === "/health" && request.method === "GET") return json({ ok: true, service: "aman-blog-admin-api" });

  if (path === "/auth/login" && request.method === "GET") {
    const state = randomToken();
    const requestedReturn = url.searchParams.get("return_to") || env.SITE_ORIGIN;
    let returnOrigin;
    try { returnOrigin = new URL(requestedReturn).origin; } catch { returnOrigin = ""; }
    const allowedReturnOrigins = new Set(["https://amanadhikari.info.np", "https://amanadhikari-info-np.pages.dev", ...(env.ALLOWED_ORIGINS || "").split(",").map((x) => x.trim()).filter(Boolean)]);
    if (!returnOrigin || !allowedReturnOrigins.has(returnOrigin)) return new Response("Invalid sign-in return address.", { status: 400 });
    await env.BLOG_SESSIONS.put(`state:${state}`, returnOrigin, { expirationTtl: STATE_TTL });
    const callback = `${url.origin}/auth/callback`;
    const authorize = new URL("https://github.com/login/oauth/authorize");
    authorize.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
    authorize.searchParams.set("redirect_uri", callback);
    authorize.searchParams.set("scope", "public_repo");
    authorize.searchParams.set("state", state);
    return new Response(null, { status: 302, headers: { "Location": authorize.toString(), "Set-Cookie": cookie("aa_blog_oauth_state", state, STATE_TTL) } });
  }

  if (path === "/auth/callback" && request.method === "GET") {
    const state = url.searchParams.get("state") || "";
    const stateCookie = cookies(request).aa_blog_oauth_state;
    const returnOrigin = state ? await env.BLOG_SESSIONS.get(`state:${state}`) : null;
    const validState = state && stateCookie && state === stateCookie && returnOrigin;
    if (!validState || url.searchParams.has("error")) return new Response("GitHub login could not be verified. Please try again.", { status: 400 });
    await env.BLOG_SESSIONS.delete(`state:${state}`);
    const code = url.searchParams.get("code");
    if (!code) return new Response("GitHub did not return an authorization code.", { status: 400 });
    const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { "Accept": "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code, redirect_uri: `${url.origin}/auth/callback` })
    });
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenData.access_token) return new Response("GitHub token exchange failed.", { status: 502 });
    const profileResponse = await fetch("https://api.github.com/user", { headers: { "Authorization": `Bearer ${tokenData.access_token}`, "Accept": "application/vnd.github+json", "User-Agent": "Aman-Blog-Admin" } });
    const profile = await profileResponse.json();
    if (!profileResponse.ok || profile.login !== env.ALLOWED_GITHUB_LOGIN) return new Response("This GitHub account is not authorized to use the blog dashboard.", { status: 403 });
    const sessionId = randomToken();
    const csrf = randomToken();
    await env.BLOG_SESSIONS.put(`session:${sessionId}`, JSON.stringify({ token: tokenData.access_token, login: profile.login, name: profile.name || profile.login, avatar: profile.avatar_url || "", csrf }), { expirationTtl: SESSION_TTL });
    const redirectHeaders = new Headers({ "Location": `${returnOrigin}/blogs/admin.html` });
    redirectHeaders.append("Set-Cookie", cookie(COOKIE_NAME, sessionId, SESSION_TTL, "None"));
    redirectHeaders.append("Set-Cookie", cookie("aa_blog_oauth_state", "", 0));
    return new Response(null, { status: 302, headers: redirectHeaders });
  }

  if (path === "/api/me" && request.method === "GET") {
    const session = await getSession(request, env);
    const clearSession = async () => {
      if (session?.id) await env.BLOG_SESSIONS.delete(`session:${session.id}`);
      return json({ authenticated: false, error: "Your GitHub session is no longer valid. Please continue with GitHub again." }, 401, { ...headers, "Set-Cookie": cookie(COOKIE_NAME, "", 0, "None") });
    };
    if (!session) return clearSession();

    // Verify the saved OAuth token with GitHub and re-check the allowlisted account.
    const profileResponse = await fetch("https://api.github.com/user", {
      headers: {
        "Authorization": `Bearer ${session.token}`,
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "Aman-Blog-Admin"
      }
    });
    if (!profileResponse.ok) return clearSession();
    const profile = await profileResponse.json();
    if (!profile.login || profile.login !== env.ALLOWED_GITHUB_LOGIN || profile.login !== session.login) return clearSession();

    // Keep a valid dashboard session alive for 30 days from the latest verified visit.
    const savedSession = { token: session.token, login: profile.login, name: profile.name || profile.login, avatar: profile.avatar_url || session.avatar || "", csrf: session.csrf };
    await env.BLOG_SESSIONS.put(`session:${session.id}`, JSON.stringify(savedSession), { expirationTtl: SESSION_TTL });
    return json({ authenticated: true, user: { login: profile.login, name: savedSession.name, avatar: savedSession.avatar }, csrf: session.csrf }, 200, { ...headers, "Set-Cookie": cookie(COOKIE_NAME, session.id, SESSION_TTL, "None") });
  }

  // Private contact inbox: requires the authenticated GitHub admin session.
  if (path === "/api/contact-messages" && request.method === "GET") {
    const session = await getSession(request, env);
    if (!session) return json({ error: "Please sign in again." }, 401, headers);
    const keys = await env.BLOG_SESSIONS.list({ prefix: "contact:", limit: 100 });
    const messages = (await Promise.all(keys.keys.map(async key => {
      const raw = await env.BLOG_SESSIONS.get(key.name);
      try { return raw ? JSON.parse(raw) : null; } catch { return null; }
    }))).filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return json({ messages }, 200, headers);
  }
  if (path.startsWith("/api/contact-messages/") && request.method === "POST" && path.endsWith("/read")) {
    const session = await getSession(request, env);
    if (!session) return json({ error: "Please sign in again." }, 401, headers);
    if (request.headers.get("X-CSRF-Token") !== session.csrf) return json({ error: "Invalid request token." }, 403, headers);
    const id = path.slice("/api/contact-messages/".length, -"/read".length);
    if (!/^[a-f0-9]{24}$/.test(id)) return json({ error: "Invalid message identifier." }, 400, headers);
    const key = "contact:" + id, raw = await env.BLOG_SESSIONS.get(key);
    if (!raw) return json({ error: "Message not found." }, 404, headers);
    const record = JSON.parse(raw);
    record.read = true;
    await env.BLOG_SESSIONS.put(key, JSON.stringify(record));
    return json({ ok: true }, 200, headers);
  }
  if (path.startsWith("/api/contact-messages/") && request.method === "DELETE") {
    const session = await getSession(request, env);
    if (!session) return json({ error: "Please sign in again." }, 401, headers);
    if (request.headers.get("X-CSRF-Token") !== session.csrf) return json({ error: "Invalid request token." }, 403, headers);
    const id = path.slice("/api/contact-messages/".length);
    if (!/^[a-f0-9]{24}$/.test(id)) return json({ error: "Invalid message identifier." }, 400, headers);
    await env.BLOG_SESSIONS.delete("contact:" + id);
    return json({ ok: true }, 200, headers);
  }

  if (path === "/auth/logout" && request.method === "GET") {
    // Browser navigation clears the HttpOnly cookie reliably, even if CORS or CSRF is broken.
    const session = await getSession(request, env);
    if (session) await env.BLOG_SESSIONS.delete(`session:${session.id}`);
    const destination = new URL("/blogs/admin.html?reset=1", env.SITE_ORIGIN);
    return new Response(null, { status: 302, headers: {
      "Location": destination.toString(),
      "Set-Cookie": cookie(COOKIE_NAME, "", 0, "None"),
      "Cache-Control": "no-store"
    }});
  }

  if (path === "/api/logout" && request.method === "POST") {
    // Logging out only invalidates the session identified by this browser's own cookie.
    // It must remain available even when the session/CSRF token is damaged.
    const session = await getSession(request, env);
    if (session) await env.BLOG_SESSIONS.delete(`session:${session.id}`);
    return json({ ok: true, message: "This browser session has been cleared." }, 200, { ...headers, "Set-Cookie": cookie(COOKIE_NAME, "", 0, "None") });
  }

  if (path === "/api/share-pages" && request.method === "POST") {
    const session = await getSession(request, env);
    if (!session) return json({ error: "Please sign in again." }, 401, headers);
    if (request.headers.get("X-CSRF-Token") !== session.csrf) return json({ error: "Invalid request token." }, 403, headers);
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid request." }, 400, headers); }
    const slugs = Array.isArray(body.slugs) ? [...new Set(body.slugs.map(String))].slice(0, 30) : [];
    const previews = new Map((Array.isArray(body.previews) ? body.previews : []).filter(item => item && typeof item.slug === "string" && typeof item.contentBase64 === "string" && item.contentBase64.length <= 2 * 1024 * 1024 && /^[A-Za-z0-9+/]*={0,2}$/.test(item.contentBase64)).map(item => [item.slug, item.contentBase64]));
    if (!slugs.length || slugs.some(slug => !/^[a-z0-9-]{1,70}$/.test(slug))) return json({ error: "No valid article identifiers were provided." }, 400, headers);
    const owner = env.GITHUB_REPO_OWNER, repo = env.GITHUB_REPO_NAME, branch = env.GITHUB_BRANCH || "redesign", token = session.token;
    const originForShare = origin || env.SITE_ORIGIN || "https://amanadhikari.info.np";
    const indexResponse = await githubFetch(`/repos/${owner}/${repo}/contents/blogs/posts/index.json?ref=${encodeURIComponent(branch)}`, token);
    if (!indexResponse.ok) return json({ error: "Could not load published articles." }, 502, headers);
    const indexFile = await indexResponse.json(); let posts;
    try { posts = JSON.parse(decodeBase64Utf8(indexFile.content)); } catch { return json({ error: "Published article index is invalid." }, 502, headers); }
    const generated = [];
    for (const slug of slugs) {
      const post = posts.find(item => item.slug === slug);
      if (!post) continue;
      const file = await githubFetch(`/repos/${owner}/${repo}/contents/blogs/${post.file}?ref=${encodeURIComponent(branch)}`, token);
      if (!file.ok) continue;
      const fileData = await file.json();
      try {
        const previewPngBase64 = previews.get(slug) || "";
        const previewPath = `/repos/${owner}/${repo}/contents/blogs/share/${slug}/preview.png?ref=${encodeURIComponent(branch)}`;
        const existingPreview = previewPngBase64 ? await githubFetch(previewPath, token) : null;
        const needsPngWrite = !!previewPngBase64 && !existingPreview?.ok;
        const result = await writeArticleSharePage(owner, repo, branch, token, post, decodeBase64Utf8(fileData.content), originForShare, !needsPngWrite, needsPngWrite ? previewPngBase64 : "");
        generated.push({ slug, shareUrl: result.shareUrl });
      } catch (error) { return json({ error: error.message || "Could not create article share preview." }, 502, headers); }
    }
    return json({ ok: true, generated }, 200, headers);
  }

  if (path === "/api/posts" && request.method === "GET") {
    const session = await getSession(request, env);
    if (!session) return json({ error: "Please sign in again." }, 401, headers);
    const owner = env.GITHUB_REPO_OWNER;
    const repo = env.GITHUB_REPO_NAME;
    const branch = env.GITHUB_BRANCH || "redesign";
    const response = await githubFetch(`/repos/${owner}/${repo}/contents/blogs/posts/index.json?ref=${encodeURIComponent(branch)}`, session.token);
    const data = await response.json();
    if (!response.ok) return json({ error: "Could not load the article list from GitHub." }, 502, headers);
    try { return json({ posts: JSON.parse(decodeBase64Utf8(data.content)), branch }, 200, headers); }
    catch { return json({ error: "The article list file is not valid JSON." }, 502, headers); }
  }


  // Draft listing and creation. Drafts are stored separately from published posts.
  if (path === "/api/drafts" && request.method === "GET") {
    const session = await getSession(request, env);
    if (!session) return json({ error: "Please sign in again." }, 401, headers);
    const owner = env.GITHUB_REPO_OWNER, repo = env.GITHUB_REPO_NAME, branch = env.GITHUB_BRANCH || "redesign";
    const response = await githubFetch(`/repos/${owner}/${repo}/contents/blogs/drafts/index.json?ref=${encodeURIComponent(branch)}`, session.token);
    if (response.status === 404) return json({ drafts: [], branch }, 200, headers);
    const data = await response.json();
    if (!response.ok) return json({ error: `Could not load drafts (GitHub HTTP ${response.status}): ${String(data.message || "Unknown GitHub API error").slice(0, 240)}` }, 502, headers);
    try { return json({ drafts: JSON.parse(decodeBase64Utf8(data.content)), branch }, 200, headers); }
    catch { return json({ error: "Draft index is invalid JSON." }, 502, headers); }
  }


  if (path.startsWith("/api/drafts/") && request.method === "DELETE") {
    const session=await getSession(request,env);
    if(!session)return json({error:"Please sign in again."},401,headers);
    if(request.headers.get("X-CSRF-Token")!==session.csrf)return json({error:"Invalid request token."},403,headers);
    const slug=decodeURIComponent(path.slice("/api/drafts/".length));
    if(!/^[a-z0-9-]{1,70}$/.test(slug))return json({error:"Invalid draft identifier."},400,headers);
    const owner=env.GITHUB_REPO_OWNER,repo=env.GITHUB_REPO_NAME,branch=env.GITHUB_BRANCH||"redesign",token=session.token,indexPath="blogs/drafts/index.json";
    const idx=await githubFetch(`/repos/${owner}/${repo}/contents/${indexPath}?ref=${encodeURIComponent(branch)}`,token);
    if(!idx.ok)return json({error:"Could not load draft index."},502,headers);
    const indexFile=await idx.json();let drafts;
    try{drafts=JSON.parse(decodeBase64Utf8(indexFile.content));}catch{return json({error:"Draft index is invalid."},502,headers);}
    const draft=drafts.find(x=>x.slug===slug);
    if(!draft)return json({error:"Draft not found."},404,headers);
    const filePath=`blogs/${draft.file}`;
    const file=await githubFetch(`/repos/${owner}/${repo}/contents/${filePath}?ref=${encodeURIComponent(branch)}`,token);
    if(!file.ok)return json({error:"Could not read draft file before deletion."},502,headers);
    const fileData=await file.json();
    const removed=drafts.filter(x=>x.slug!==slug);
    const update=await githubFetch(`/repos/${owner}/${repo}/contents/${indexPath}`,token,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:`Remove draft: ${draft.title}`,content:base64Utf8(JSON.stringify(removed,null,2)+"\n"),sha:indexFile.sha,branch})});
    if(!update.ok)return json({error:"Could not update draft index."},502,headers);
    const deleted=await githubFetch(`/repos/${owner}/${repo}/contents/${filePath}`,token,{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:`Delete draft: ${draft.title}`,sha:fileData.sha,branch})});
    if(!deleted.ok)return json({error:"Draft was removed from the list, but its content file could not be deleted."},502,headers);
    return json({ok:true,slug,branch},200,headers);
  }

  if (path.startsWith("/api/drafts/") && request.method === "GET") {
    const session=await getSession(request,env);if(!session)return json({error:"Please sign in again."},401,headers);
    const slug=decodeURIComponent(path.slice("/api/drafts/".length));if(!/^[a-z0-9-]{1,70}$/.test(slug))return json({error:"Invalid draft identifier."},400,headers);
    const owner=env.GITHUB_REPO_OWNER,repo=env.GITHUB_REPO_NAME,branch=env.GITHUB_BRANCH||"redesign",token=session.token;
    const idx=await githubFetch(`/repos/${owner}/${repo}/contents/blogs/drafts/index.json?ref=${encodeURIComponent(branch)}`,token);
    if(!idx.ok)return json({error:"Could not load drafts."},502,headers);
    const indexFile=await idx.json();let drafts;try{drafts=JSON.parse(decodeBase64Utf8(indexFile.content));}catch{return json({error:"Draft index is invalid."},502,headers);}
    const draft=drafts.find(x=>x.slug===slug);if(!draft)return json({error:"Draft not found."},404,headers);
    const file=await githubFetch(`/repos/${owner}/${repo}/contents/blogs/${draft.file}?ref=${encodeURIComponent(branch)}`,token);
    if(!file.ok)return json({error:"Could not load draft content."},502,headers);
    const data=await file.json();return json({draft,markdown:decodeBase64Utf8(data.content),branch},200,headers);
  }

  if (path.startsWith("/api/drafts/") && request.method === "PUT") {
    const session=await getSession(request,env);if(!session)return json({error:"Please sign in again."},401,headers);
    if(request.headers.get("X-CSRF-Token")!==session.csrf)return json({error:"Invalid request token."},403,headers);
    const slug=decodeURIComponent(path.slice("/api/drafts/".length));if(!/^[a-z0-9-]{1,70}$/.test(slug))return json({error:"Invalid draft identifier."},400,headers);
    let body;try{body=await request.json();}catch{return json({error:"Invalid JSON request."},400,headers);}
    const title=String(body.title||"").trim(),summary=String(body.summary||"").trim(),markdown=String(body.markdown||"").trim(),tags=Array.isArray(body.tags)?body.tags.map(x=>String(x).trim()).filter(Boolean).slice(0,8):[];
    if(title.length<4||title.length>120||summary.length<20||summary.length>300||markdown.length<50||markdown.length>50000)return json({error:"Check the title (4–120 chars), summary (20–300 chars), and article (50–50,000 chars)."},400,headers);
    const owner=env.GITHUB_REPO_OWNER,repo=env.GITHUB_REPO_NAME,branch=env.GITHUB_BRANCH||"redesign",token=session.token,indexPath="blogs/drafts/index.json";
    const idx=await githubFetch(`/repos/${owner}/${repo}/contents/${indexPath}?ref=${encodeURIComponent(branch)}`,token);if(!idx.ok)return json({error:"Could not load draft index."},502,headers);
    const indexFile=await idx.json();let drafts;try{drafts=JSON.parse(decodeBase64Utf8(indexFile.content));}catch{return json({error:"Draft index is invalid."},502,headers);}
    const draft=drafts.find(x=>x.slug===slug);if(!draft)return json({error:"Draft not found."},404,headers);
    const filePath=`blogs/${draft.file}`,old=await githubFetch(`/repos/${owner}/${repo}/contents/${filePath}?ref=${encodeURIComponent(branch)}`,token);if(!old.ok)return json({error:"Could not read draft file."},502,headers);
    const oldFile=await old.json(),saved=await githubFetch(`/repos/${owner}/${repo}/contents/${filePath}`,token,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:`Update draft: ${title}`,content:base64Utf8(markdown+"\n"),sha:oldFile.sha,branch})});
    if(!saved.ok)return json({error:"Could not update draft content."},502,headers);
    Object.assign(draft,{title,summary,tags,updatedAt:new Date().toISOString()});
    const update=await githubFetch(`/repos/${owner}/${repo}/contents/${indexPath}`,token,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:`Update draft index: ${title}`,content:base64Utf8(JSON.stringify(drafts,null,2)+"\n"),sha:indexFile.sha,branch})});
    if(!update.ok)return json({error:"Draft saved, but index update failed."},502,headers);
    return json({ok:true,draft,branch},200,headers);
  }

  if (path === "/api/drafts" && request.method === "POST") {
    const session = await getSession(request, env);
    if (!session) return json({ error: "Please sign in again." }, 401, headers);
    if (request.headers.get("X-CSRF-Token") !== session.csrf) return json({ error: "Invalid request token." }, 403, headers);
    let body; try { body = await request.json(); } catch { return json({ error: "Invalid JSON request." }, 400, headers); }
    const title = String(body.title || "").trim(), summary = String(body.summary || "").trim(), markdown = String(body.markdown || "").trim();
    const tags = Array.isArray(body.tags) ? body.tags.map(x => String(x).trim()).filter(Boolean).slice(0,8) : [];
    if (title.length < 4 || title.length > 120 || summary.length < 20 || summary.length > 300 || markdown.length < 50 || markdown.length > 50000) return json({ error: "Check the title (4–120 chars), summary (20–300 chars), and article (50–50,000 chars)." }, 400, headers);
    const slug = slugify(title), owner = env.GITHUB_REPO_OWNER, repo = env.GITHUB_REPO_NAME, branch = env.GITHUB_BRANCH || "redesign";
    if (!slug) return json({ error: "Use a title containing letters or numbers." }, 400, headers);
    const filePath = `blogs/drafts/${slug}.md`;
    const existing = await githubFetch(`/repos/${owner}/${repo}/contents/${filePath}?ref=${encodeURIComponent(branch)}`, session.token);
    if (existing.ok) return json({ error: "A draft with this title already exists." }, 409, headers);
    if (existing.status !== 404) return json({ error: "GitHub could not verify whether this draft exists. Please check repository access and try again." }, 502, headers);
    const saved = await githubFetch(`/repos/${owner}/${repo}/contents/${filePath}`, session.token, { method:"PUT", headers:{"Content-Type":"application/json"}, body:JSON.stringify({message:`Save draft: ${title}`,content:base64Utf8(markdown+"\n"),branch}) });
    if (!saved.ok) return json({ error: "Could not save draft content." }, 502, headers);
    const indexPath="blogs/drafts/index.json";
    const idx=await githubFetch(`/repos/${owner}/${repo}/contents/${indexPath}?ref=${encodeURIComponent(branch)}`,session.token);
    let drafts=[], sha;
    if (idx.ok) { const d=await idx.json(); sha=d.sha; try{drafts=JSON.parse(decodeBase64Utf8(d.content));}catch{return json({error:"Draft index is invalid JSON."},502,headers);} }
    else if (idx.status!==404) return json({error:"Could not read draft index."},502,headers);
    const draft={slug,title,summary,tags,file:`drafts/${slug}.md`,updatedAt:new Date().toISOString()};
    drafts=drafts.filter(x=>x.slug!==slug); drafts.unshift(draft);
    const update=await githubFetch(`/repos/${owner}/${repo}/contents/${indexPath}`,session.token,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:`Update draft index: ${title}`,content:base64Utf8(JSON.stringify(drafts,null,2)+"\n"),...(sha?{sha}:{}),branch})});
    if(!update.ok)return json({error:"Draft content saved, but draft index update failed."},502,headers);
    return json({ok:true,draft,branch},201,headers);
  }


  if (path.startsWith("/api/posts/") && request.method === "GET") {
    const session=await getSession(request,env);if(!session)return json({error:"Please sign in again."},401,headers);
    const slug=decodeURIComponent(path.slice("/api/posts/".length));if(!/^[a-z0-9-]{1,70}$/.test(slug))return json({error:"Invalid article identifier."},400,headers);
    const owner=env.GITHUB_REPO_OWNER,repo=env.GITHUB_REPO_NAME,branch=env.GITHUB_BRANCH||"redesign",token=session.token;
    const idx=await githubFetch(`/repos/${owner}/${repo}/contents/blogs/posts/index.json?ref=${encodeURIComponent(branch)}`,token);if(!idx.ok)return json({error:"Could not load article index."},502,headers);
    const indexFile=await idx.json();let posts;try{posts=JSON.parse(decodeBase64Utf8(indexFile.content));}catch{return json({error:"Article index is invalid."},502,headers);}
    const post=posts.find(x=>x.slug===slug);if(!post)return json({error:"Article not found."},404,headers);
    const file=await githubFetch(`/repos/${owner}/${repo}/contents/blogs/${post.file}?ref=${encodeURIComponent(branch)}`,token);if(!file.ok)return json({error:"Could not load article content."},502,headers);
    const data=await file.json();return json({post,markdown:decodeBase64Utf8(data.content),branch},200,headers);
  }

  if (path.startsWith("/api/posts/") && request.method === "PUT") {
    const session=await getSession(request,env);
    if(!session)return json({error:"Please sign in again."},401,headers);
    if(request.headers.get("X-CSRF-Token")!==session.csrf)return json({error:"Invalid request token."},403,headers);
    const slug=decodeURIComponent(path.slice("/api/posts/".length));
    if(!/^[a-z0-9-]{1,70}$/.test(slug))return json({error:"Invalid article identifier."},400,headers);
    let body;try{body=await request.json();}catch{return json({error:"Invalid JSON request."},400,headers);}
    const title=String(body.title||"").trim(),summary=String(body.summary||"").trim(),markdown=String(body.markdown||"").trim();
    const tags=Array.isArray(body.tags)?body.tags.map(x=>String(x).trim()).filter(Boolean).slice(0,8):[];
    if(title.length<4||title.length>120||summary.length<20||summary.length>300||markdown.length<50||markdown.length>50000)return json({error:"Check the title (4–120 chars), summary (20–300 chars), and article (50–50,000 chars)."},400,headers);
    const owner=env.GITHUB_REPO_OWNER,repo=env.GITHUB_REPO_NAME,branch=env.GITHUB_BRANCH||"redesign",token=session.token;
    const indexPath="blogs/posts/index.json", idx=await githubFetch(`/repos/${owner}/${repo}/contents/${indexPath}?ref=${encodeURIComponent(branch)}`,token);
    if(!idx.ok)return json({error:"Could not load published article index."},502,headers);
    const indexFile=await idx.json();let posts;try{posts=JSON.parse(decodeBase64Utf8(indexFile.content));}catch{return json({error:"Published article index is invalid."},502,headers);}
    const post=posts.find(x=>x.slug===slug);if(!post)return json({error:"Article not found."},404,headers);
    const filePath=`blogs/${post.file}`, old=await githubFetch(`/repos/${owner}/${repo}/contents/${filePath}?ref=${encodeURIComponent(branch)}`,token);
    if(!old.ok)return json({error:"Could not read article file."},502,headers);
    const oldFile=await old.json();
    const saved=await githubFetch(`/repos/${owner}/${repo}/contents/${filePath}`,token,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:`Edit blog: ${title}`,content:base64Utf8(markdown+"\n"),sha:oldFile.sha,branch})});
    if(!saved.ok)return json({error:"Could not update article content."},502,headers);
    Object.assign(post,{title,summary,tags,updatedAt:new Date().toISOString(),readingTime:`${Math.max(1,Math.ceil(markdown.split(/\s+/).filter(Boolean).length/200))} min read`});
    const update=await githubFetch(`/repos/${owner}/${repo}/contents/${indexPath}`,token,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:`Update blog index: ${title}`,content:base64Utf8(JSON.stringify(posts,null,2)+"\n"),sha:indexFile.sha,branch})});
    if(!update.ok)return json({error:"Article content saved, but its index update failed."},502,headers);
    try { await updateSitemap(owner, repo, branch, token, posts, env.SITE_ORIGIN); } catch (error) { console.error("Sitemap update failed:", error); }
    let sharePreview = null;
    try { sharePreview = await writeArticleSharePage(owner, repo, branch, token, post, markdown, origin || env.SITE_ORIGIN || "https://amanadhikari.info.np", false); } catch (error) { console.error("Share preview update failed:", error); }
    return json({ok:true,post,branch,shareUrl:sharePreview?.shareUrl||null},200,headers);
  }

  if (path.startsWith("/api/posts/") && request.method === "DELETE") {
    const session=await getSession(request,env);
    if(!session)return json({error:"Please sign in again."},401,headers);
    if(request.headers.get("X-CSRF-Token")!==session.csrf)return json({error:"Invalid request token."},403,headers);
    const slug=decodeURIComponent(path.slice("/api/posts/".length));
    if(!/^[a-z0-9-]{1,70}$/.test(slug))return json({error:"Invalid article identifier."},400,headers);
    const owner=env.GITHUB_REPO_OWNER,repo=env.GITHUB_REPO_NAME,branch=env.GITHUB_BRANCH||"redesign",token=session.token,indexPath="blogs/posts/index.json";
    const idx=await githubFetch(`/repos/${owner}/${repo}/contents/${indexPath}?ref=${encodeURIComponent(branch)}`,token);
    if(!idx.ok)return json({error:"Could not load article index."},502,headers);
    const indexFile=await idx.json();let posts;try{posts=JSON.parse(decodeBase64Utf8(indexFile.content));}catch{return json({error:"Article index is invalid."},502,headers);}
    const post=posts.find(x=>x.slug===slug);if(!post)return json({error:"Article not found."},404,headers);
    const filePath=`blogs/${post.file}`, file=await githubFetch(`/repos/${owner}/${repo}/contents/${filePath}?ref=${encodeURIComponent(branch)}`,token);
    if(!file.ok)return json({error:"Could not locate article file."},502,headers);
    const fileData=await file.json();
    const removed=await githubFetch(`/repos/${owner}/${repo}/contents/${filePath}`,token,{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:`Delete blog: ${post.title}`,sha:fileData.sha,branch})});
    if(!removed.ok)return json({error:"Could not delete article file."},502,headers);
    const remaining=posts.filter(x=>x.slug!==slug);
    const update=await githubFetch(`/repos/${owner}/${repo}/contents/${indexPath}`,token,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:`Remove blog from index: ${post.title}`,content:base64Utf8(JSON.stringify(remaining,null,2)+"\n"),sha:indexFile.sha,branch})});
    if(!update.ok)return json({error:"Article file deleted, but index update failed. Check GitHub before retrying."},502,headers);
    try { await updateSitemap(owner, repo, branch, token, remaining, env.SITE_ORIGIN); } catch (error) { console.error("Sitemap update failed:", error); }
    return json({ok:true,slug,branch},200,headers);
  }

  if (path === "/api/upload" && request.method === "POST") {
    const session = await getSession(request, env);
    if (!session) return json({ error: "Please sign in again." }, 401, headers);
    if (request.headers.get("X-CSRF-Token") !== session.csrf) return json({ error: "Invalid request token." }, 403, headers);
    const edgeLimit = await env.BLOG_API_LIMITER.limit({ key: "upload:" + session.id });
    if (!edgeLimit.success) return json({ error: "Upload rate limit reached. Please wait before trying again." }, 429, { ...headers, "Retry-After": "60" });
    const maxRequestBytes = 7_200_000;
    const declaredLength = Number(request.headers.get("Content-Length") || 0);
    if (declaredLength > maxRequestBytes) return json({ error: "Upload request is too large." }, 413, headers);
    let rawBody;
    try { rawBody = await request.text(); } catch { return json({ error: "Invalid upload request." }, 400, headers); }
    if (new TextEncoder().encode(rawBody).byteLength > maxRequestBytes) return json({ error: "Upload request is too large." }, 413, headers);
    let body;
    try { body = JSON.parse(rawBody); } catch { return json({ error: "Invalid upload request." }, 400, headers); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Invalid upload request." }, 400, headers);
    const title = String(body.title || "").trim();
    if (title.length < 4 || title.length > 120) return json({ error: "Enter an article title (4–120 characters) before uploading media." }, 400, headers);
    const filename = String(body.filename || "").split(/[\\\\/]/).pop().replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 100);
    const mimeType = String(body.mimeType || "");
    const contentBase64 = String(body.contentBase64 || "");
    const isPdf = mimeType === "application/pdf" && filename.toLowerCase().endsWith(".pdf");
    const imageTypes = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif" };
    const maxBytes = isPdf ? 5 * 1024 * 1024 : 2 * 1024 * 1024;
    if (!filename || (!isPdf && !imageTypes[mimeType])) return json({ error: "Only JPG, PNG, WEBP, GIF images and PDF files are allowed." }, 400, headers);
    if (isPdf && contentBase64.length > Math.ceil(maxBytes * 4 / 3) + 8) return json({ error: "PDF files must be 5 MB or smaller." }, 413, headers);
    if (!isPdf && contentBase64.length > Math.ceil(maxBytes * 4 / 3) + 8) return json({ error: "Images must be 2 MB or smaller." }, 413, headers);
    if (!contentBase64 || contentBase64.length % 4 !== 0 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(contentBase64)) return json({ error: "Invalid file encoding." }, 400, headers);
    let fileBytes;
    try {
      const binary = atob(contentBase64);
      fileBytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    } catch {
      return json({ error: "Invalid file encoding." }, 400, headers);
    }
    if (!fileBytes.length || fileBytes.byteLength > maxBytes) return json({ error: isPdf ? "PDF files must be 5 MB or smaller." : "Images must be 2 MB or smaller." }, 413, headers);
    const startsWith = (...signature) => signature.every((byte, index) => fileBytes[index] === byte);
    const asciiAt = (value, offset = 0) => value.split("").every((char, index) => fileBytes[offset + index] === char.charCodeAt(0));
    const signatureMatches = isPdf
      ? asciiAt("%PDF-")
      : mimeType === "image/jpeg" ? startsWith(0xFF, 0xD8, 0xFF)
      : mimeType === "image/png" ? startsWith(0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)
      : mimeType === "image/gif" ? asciiAt("GIF87a") || asciiAt("GIF89a")
      : mimeType === "image/webp" ? asciiAt("RIFF") && asciiAt("WEBP", 8)
      : false;
    if (!signatureMatches) return json({ error: "The file contents do not match the selected file type. Please choose a valid JPG, PNG, WEBP, GIF or PDF file." }, 400, headers);
    const slug = slugify(title) || "untitled";
    const extension = isPdf ? ".pdf" : imageTypes[mimeType];
    const safeName = filename.replace(/\.[^.]+$/, "").slice(0, 80) + extension;
    const filePath = `blogs/assets/${slug}/${safeName}`;
    const owner = env.GITHUB_REPO_OWNER;
    const repo = env.GITHUB_REPO_NAME;
    const branch = env.GITHUB_BRANCH || "redesign";
    const response = await githubFetch(`/repos/${owner}/${repo}/contents/${filePath}`, session.token, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: `Add blog media: ${safeName}`, content: contentBase64, branch })
    });
    const result = await response.json();
    if (!response.ok) return json({ error: result.message || "Could not upload the file to GitHub." }, 502, headers);
    return json({ ok: true, path: `assets/${slug}/${safeName}`, branch }, 201, headers);
  }

  if (path === "/api/posts" && request.method === "POST") {
    const session = await getSession(request, env);
    if (!session) return json({ error: "Please sign in again." }, 401, headers);
    if (request.headers.get("X-CSRF-Token") !== session.csrf) return json({ error: "Invalid request token. Refresh and try again." }, 403, headers);
    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON request." }, 400, headers); }
    const title = String(body.title || "").trim();
    const summary = String(body.summary || "").trim();
    const markdown = String(body.markdown || "").trim();
    const tags = Array.isArray(body.tags) ? body.tags.map((tag) => String(tag).trim()).filter(Boolean).slice(0, 8) : [];
    if (title.length < 4 || title.length > 120 || summary.length < 20 || summary.length > 300 || markdown.length < 50 || markdown.length > 50000) {
      return json({ error: "Check the title (4–120 chars), summary (20–300 chars), and article (50–50,000 chars)." }, 400, headers);
    }
    const slug = slugify(title);
    if (!slug) return json({ error: "Please use a title containing letters or numbers." }, 400, headers);
    const owner = env.GITHUB_REPO_OWNER;
    const repo = env.GITHUB_REPO_NAME;
    const branch = env.GITHUB_BRANCH || "redesign";
    const filePath = `blogs/posts/${slug}.md`;
    const token = session.token;
    const existing = await githubFetch(`/repos/${owner}/${repo}/contents/${filePath}?ref=${encodeURIComponent(branch)}`, token);
    if (existing.status !== 404) return json({ error: "An article with this title may already exist. Change the title and try again." }, 409, headers);
    const createResponse = await githubFetch(`/repos/${owner}/${repo}/contents/${filePath}`, token, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: `Add blog: ${title}`, content: base64Utf8(markdown + "\n"), branch })
    });
    const created = await createResponse.json();
    if (!createResponse.ok) return json({ error: created.message || "Could not save the article to GitHub." }, 502, headers);

    const manifestPath = "blogs/posts/index.json";
    const manifestResponse = await githubFetch(`/repos/${owner}/${repo}/contents/${manifestPath}?ref=${encodeURIComponent(branch)}`, token);
    if (!manifestResponse.ok) return json({ error: "Article file was saved, but the article list could not be read. Contact the site administrator before retrying." }, 502, headers);
    const manifestFile = await manifestResponse.json();
    let posts;
    try { posts = JSON.parse(decodeBase64Utf8(manifestFile.content)); } catch { return json({ error: "Article file was saved, but the article list JSON could not be parsed." }, 502, headers); }
    const wordCount = markdown.split(/\s+/).filter(Boolean).length;
    const publishedAt = new Date().toISOString();
    const post = { slug, title, summary, date: publishedAt.slice(0, 10), publishedAt, readingTime: `${Math.max(1, Math.ceil(wordCount / 200))} min read`, tags, file: `posts/${slug}.md` };
    posts.push(post);
    const updateResponse = await githubFetch(`/repos/${owner}/${repo}/contents/${manifestPath}`, token, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: `Publish blog: ${title}`, content: base64Utf8(JSON.stringify(posts, null, 2) + "\n"), sha: manifestFile.sha, branch })
    });
    const updated = await updateResponse.json();
    if (!updateResponse.ok) return json({ error: "The article file was saved, but updating the blog index failed. Please check GitHub before retrying." }, 502, headers);
    try { await updateSitemap(owner, repo, branch, token, posts, env.SITE_ORIGIN); } catch (error) { console.error("Sitemap update failed:", error); }
    let sharePreview = null;
    try { sharePreview = await writeArticleSharePage(owner, repo, branch, token, post, markdown, origin || env.SITE_ORIGIN || "https://amanadhikari.info.np", false); } catch (error) { console.error("Share preview creation failed:", error); }
    return json({ ok: true, post, branch, shareUrl: sharePreview?.shareUrl || null, commit: updated.commit?.sha || created.commit?.sha }, 201, headers);
  }

  return json({ error: "Not found." }, 404, headers);
}
export default {
  async fetch(request, env) {
    try { return await handle(request, env); }
    catch (error) {
      console.error("Worker request failed:", error);
      return json({ error: "The server encountered an error. Check Worker logs." }, 500);
    }
  }
};