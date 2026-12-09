const API_BASE="https://aman-blog-admin-api.amanadhikari373.workers.dev";
document.body.classList.add("is-auth-loading");
const loginPanel=document.getElementById("loginPanel"),dashboard=document.getElementById("dashboard"),statusBox=document.getElementById("adminStatus"),form=document.getElementById("postForm");
let csrfToken="",editingPostSlug="",editingDraftSlug="";
function showStatus(m,t=""){statusBox.textContent=m;statusBox.className="admin-status "+t;}
async function api(path,options={}){const response=await fetch(API_BASE+path,{credentials:"include",...options,headers:{"Content-Type":"application/json",...(options.headers||{})}});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"Request failed.");return data;}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function payload(){const editorHtml=window.blogQuill?window.blogQuill.root.innerHTML:document.getElementById("postMarkdown").value;return{title:document.getElementById("postTitle").value.trim(),summary:document.getElementById("postSummary").value.trim(),tags:document.getElementById("postTags").value.split(",").map(x=>x.trim()).filter(Boolean),markdown:editorHtml.trim()};}
function fillEditor(data,kind,slug){
  const formHost=kind==="draft"?document.getElementById("draftEditorHost"):document.getElementById("newArticleEditorHost");
  formHost.appendChild(form);
  form.hidden=false;
  if(kind==="draft")document.getElementById("draftEditorHost").hidden=false;
  document.getElementById("postTitle").value=data.title||"";
  document.getElementById("postSummary").value=data.summary||"";
  document.getElementById("postTags").value=(data.tags||[]).join(", ");
  document.getElementById("postMarkdown").value=data.markdown||"";
  if(window.blogQuill){const source=String(data.markdown||"");const html=source.trim().startsWith("<")?source:(window.marked?marked.parse(source):source);window.blogQuill.clipboard.dangerouslyPasteHTML(html);}
  editingPostSlug=kind==="post"?slug:"";
  editingDraftSlug=kind==="draft"?slug:"";
  const editorTitle=document.querySelector("#postForm .editor-heading h2");if(editorTitle)editorTitle.textContent=kind==="draft"?"Edit saved draft":"Write a new article";
  document.getElementById("publishButton").textContent=editingPostSlug?"Save article changes":"Publish article";
  document.getElementById("saveDraftButton").textContent=editingDraftSlug?"Update saved draft":"Save as draft";
  showAdminView("editor");
}
async function loadContactMessages(){
  const list=document.getElementById("contactMessagesList");
  if(!list)return [];
  try{
    const data=await api("/api/contact-messages",{method:"GET",headers:{}});
    const messages=data.messages||[];
    const messageCount=document.getElementById("overviewMessageCount");
    const messageUpdate=document.getElementById("overviewMessageUpdate");
    if(messageCount)messageCount.textContent=String(messages.length);
    if(messageUpdate){const unread=messages.filter(m=>!m.read).length;messageUpdate.textContent=unread?unread+" unread message"+(unread===1?"":"s"):"All messages are read";}
    list.innerHTML=messages.length?messages.map(m=>'<article class="contact-inbox-item '+(m.read?'is-read':'is-unread')+'"><div class="contact-inbox-meta"><strong>'+esc(m.name)+'</strong><span>'+esc(new Date(m.createdAt).toLocaleString())+'</span></div><a class="contact-inbox-email" href="mailto:'+encodeURIComponent(m.email)+'">'+esc(m.email)+'</a><p>'+esc(m.message).replace(/\\n/g,"<br>")+'</p><div class="managed-actions">'+(m.read?'':'<button type="button" data-message-read="'+esc(m.id)+'">Mark read</button>')+'<button type="button" class="danger" data-message-delete="'+esc(m.id)+'">Delete</button></div></article>').join(""):"<p>Your inbox is empty. New contact messages will appear here.</p>";
    return messages;
  }catch(e){list.innerHTML="<p>Could not load contact messages. "+esc(e.message)+"</p>";return [];}
}
function renderOverviewActivity(posts,drafts,messages){
  const host=document.getElementById("overviewRecentActivity");if(!host)return;
  const items=[
    ...posts.map(p=>({kind:"Published",title:p.title,date:p.publishedAt||p.date||""})),
    ...drafts.map(d=>({kind:"Draft updated",title:d.title,date:d.updatedAt||""})),
    ...messages.map(m=>({kind:"Visitor message",title:"Message from "+m.name,date:m.createdAt||""}))
  ].filter(x=>x.date).sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,6);
  host.innerHTML=items.length?items.map(item=>'<div class="overview-activity-item"><span class="activity-dot '+(item.kind==="Visitor message"?"activity-message":item.kind==="Draft updated"?"activity-draft":"")+'"></span><div><strong>'+esc(item.title)+'</strong><small>'+esc(item.kind)+' · '+esc(new Date(item.date).toLocaleString())+'</small></div></div>').join(""):'<p class="overview-empty">No recent activity yet.</p>';
}
async function loadOverviewAnalytics(posts,drafts,messages){
  const draftCount=document.getElementById("overviewDraftCount");if(draftCount)draftCount.textContent=String(drafts.length);
  const chart=document.getElementById("overviewViewsChart"),top=document.getElementById("overviewTopArticles");
  try{
    const [viewResults,summary]=await Promise.all([
      Promise.all(posts.map(async post=>{try{const result=await api("/api/views/"+encodeURIComponent(post.slug),{method:"GET",headers:{}});return {...post,views:Number(result.views||0)};}catch{return {...post,views:0};}})),
      api("/api/views-summary",{method:"GET",headers:{}}).catch(error=>({summaryError:error}))
    ]);
    const total=viewResults.reduce((sum,post)=>sum+post.views,0);
    const totalNode=document.getElementById("overviewTotalViews");if(totalNode)totalNode.textContent=total.toLocaleString();
    const averageNode=document.getElementById("overviewAverageViews");if(averageNode)averageNode.textContent=posts.length?(total/posts.length).toFixed(1):"0";
    const monthPrefix=new Date().toISOString().slice(0,7),days=summary.days||[];
    const monthViews=days.filter(day=>day.date.startsWith(monthPrefix)).reduce((sum,day)=>sum+Number(day.views||0),0);
    const monthNode=document.getElementById("overviewMonthViews");if(monthNode)monthNode.textContent=monthViews.toLocaleString();
    if(chart){
      if(!summary.summaryError){
        const lastSeven=days.slice(-7),max=Math.max(1,...lastSeven.map(day=>Number(day.views||0)));
        chart.innerHTML='<div class="overview-bars">'+lastSeven.map(day=>{const value=Number(day.views||0),height=Math.max(value?8:3,Math.round(value/max*100));return '<div class="overview-bar-column"><strong>'+value.toLocaleString()+'</strong><span class="overview-bar-track"><i style="height:'+height+'%"></i></span><small>'+new Date(day.date+"T00:00:00Z").toLocaleDateString(undefined,{weekday:"short",timeZone:"UTC"})+'</small></div>';}).join("")+'</div><p class="overview-chart-note">Daily tracking begins after the updated Worker is deployed; older daily totals cannot be reconstructed.</p>';
      }else{chart.innerHTML='<p class="overview-empty">Daily trend data will appear after the updated Worker is deployed.</p>';}
    }
    if(top){
      const ranked=viewResults.sort((a,b)=>b.views-a.views).slice(0,5);
      top.innerHTML=ranked.length?ranked.map((post,index)=>'<div class="overview-rank-item"><span class="overview-rank-number">'+(index+1)+'</span><div><strong>'+esc(post.title)+'</strong><small>'+esc(post.date||"Published")+'</small></div><b>'+post.views.toLocaleString()+' views</b></div>').join(""):'<p class="overview-empty">Publish an article to see its performance here.</p>';
    }
  }catch(error){
    if(chart)chart.innerHTML='<p class="overview-empty">Daily trend data will appear after the updated Worker is deployed.</p>';
    if(top)top.innerHTML='<p class="overview-empty">Article rankings are temporarily unavailable.</p>';
    showStatus("Article view counts: "+error.message,"error");
  }
  renderOverviewActivity(posts,drafts,messages);
}
function wrapPreviewCanvasText(context, text, maxWidth, maxLines) {
  const words = String(text || "").split(/\\s+/).filter(Boolean);
  const lines = []; let line = "";
  for (const word of words) {
    const next = line ? line + " " + word : word;
    if (context.measureText(next).width > maxWidth && line) {
      lines.push(line); line = word;
      if (lines.length === maxLines - 1) {
        if (words.length > lines.join(" ").split(/\\s+/).length + 1) line += "…";
        lines.push(line); return lines;
      }
    } else line = next;
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines;
}
function createArticlePreviewPng(post) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200; canvas.height = 630;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Preview image could not be created.");
  const gradient = context.createLinearGradient(0, 0, 1200, 630);
  gradient.addColorStop(0, "#f0f2ff"); gradient.addColorStop(1, "#eaf5f5");
  context.fillStyle = gradient; context.fillRect(0, 0, 1200, 630);
  context.fillStyle = "rgba(255,255,255,.82)";
  context.beginPath(); context.roundRect(48, 48, 1104, 534, 30); context.fill();
  context.fillStyle = "#625bb7"; context.font = "700 22px Arial"; context.letterSpacing = "5px";
  context.fillText("ARTICLE PREVIEW", 86, 142);
  context.strokeStyle = "#d9deee"; context.lineWidth = 2; context.beginPath(); context.moveTo(86, 174); context.lineTo(1114, 174); context.stroke();
  context.fillStyle = "#202943"; context.font = "700 48px Arial"; context.letterSpacing = "0px";
  const titleLines = wrapPreviewCanvasText(context, post.title || "Article", 1010, 3);
  titleLines.forEach((line, index) => context.fillText(line, 84, 235 + index * 58));
  context.fillStyle = "#59647a"; context.font = "25px Arial";
  const summaryLines = wrapPreviewCanvasText(context, post.summary || "", 1010, 3);
  const summaryY = 235 + titleLines.length * 58 + 34;
  summaryLines.forEach((line, index) => context.fillText(line, 86, summaryY + index * 34));
  context.fillStyle = "#777e9a"; context.font = "20px Arial";
  context.fillText("By Aman Adhikari", 86, 535);
  return canvas.toDataURL("image/png").split(",")[1];
}
async function syncArticleSharePreviews(posts) {
  const slugs = posts.map(post => post.slug).filter(Boolean);
  if (!slugs.length) return;
  const previews = [];
  for (const post of posts) {
    try {
      const detail = await api("/api/posts/" + encodeURIComponent(post.slug), { method: "GET", headers: {} });
      const markdown = String(detail.markdown || "");
      const hasImage = /<img\\b[^>]*?src\\s*=|!\\[[^\\]]*\\]\\(/i.test(markdown);
      if (!hasImage) previews.push({ slug: post.slug, contentBase64: createArticlePreviewPng(post) });
    } catch {}
  }
  await api("/api/share-pages", { method: "POST", headers: { "X-CSRF-Token": csrfToken }, body: JSON.stringify({ slugs, previews }) });
}

