# Your Name — Portfolio

A single-page portfolio built with plain HTML, CSS, and JS. No build step,
no framework — open `index.html` and it works.

## Structure

```
portfolio/
├── index.html          # all page content lives here
├── css/
│   └── style.css        # all styling (colors, type, layout)
├── js/
│   └── script.js         # terminal typing effect, mobile nav, scroll reveal
├── assets/
│   └── resume.pdf         # ← add your résumé here (referenced by the nav button)
└── README.md
```

## Before you publish — edit these in `index.html`

- Replace `Your Name` in the `<title>`, hero, and footer.
- Swap the hero copy, the `about` section text, and the stats.
- Update the skills table (`#skills`) with your real strengths.
- Replace the three project cards with your actual projects, and fix the
  `href="#"` links to point at GitHub repos / write-ups.
- Update certifications in `#certs`.
- Update the email, LinkedIn, and GitHub links (they appear twice — in the
  hero and in `#contact`).
- Drop your résumé PDF at `assets/resume.pdf`.

Everything editable is plain text in `index.html` — no need to touch the CSS
or JS unless you want to change the look.

## Preview locally

Just open `index.html` in a browser. Or, for a local server:

```bash
cd portfolio
python3 -m http.server 8000
# visit http://localhost:8000
```

## Hosting (free options)

**GitHub Pages**
1. Create a new GitHub repo and push this folder to it.
2. Repo → Settings → Pages → Deploy from branch → `main` / root.
3. Your site is live at `https://yourusername.github.io/reponame`.

**Netlify**
1. Go to netlify.com → "Add new site" → "Deploy manually".
2. Drag the `portfolio` folder into the browser window.
3. Done — you get a live URL instantly, and can add a custom domain free.

**Vercel**
1. `npm i -g vercel` (or use the web UI).
2. From inside the `portfolio` folder, run `vercel`.
3. Follow the prompts — it deploys as a static site automatically.

Any of the three works well for a static site like this; GitHub Pages is the
simplest if your code is already on GitHub.
