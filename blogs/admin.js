const API_BASE = "https://aman-blog-admin-api.amanadhikari373.workers.dev";
const loginPanel = document.getElementById("loginPanel");
const dashboard = document.getElementById("dashboard");
const statusBox = document.getElementById("adminStatus");
const form = document.getElementById("postForm");
let csrfToken = "";

function showStatus(message, type = "") {
  statusBox.textContent = message;
  statusBox.className = `admin-status ${type}`;
}
async function api(path, options = {}) {
  const response = await fetch(API_BASE + path, {
    credentials: "include",
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed. Please try again.");
  return data;
}
async function loadSession() {
  try {
    const data = await api("/api/me", { method: "GET", headers: {} });
    csrfToken = data.csrf;
    loginPanel.hidden = true;
    dashboard.hidden = false;
    const user = data.user;
    document.getElementById("adminUser").innerHTML = `<img src="${String(user.avatar || "").replace(/"/g, "&quot;")}" alt=""><span>Signed in as <strong>${String(user.name || user.login).replace(/[&<>"']/g, "")}</strong> (@${String(user.login).replace(/[&<>"']/g, "")})</span>`;
  } catch {
    loginPanel.hidden = false;
    dashboard.hidden = true;
  }
}
document.getElementById("loginButton").addEventListener("click", () => {
  window.location.href = API_BASE + "/auth/login";
});
document.getElementById("logoutButton").addEventListener("click", async () => {
  try {
    await api("/api/logout", { method: "POST", headers: { "X-CSRF-Token": csrfToken }, body: "{}" });
    csrfToken = "";
    form.reset();
    showStatus("You have signed out.");
    await loadSession();
  } catch (error) { showStatus(error.message, "error"); }
});
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = document.getElementById("publishButton");
  button.disabled = true;
  button.textContent = "Publishing…";
  showStatus("Saving your article to GitHub…");
  const payload = {
    title: document.getElementById("postTitle").value.trim(),
    summary: document.getElementById("postSummary").value.trim(),
    tags: document.getElementById("postTags").value.split(",").map((tag) => tag.trim()).filter(Boolean),
    markdown: document.getElementById("postMarkdown").value.trim()
  };
  try {
    const result = await api("/api/posts", { method: "POST", headers: { "X-CSRF-Token": csrfToken }, body: JSON.stringify(payload) });
    showStatus(`Published “${result.post.title}” to the ${result.branch} branch. It is saved in GitHub; the live main site is unchanged.`, "success");
    form.reset();
  } catch (error) { showStatus(error.message, "error"); }
  finally { button.disabled = false; button.textContent = "Publish to redesign branch"; }
});
loadSession();