async function loadManagement(){
  const published=document.getElementById("publishedList"),drafts=document.getElementById("draftList");
  let p=[],d=[];
  try{
    const result=await api("/api/posts",{method:"GET",headers:{}});
    p=result.posts||[];
    if(p.length)syncArticleSharePreviews(p).catch(()=>{});
    const postCount=document.getElementById("overviewPostCount"),postUpdate=document.getElementById("overviewPostUpdate");
    if(postCount)postCount.textContent=String(p.length);
    if(postUpdate){const latest=p.map(x=>x.date).filter(Boolean).sort().reverse()[0];postUpdate.textContent=latest?"Latest post · "+latest:"No articles published yet";}
    published.innerHTML=p.length?p.map(x=>'<div class="managed-item"><div><strong>'+esc(x.title)+'</strong><small>'+esc(x.date||"")+'</small></div><div class="managed-actions"><button type="button" data-edit-post="'+esc(x.slug)+'">Edit</button><button type="button" class="danger" data-delete-post="'+esc(x.slug)+'">Delete</button></div></div>').join(""):"<p>No published articles yet.</p>";
  }catch(e){published.textContent="Could not load articles.";showStatus("Published articles: "+e.message,"error");}
  try{
    const result=await api("/api/drafts",{method:"GET",headers:{}});
    d=result.drafts||[];
    drafts.innerHTML=d.length?d.map(x=>'<div class="managed-item"><div><strong>'+esc(x.title)+'</strong><small>Draft · '+esc((x.updatedAt||"").slice(0,10))+'</small></div><div class="managed-actions"><button type="button" data-edit-draft="'+esc(x.slug)+'">Edit</button><button type="button" class="danger" data-delete-draft="'+esc(x.slug)+'">Delete</button></div></div>').join(""):"<p>No saved drafts yet.</p>";
  }catch(e){drafts.textContent="Could not load drafts.";}
  let messages=[];try{messages=await loadContactMessages();}catch(e){showStatus("Inbox: "+e.message,"error");}
  await loadOverviewAnalytics(p,d,messages);
}
async function loadSession(){try{const data=await api("/api/me",{method:"GET",headers:{}});document.body.classList.remove("is-auth-loading","is-auth-screen");csrfToken=data.csrf;loginPanel.hidden=true;dashboard.hidden=false;const u=data.user;document.getElementById("adminUser").innerHTML='<img src="'+String(u.avatar||"").replace(/"/g,"&quot;")+'" alt=""><span>Signed in as <strong>'+esc(u.name||u.login)+'</strong> (@'+esc(u.login)+')</span>';await loadManagement();}catch(error){csrfToken="";document.body.classList.remove("is-auth-loading");document.body.classList.add("is-auth-screen");loginPanel.hidden=false;dashboard.hidden=true;if(error?.message&&!/session has ended|no active admin session/i.test(error.message))showStatus(error.message,"error");}}
function resetAdminSession(){
  // Use a top-level navigation instead of cross-origin fetch so reset does not depend on CORS/preflight.
  window.location.href=API_BASE+"/auth/logout";
}
document.getElementById("loginButton").addEventListener("click",()=>location.href=API_BASE+"/auth/login?return_to="+encodeURIComponent(location.origin));
document.getElementById("resetSessionButton").addEventListener("click",resetAdminSession);
document.getElementById("publishedList").addEventListener("click",async e=>{const edit=e.target.closest("[data-edit-post]"),del=e.target.closest("[data-delete-post]");if(edit){try{const slug=edit.dataset.editPost,d=await api("/api/posts/"+encodeURIComponent(slug),{method:"GET",headers:{}});fillEditor({...d.post,markdown:d.markdown},"post",slug);showStatus("Editing article: "+d.post.title);}catch(x){showStatus(x.message,"error");}}if(del){const slug=del.dataset.deletePost;if(!confirm("Delete this article? This action cannot be undone."))return;try{await api("/api/posts/"+encodeURIComponent(slug),{method:"DELETE",headers:{"X-CSRF-Token":csrfToken}});showStatus("Article deleted successfully.","success");await loadManagement();}catch(x){showStatus(x.message,"error");}}});
document.getElementById("draftList").addEventListener("click",async e=>{
  const edit=e.target.closest("[data-edit-draft]"),del=e.target.closest("[data-delete-draft]");
  if(edit){
    try{const slug=edit.dataset.editDraft,d=await api("/api/drafts/"+encodeURIComponent(slug),{method:"GET",headers:{}});fillEditor({...d.draft,markdown:d.markdown},"draft",slug);showStatus("Editing draft: "+d.draft.title);}
    catch(x){document.getElementById("draftList").textContent="Could not open this draft: "+x.message;}
  }
  if(del){
    const slug=del.dataset.deleteDraft;
    if(!confirm("Permanently delete this saved draft?"))return;
    try{await api("/api/drafts/"+encodeURIComponent(slug),{method:"DELETE",headers:{"X-CSRF-Token":csrfToken}});await loadManagement();if(editingDraftSlug===slug){form.reset();editingDraftSlug="";document.getElementById("draftEditorHost").hidden=true;document.getElementById("newArticleEditorHost").appendChild(form);showAdminView("drafts");}}
    catch(x){showStatus(x.message,"error");}
  }
});
const mediaFile=document.getElementById("mediaFile");
const mediaAlt=document.getElementById("mediaAlt");
const uploadMediaButton=document.getElementById("uploadMediaButton");
const inlineImageFiles=document.getElementById("inlineImageFiles");
async function readFileBase64(file){
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=()=>reject(new Error("Could not read "+file.name));reader.readAsDataURL(file);});
}
function blogAssetUrl(path){return new URL('/blogs/'+String(path||''),window.location.origin).href;}
async function uploadBlogAsset(file,title){
  const base64=await readFileBase64(file);
  return api("/api/upload",{method:"POST",headers:{"X-CSRF-Token":csrfToken},body:JSON.stringify({title,filename:Date.now()+"-"+file.name,mimeType:file.type,contentBase64:base64})});
}
document.getElementById("insertImageButton").addEventListener("click",()=>inlineImageFiles.click());
inlineImageFiles.addEventListener("change",async()=>{
  const files=Array.from(inlineImageFiles.files||[]);
  if(!files.length)return;
  const title=document.getElementById("postTitle").value.trim();
  if(title.length<4||title.length>120){showStatus("Enter an article title (4–120 characters) before adding pictures.","error");inlineImageFiles.value="";document.getElementById("postTitle").focus();return;}
  const quill=window.blogQuill;
  if(!quill){showStatus("The article editor is still loading. Please try again.","error");inlineImageFiles.value="";return;}
  const button=document.getElementById("insertImageButton");
  button.disabled=true;let inserted=0;
  try{
    for(const file of files){
      if(!["image/jpeg","image/png","image/webp","image/gif"].includes(file.type)||file.size>2*1024*1024){
        showStatus(file.name+" was skipped. Use JPG, PNG, WEBP or GIF up to 2 MB each.","error");continue;
      }
      const result=await uploadBlogAsset(file,title);
      const range=quill.getSelection(true);const index=range?range.index:quill.getLength()-1;
      const imageUrl=blogAssetUrl(result.path);quill.insertEmbed(index,"image",imageUrl,"user");
      const image=quill.root.querySelector('img[src="'+CSS.escape(imageUrl)+'"]');
      if(image)image.setAttribute("alt",file.name.replace(/\\.[^.]+$/,""));
      quill.setSelection(index+1,0,"silent");inserted++;
    }
    if(inserted)showStatus(inserted+" picture"+(inserted===1?"":"s")+" inserted into the article. Save your draft or publish to keep them.","success");
  }catch(error){showStatus(error.message,"error");}
  finally{button.disabled=false;inlineImageFiles.value="";}
});
async function uploadSelectedMedia(){
  const files=Array.from(mediaFile.files||[]);
  if(!files.length)return showStatus("Choose one or more PDF files first.","error");
  const title=document.getElementById("postTitle").value.trim();
  if(title.length<4||title.length>120){showStatus("Enter an article title (4–120 characters) before adding PDF files.","error");document.getElementById("postTitle").focus();return;}
  const quill=window.blogQuill;
  if(!quill)return showStatus("The article editor is still loading. Please try again.","error");
  const button=uploadMediaButton;button.disabled=true;button.textContent="Uploading PDFs…";
  let inserted=0;
  try{
    for(const file of files){
      if(file.type!=="application/pdf"&&!file.name.toLowerCase().endsWith(".pdf")){showStatus(file.name+" was skipped. Only PDF files are accepted.","error");continue;}
      if(file.size>5*1024*1024){showStatus(file.name+" was skipped. PDF limit is 5 MB.","error");continue;}
      const result=await uploadBlogAsset(file,title);
      const label=(mediaAlt.value.trim()||file.name).replace(/[\[\]]/g,"");
      let index=Math.max(0,quill.getLength()-1);
      const hasHeading=quill.getText().includes("PDF attachments");
      if(!hasHeading){
        if(index>0&&quill.getText().trim())quill.insertText(index,"\n","user"),index++;
        quill.insertText(index,"PDF attachments\n",{header:2},"user");index+=("PDF attachments\n").length;
      }else{
        index=quill.getLength()-1;
        if(index>0&&!quill.getText().endsWith("\n\n"))quill.insertText(index,"\n","user"),index++;
      }
      quill.insertText(index,label,{link:blogAssetUrl(result.path)},"user");
      quill.insertText(index+label.length,"\n","user");
      inserted++;
    }
    if(inserted)showStatus(inserted+" PDF"+(inserted===1?"":"s")+" added to the end of the article. Save your draft or publish to keep the download links.","success");
  }catch(error){showStatus(error.message,"error");}
  finally{button.disabled=false;button.textContent="Upload PDFs and add download links";mediaFile.value="";}
}
uploadMediaButton.addEventListener("click",uploadSelectedMedia);
document.getElementById("saveDraftButton").addEventListener("click",async()=>{
  const b=document.getElementById("saveDraftButton"),wasEditingDraft=!!editingDraftSlug;
  b.disabled=true;b.textContent="Saving…";
  try{
    const path=wasEditingDraft?"/api/drafts/"+encodeURIComponent(editingDraftSlug):"/api/drafts";
    const d=await api(path,{method:wasEditingDraft?"PUT":"POST",headers:{"X-CSRF-Token":csrfToken},body:JSON.stringify(payload())});
    editingPostSlug="";
    if(wasEditingDraft){editingDraftSlug=d.draft.slug;showStatus("Draft changes saved.","success");}
    else{form.reset();editingDraftSlug="";}
    await loadManagement();
  }catch(x){showStatus(x.message,"error");}
  finally{b.disabled=false;b.textContent=editingDraftSlug?"Update saved draft":"Save as draft";}
});
form.addEventListener("submit",async e=>{
  e.preventDefault();
  const b=document.getElementById("publishButton"),wasEditingDraft=!!editingDraftSlug;
  b.disabled=true;b.textContent="Publishing…";
  try{
    const path=editingPostSlug?"/api/posts/"+encodeURIComponent(editingPostSlug):"/api/posts";
    const d=await api(path,{method:editingPostSlug?"PUT":"POST",headers:{"X-CSRF-Token":csrfToken},body:JSON.stringify(payload())});
    let draftCleanupWarning="";
    if(wasEditingDraft){
      try{await api("/api/drafts/"+encodeURIComponent(editingDraftSlug),{method:"DELETE",headers:{"X-CSRF-Token":csrfToken}});}
      catch(cleanupError){draftCleanupWarning=" The article is published, but its saved draft could not be removed. Refresh Drafts and delete the leftover draft manually.";}
    }
    showStatus("Published “"+d.post.title+"” successfully."+draftCleanupWarning,draftCleanupWarning?"error":"success");
    form.reset();editingPostSlug="";editingDraftSlug="";
    if(wasEditingDraft){document.getElementById("draftEditorHost").hidden=true;document.getElementById("newArticleEditorHost").appendChild(form);form.hidden=false;showAdminView("drafts");}
    await loadManagement();
  }catch(x){showStatus(x.message,"error");}
  finally{b.disabled=false;b.textContent="Publish article";}
});
document.getElementById("cancelEditButton").addEventListener("click",()=>{
  if(editingDraftSlug){
    if(!confirm("Discard unsaved changes to this draft? The saved draft will remain unchanged."))return;
    form.reset();editingDraftSlug="";
    document.getElementById("draftEditorHost").hidden=true;
    document.getElementById("newArticleEditorHost").appendChild(form);
    form.hidden=false;showAdminView("drafts");
  }else{
    form.reset();editingPostSlug="";
    document.getElementById("publishButton").textContent="Publish article";
    document.getElementById("saveDraftButton").textContent="Save as draft";
    showStatus("New article editor cleared.");
  }
});


/* Word-style rich text editor with image formats saved as durable HTML attributes. */
if(window.Quill){
  const BaseImage=Quill.import("formats/image");
  class StyledImage extends BaseImage{
    static formats(node){
      const formats=super.formats(node)||{};
      const width=node.getAttribute("data-image-width")||node.style.width;
      const align=node.getAttribute("data-image-align");
      const imageId=node.getAttribute("data-image-id");
      if(width)formats.imageWidth=width;
      if(align)formats.imageAlign=align;
      if(imageId)formats.imageId=imageId;
      return formats;
    }
    format(name,value){
      if(name==="imageWidth"){
        if(value){this.domNode.setAttribute("data-image-width",value);this.domNode.style.width=value;}
        else{this.domNode.removeAttribute("data-image-width");this.domNode.style.removeProperty("width");}
      }else if(name==="imageAlign"){
        if(value){this.domNode.setAttribute("data-image-align",value);this.domNode.style.float=value==="center"?"none":value;}
        else{this.domNode.removeAttribute("data-image-align");this.domNode.style.removeProperty("float");}
      }else if(name==="imageId"){
        if(value)this.domNode.setAttribute("data-image-id",value);
        else this.domNode.removeAttribute("data-image-id");
      }else{super.format(name,value);}
    }
  }
  Quill.register(StyledImage,true);
  const Block=Quill.import("blots/block");
  class FigureCaptionBlot extends Block{
    static blotName="figureCaption";
    static tagName="p";
    static className="ql-figure-caption";
    static create(value){const node=super.create();if(value)node.setAttribute("data-for-image",value);return node;}
    static formats(node){return node.getAttribute("data-for-image")||true;}
    format(name,value){if(name==="figureCaption"){if(value)this.domNode.setAttribute("data-for-image",value);else this.domNode.removeAttribute("data-for-image");}else super.format(name,value);}
  }
  Quill.register(FigureCaptionBlot,true);
  const BlockEmbed=Quill.import("blots/block/embed");
  class PageBreakBlot extends BlockEmbed{
    static blotName="pagebreak";
    static tagName="div";
    static className="ql-page-break";
    static create(){const node=super.create();node.setAttribute("contenteditable","false");node.innerHTML="<span>Page break · next A4 sheet</span>";return node;}
  }
  Quill.register(PageBreakBlot,true);
  window.blogQuill=new Quill("#richEditor",{theme:"snow",modules:{toolbar:"#richToolbar"},placeholder:"Start writing your article here…"});
  const quill=window.blogQuill;
  let selectedImage=null;
  const widthControl=document.getElementById("imageWidth");
  const imageControls=document.getElementById("imageControls");
  function syncFigureCaption(image){
    if(!image)return;
    const src=image.getAttribute("src");
    const imageId=image.getAttribute("data-image-id");
    const caption=Array.from(quill.root.querySelectorAll("p.ql-figure-caption")).find(p=>(imageId&&(p.getAttribute("data-for-image")===imageId||p.getAttribute("data-image-id")===imageId))||p.getAttribute("data-for-image")===src);
    if(!caption)return;
    const align=image.getAttribute("data-image-align")||"center";
    const width=image.getAttribute("data-image-width")||"100%";
    caption.setAttribute("data-image-align",align);
    caption.setAttribute("data-image-width",width);
    caption.style.width=width;
    caption.style.float=align==="left"?"left":align==="right"?"right":"none";
    caption.style.clear=align==="left"?"left":align==="right"?"right":"both";
    caption.style.display=align==="center"?"block":"block";
    caption.style.textAlign="center";
  }
  function updateImageControls(){
    if(!selectedImage){imageControls?.classList.remove("is-visible");return;}
    imageControls?.classList.add("is-visible");
    const blot=Quill.find(selectedImage);
    if(!blot)return;
    const index=quill.getIndex(blot);
    const width=selectedImage.getAttribute("data-image-width")||"100%";
    widthControl.value=["25%","40%","60%","80%","100%"].includes(width)?width:"100%";
    quill.setSelection(index,0,"silent");
  }
  quill.root.addEventListener("click",event=>{
    const image=event.target.closest("img");
    quill.root.querySelectorAll("img.is-selected-image").forEach(item=>item.classList.remove("is-selected-image"));
    selectedImage=image||null;
    if(selectedImage){selectedImage.classList.add("is-selected-image");updateImageControls();}
    else{imageControls?.classList.remove("is-visible");}
  });
  widthControl.addEventListener("change",()=>{
    if(!selectedImage)return;
    const blot=Quill.find(selectedImage);if(!blot)return;
    quill.formatText(quill.getIndex(blot),1,"imageWidth",widthControl.value,"user");
    syncFigureCaption(selectedImage);
  });
  document.querySelectorAll("[data-image-align]").forEach(button=>button.addEventListener("click",()=>{
    if(!selectedImage)return;
    const blot=Quill.find(selectedImage);if(!blot)return;
    quill.formatText(quill.getIndex(blot),1,"imageAlign",button.dataset.imageAlign,"user");
    syncFigureCaption(selectedImage);
  }));
  quill.on("text-change",()=>{document.getElementById("postMarkdown").value=quill.root.innerHTML;});
  form.addEventListener("reset",()=>{quill.setText("");selectedImage=null;imageControls?.classList.remove("is-visible");});

  // Image controls: drag existing images to a new insertion point, or drop image files into the page.
  function editorIndexAtPoint(x,y){
    const range=document.caretRangeFromPoint?document.caretRangeFromPoint(x,y):(document.caretPositionFromPoint?(()=>{const p=document.caretPositionFromPoint(x,y);if(!p)return null;const r=document.createRange();r.setStart(p.offsetNode,p.offset);r.collapse(true);return r;})():null);
    if(!range||!quill.root.contains(range.startContainer))return Math.max(0,quill.getLength()-1);
    const blot=Quill.find(range.startContainer);
    if(!blot)return Math.max(0,quill.getLength()-1);
    return Math.max(0,Math.min(quill.getLength()-1,quill.getIndex(blot)+(range.startContainer.nodeType===Node.TEXT_NODE?range.startOffset:0)));
  }
  quill.root.addEventListener("dragstart",event=>{
    const image=event.target.closest&&event.target.closest("img");
    if(!image)return;
    const blot=Quill.find(image);if(!blot)return;
    const sourceIndex=quill.getIndex(blot);
    event.dataTransfer.setData("text/plain","blog-image:"+sourceIndex);
    event.dataTransfer.effectAllowed="move";
    image.classList.add("is-dragging-image");
  });
  quill.root.addEventListener("dragend",event=>{const image=event.target.closest&&event.target.closest("img");if(image)image.classList.remove("is-dragging-image");});
  quill.root.addEventListener("dragover",event=>{if(Array.from(event.dataTransfer?.types||[]).includes("Files")||Array.from(event.dataTransfer?.types||[]).includes("text/plain"))event.preventDefault();});
  quill.root.addEventListener("drop",async event=>{
    const files=Array.from(event.dataTransfer?.files||[]).filter(file=>file.type.startsWith("image/"));
    const marker=event.dataTransfer?.getData("text/plain")||"";
    if(files.length){
      event.preventDefault();
      const title=document.getElementById("postTitle").value.trim();
      let target=editorIndexAtPoint(event.clientX,event.clientY),added=0;
      for(const file of files){
        if(!["image/jpeg","image/png","image/webp","image/gif"].includes(file.type)||file.size>2*1024*1024){showStatus(file.name+" skipped: use JPG, PNG, WEBP or GIF up to 2 MB.","error");continue;}
        try{const result=await uploadBlogAsset(file,title);const imageUrl=blogAssetUrl(result.path);quill.insertEmbed(target,"image",imageUrl,"user");const image=Array.from(quill.root.querySelectorAll("img")).find(item=>item.getAttribute("src")===imageUrl);if(image)image.alt=file.name.replace(/\\.[^.]+$/,"");target+=2;added++;}
        catch(error){showStatus(error.message,"error");}
      }
      if(added)showStatus(added+" image"+(added===1?"":"s")+" added by drag and drop.","success");
      return;
    }
    if(marker.startsWith("blog-image:")){
      event.preventDefault();
      const from=Number(marker.slice("blog-image:".length));
      if(!Number.isFinite(from))return;
      const sourceBlot=Quill.find(quill.root.querySelectorAll("img")[0]);
      const sourceImage=Array.from(quill.root.querySelectorAll("img")).find(img=>Quill.find(img)&&quill.getIndex(Quill.find(img))===from);
      if(!sourceImage)return;
      const blot=Quill.find(sourceImage),formats=blot.formats?blot.formats():{};
      const src=sourceImage.getAttribute("src"),alt=sourceImage.getAttribute("alt")||"";
      let to=editorIndexAtPoint(event.clientX,event.clientY);
      const imageId=sourceImage.getAttribute("data-image-id");
      const captionNode=Array.from(quill.root.querySelectorAll("p.ql-figure-caption")).find(p=>(imageId&&(p.getAttribute("data-for-image")===imageId||p.getAttribute("data-image-id")===imageId))||p.getAttribute("data-for-image")===src);
      let captionText="";
      if(captionNode){
        const captionBlot=Quill.find(captionNode),captionIndex=quill.getIndex(captionBlot);
        captionText=captionNode.textContent||"";
        const captionLength=captionText.length+1;
        if(captionIndex<to)to-=captionLength;
        quill.deleteText(captionIndex,captionLength,"user");
      }
      quill.deleteText(from,1,"user");if(to>from)to--;
      quill.insertEmbed(to,"image",src,"user");
      if(captionNode&&captionText){
        quill.insertText(to+1,"\\n"+captionText+"\n","user");
        quill.formatLine(to+2,captionText.length+1,"figureCaption",imageId||src,"user");
      }
      const moved=Array.from(quill.root.querySelectorAll("img")).find(img=>Quill.find(img)&&quill.getIndex(Quill.find(img))===to);
      if(moved){
        moved.alt=alt;
        if(formats.imageWidth)quill.formatText(to,1,"imageWidth",formats.imageWidth,"user");
        if(formats.imageAlign)quill.formatText(to,1,"imageAlign",formats.imageAlign,"user");
        if(formats.imageId)quill.formatText(to,1,"imageId",formats.imageId,"user");
        selectedImage=moved;
        syncFigureCaption(moved);
        updateImageControls();
      }
      showStatus(captionNode?"Image and its caption moved together.":"Image moved to its new position.","success");
    }
  });
  quill.root.querySelectorAll("img").forEach(img=>img.draggable=true);
  quill.on("editor-change",()=>quill.root.querySelectorAll("img").forEach(img=>{img.draggable=true;}));
  document.getElementById("undoEditorButton").addEventListener("click",()=>quill.history.undo());
  document.getElementById("redoEditorButton").addEventListener("click",()=>quill.history.redo());
  document.getElementById("insertPageBreakButton").addEventListener("click",()=>{
    const range=quill.getSelection(true),index=range?range.index:quill.getLength()-1;
    quill.insertEmbed(index,"pagebreak",true,"user");quill.setSelection(index+1,0,"silent");
  });
  document.getElementById("editorFullscreenButton").addEventListener("click",async()=>{
    const target=document.getElementById("postForm");
    try{if(!document.fullscreenElement)await target.requestFullscreen();else await document.exitFullscreen();}
    catch(error){document.body.classList.toggle("editor-focus-mode");}
  });
  document.getElementById("addFigureCaptionButton").addEventListener("click",()=>{
    if(!selectedImage){showStatus("Select an image first, then add its figure caption.","error");return;}
    const images=Array.from(quill.root.querySelectorAll("img"));
    const number=images.indexOf(selectedImage)+1;
    const blot=Quill.find(selectedImage);if(!blot)return;
    const index=quill.getIndex(blot),src=selectedImage.getAttribute("src");
    let imageId=selectedImage.getAttribute("data-image-id");
    if(!imageId){imageId=(crypto.randomUUID?crypto.randomUUID():"fig-"+Date.now()+"-"+Math.random().toString(36).slice(2));quill.formatText(index,1,"imageId",imageId,"user");}
    const existing=Array.from(quill.root.querySelectorAll("p.ql-figure-caption")).find(p=>p.getAttribute("data-for-image")===imageId||p.getAttribute("data-image-id")===imageId||p.getAttribute("data-for-image")===src);
    const caption=prompt("Enter the figure caption:",existing?.textContent.replace(/^Figure \\d+\\.\\s*/, "")||"");
    if(!caption||!caption.trim())return;
    const text="Figure "+number+". "+caption.trim();
    if(existing){const captionBlot=Quill.find(existing),captionIndex=quill.getIndex(captionBlot);quill.deleteText(captionIndex,existing.textContent.length+1,"user");quill.insertText(index+1,"\n"+text+"\n","user");quill.formatLine(index+2,text.length+1,"figureCaption",imageId,"user");}
    else{quill.insertText(index+1,"\n"+text+"\n","user");quill.formatLine(index+2,text.length+1,"figureCaption",imageId,"user");}
    const captionNode=Array.from(quill.root.querySelectorAll("p.ql-figure-caption")).find(p=>p.getAttribute("data-for-image")===imageId||p.getAttribute("data-for-image")===src);
    if(captionNode){
      captionNode.setAttribute("data-image-id",imageId);
      captionNode.setAttribute("data-for-image",imageId);
      captionNode.setAttribute("data-image-align",selectedImage.getAttribute("data-image-align")||"center");
      captionNode.setAttribute("data-image-width",selectedImage.getAttribute("data-image-width")||"100%");
    }
    selectedImage.title=text;
    syncFigureCaption(selectedImage);
    showStatus("Figure "+number+" caption saved beneath its image and aligned with it.","success");
  });
  quill.root.addEventListener("click",event=>{const image=event.target.closest&&event.target.closest("img");if(image)image.draggable=true;});

}
 // After a deliberate logout, show the sign-in screen without restoring any session.
 // The user must explicitly press Continue with GitHub again.
 const justLoggedOut = new URLSearchParams(window.location.search).get("reset") === "1";
 if (justLoggedOut) {
   document.body.classList.remove("is-auth-loading");
   csrfToken = "";
   document.body.classList.add("is-auth-screen");
   loginPanel.hidden = false;
   dashboard.hidden = true;
   history.replaceState(null, "", window.location.pathname);
 } else {
   loadSession();
 }
const messagesList=document.getElementById("contactMessagesList");
if(messagesList){
  messagesList.addEventListener("click",async event=>{
    const read=event.target.closest("[data-message-read]"),del=event.target.closest("[data-message-delete]");
    if(read){try{await api("/api/contact-messages/"+encodeURIComponent(read.dataset.messageRead)+"/read",{method:"POST",headers:{"X-CSRF-Token":csrfToken},body:"{}"});await loadContactMessages();}catch(e){showStatus(e.message,"error");}}
    if(del){if(!confirm("Delete this contact message?"))return;try{await api("/api/contact-messages/"+encodeURIComponent(del.dataset.messageDelete),{method:"DELETE",headers:{"X-CSRF-Token":csrfToken}});await loadContactMessages();showStatus("Contact message deleted.","success");}catch(e){showStatus(e.message,"error");}}
  });
}
document.getElementById("refreshMessagesButton")?.addEventListener("click",loadContactMessages);

/* Article editor controls */
const articleEditor=document.getElementById("postMarkdown");
const articlePreview=document.getElementById("markdownPreview");
function updateArticlePreview(){if(!articleEditor||!articlePreview)return;const source=articleEditor.value.trim();if(!source){articlePreview.innerHTML='<p class="preview-empty">Your article preview will appear here as you write.</p>';return;}if(window.marked){marked.setOptions({gfm:true,breaks:false});const rendered=marked.parse(source);articlePreview.innerHTML=window.DOMPurify?DOMPurify.sanitize(rendered):esc(rendered);}else{articlePreview.textContent=source;}}
document.querySelectorAll("[data-format]").forEach(button=>button.addEventListener("click",()=>{if(!articleEditor)return;const start=articleEditor.selectionStart,end=articleEditor.selectionEnd,selected=articleEditor.value.slice(start,end);const wrappers={h2:["## ",""],bold:["**","**"],italic:["_","_"],link:["[","](https://example.com)"],ul:["- ",""],ol:["1. ",""],quote:["> ",""],code:["`","`"]};const pair=wrappers[button.dataset.format];if(!pair)return;articleEditor.setRangeText(pair[0]+(selected||"text")+pair[1],start,end,"select");articleEditor.focus();updateArticlePreview();}));
articleEditor?.addEventListener("input",updateArticlePreview);
document.querySelectorAll("[data-view]").forEach(button=>button.addEventListener("click",()=>{const preview=button.dataset.view==="preview";articleEditor.hidden=preview;articlePreview.hidden=!preview;document.querySelectorAll("[data-view]").forEach(item=>item.classList.toggle("active",item===button));if(preview)updateArticlePreview();}));
document.querySelectorAll(".admin-nav a").forEach(link=>link.addEventListener("click",()=>{document.querySelectorAll(".admin-nav a").forEach(item=>item.classList.toggle("active",item===link));}));

/* Sidebar navigation: show one workspace page at a time */
function showAdminView(name){
  document.querySelectorAll(".admin-view").forEach(view=>view.classList.toggle("is-active",view.dataset.page===name));
  document.querySelectorAll("[data-nav-view]").forEach(link=>link.classList.toggle("active",link.dataset.navView===name));
  const titles={overview:"Blog dashboard",editor:"Write article",published:"Published posts",drafts:"Saved drafts",messages:"Contact inbox"};
  const heading=document.querySelector(".admin-topbar h1");if(heading)heading.textContent=titles[name]||"Blog dashboard";
  history.replaceState(null,"","#"+name);
  window.scrollTo({top:0,behavior:"smooth"});
  if(name==="messages")loadContactMessages();
}
function editorHasContent(){
  const richText=window.blogQuill?window.blogQuill.getText().trim():"";
  return !!(document.getElementById("postTitle").value.trim()||
    document.getElementById("postSummary").value.trim()||
    document.getElementById("postTags").value.trim()||richText);
}
function openNewArticleWorkspace(){
  if(editorHasContent()&&!confirm("Start a new article? Unsaved editor content will be cleared. Save it as a draft first if you want to keep it."))return;
  form.reset();
  editingDraftSlug="";editingPostSlug="";
  document.getElementById("draftEditorHost").hidden=true;
  document.getElementById("newArticleEditorHost").appendChild(form);
  form.hidden=false;
  document.getElementById("publishButton").textContent="Publish article";
  document.getElementById("saveDraftButton").textContent="Save as draft";
  const editorTitle=document.querySelector("#postForm .editor-heading h2");if(editorTitle)editorTitle.textContent="Write a new article";
  showAdminView("editor");
}
document.querySelectorAll("[data-nav-view]").forEach(link=>link.addEventListener("click",event=>{
  event.preventDefault();
  if(link.dataset.navView==="editor")openNewArticleWorkspace();
  else showAdminView(link.dataset.navView);
}));
document.querySelectorAll("[data-open-view]").forEach(button=>button.addEventListener("click",()=>{
  if(button.dataset.openView==="editor")openNewArticleWorkspace();
  else showAdminView(button.dataset.openView);
}));
const initialView=location.hash.replace("#","");
if(["overview","published","drafts","messages"].includes(initialView))showAdminView(initialView);else if(initialView==="editor")openNewArticleWorkspace();
