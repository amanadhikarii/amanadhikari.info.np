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
const mediaFile = document.getElementById("mediaFile");
document.getElementById("uploadMediaButton").addEventListener("click", async () => {
  const file = mediaFile.files[0];
  if (!file) return showStatus("Choose an image or PDF first.", "error");
  const isPdf = file.type === "application/pdf";
  const limit = isPdf ? 5 * 1024 * 1024 : 2 * 1024 * 1024;
  if ((!isPdf && !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) || file.size > limit) {
    return showStatus(isPdf ? "PDF files must be 5 MB or smaller." : "Choose a JPG, PNG, WEBP or GIF image up to 2 MB.", "error");
  }
  const title = document.getElementById("postTitle").value.trim();
  if (title.length < 4) return showStatus("Enter the article title before uploading media.", "error");
  const button = document.getElementById("uploadMediaButton");
  button.disabled = true;
  button.textContent = "Uploading…";
  try {
    const base64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.onerror = () => reject(new Error("Could not read this file."));
      reader.readAsDataURL(file);
    });
    const result = await api("/api/upload", {
      method: "POST",
      headers: { "X-CSRF-Token": csrfToken },
      body: JSON.stringify({ title, filename: file.name, mimeType: file.type, contentBase64: base64 })
    });
    const description = document.getElementById("mediaAlt").value.trim() || file.name;
    let snippet;
    if (isPdf) {
      snippet = "\n\n[📄 " + description.replace(/[\[\]]/g, "") + "]( " + result.path + " )\n\n";
    } else {
      const align = document.getElementById("mediaAlign").value;
      const size = document.getElementById("mediaSize").value;
      snippet = "\n\n<figure class=\"article-media article-media-" + align + " article-media-" + size + "\">\n  <img src=\"" + result.path + "\" alt=\"" + description.replace(/[\"<>]/g, "") + "\" loading=\"lazy\">\n  <figcaption>" + description.replace(/[&<>]/g, "") + "</figcaption>\n</figure>\n\n";
    }
    const editor = document.getElementById("postMarkdown");
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    editor.setRangeText(snippet, start, end, "end");
    editor.focus();
    showStatus("Uploaded " + file.name + " and inserted it into the article. Remember to publish the article to save your changes.", "success");
    mediaFile.value = "";
  } catch (error) { showStatus(error.message, "error"); }
  finally { button.disabled = false; button.textContent = "Upload and insert into article"; }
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