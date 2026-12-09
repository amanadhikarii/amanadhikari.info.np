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
  return allowed.includes(origin) ? origin : "";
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
function slugify(value) {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70);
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
    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid message request." }, 400, headers); }
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const message = String(body.message || "").trim();
    const website = String(body.website || "").trim();
    if (website) return json({ ok: true }, 201, headers);
    if (name.length < 2 || name.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120 || message.length < 10 || message.length > 3000) {
      return json({ error: "Please provide a valid name, email address, and message (10–3,000 characters)." }, 400, headers);
    }
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
    const rateHash = [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
    const rateKey = "contact-rate:" + rateHash;
    if (await env.BLOG_SESSIONS.get(rateKey)) return json({ error: "Please wait a little before sending another message." }, 429, headers);
    await env.BLOG_SESSIONS.put(rateKey, "1", { expirationTtl: 60 });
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
      let body; try { body = await request.json(); } catch { return json({ error: "Invalid view request." }, 400, headers); }
      const visitorId = String(body.visitorId || "");
      if (visitorId.length < 20 || visitorId.length > 160) return json({ error: "Invalid visitor identifier." }, 400, headers);
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(visitorId));
      const visitorHash = [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
      const visitorKey = "blog-viewer:" + slug + ":" + visitorHash;
      if (!(await env.BLOG_SESSIONS.get(visitorKey))) {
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
      const match = key.name.match(/^blog-views-daily:(\\d{4}-\\d{2}-\\d{2}):[a-z0-9-]{1,70}$/);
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
    Object.assign(post,{title,summary,tags,readingTime:`${Math.max(1,Math.ceil(markdown.split(/\s+/).filter(Boolean).length/200))} min read`});
    const update=await githubFetch(`/repos/${owner}/${repo}/contents/${indexPath}`,token,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:`Update blog index: ${title}`,content:base64Utf8(JSON.stringify(posts,null,2)+"\n"),sha:indexFile.sha,branch})});
    if(!update.ok)return json({error:"Article content saved, but its index update failed."},502,headers);
    return json({ok:true,post,branch},200,headers);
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
    return json({ok:true,slug,branch},200,headers);
  }

  if (path === "/api/upload" && request.method === "POST") {
    const session = await getSession(request, env);
    if (!session) return json({ error: "Please sign in again." }, 401, headers);
    if (request.headers.get("X-CSRF-Token") !== session.csrf) return json({ error: "Invalid request token." }, 403, headers);
    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid upload request." }, 400, headers); }
    const title = String(body.title || "").trim();
    if (title.length < 4 || title.length > 120) return json({ error: "Enter an article title (4–120 characters) before uploading media." }, 400, headers);
    const filename = String(body.filename || "").split(/[\\/]/).pop().replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 100);
    const mimeType = String(body.mimeType || "");
    const contentBase64 = String(body.contentBase64 || "");
    const isPdf = mimeType === "application/pdf" && filename.toLowerCase().endsWith(".pdf");
    const imageTypes = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif" };
    const maxBytes = isPdf ? 5 * 1024 * 1024 : 2 * 1024 * 1024;
    if (!filename || (!isPdf && !imageTypes[mimeType])) return json({ error: "Only JPG, PNG, WEBP, GIF images and PDF files are allowed." }, 400, headers);
    if (isPdf && contentBase64.length > Math.ceil(maxBytes * 4 / 3) + 8) return json({ error: "PDF files must be 5 MB or smaller." }, 413, headers);
    if (!isPdf && contentBase64.length > Math.ceil(maxBytes * 4 / 3) + 8) return json({ error: "Images must be 2 MB or smaller." }, 413, headers);
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(contentBase64)) return json({ error: "Invalid file encoding." }, 400, headers);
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
    return json({ ok: true, post, branch, commit: updated.commit?.sha || created.commit?.sha }, 201, headers);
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