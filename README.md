# Andrew Girgis · Portfolio v4

Use a current Node 22 release. Run `npm ci` followed by `npm run dev` to open the Astro site at [localhost:8080](http://localhost:8080/). If sharp tries to compile against a system copy of libvips, use `SHARP_IGNORE_GLOBAL_LIBVIPS=1 npm ci` as CI does. Use `npm run build` to check the Netlify production build. Production uses the existing routes in `netlify.toml`.

## Compare the designs

The arrows at top left cycle through four journal editions. Click the name to choose one directly. The moon and sun switch the paper between light and dark. Choices persist locally. A link such as [Fresco](http://localhost:8080/?edition=fresco) selects an edition on load. Edit `src/data/editions.ts` to change the order and `src/styles/journal.css` to adjust paper, ink and type.

## Try the chat demo

The local dev server simulates Sierra in the browser. Type a question and press Enter or tap the arrow. Each reply contains one to six random sentences of Lorem ipsum. The design picker works mid-conversation. Use **Back to bio** or Escape to leave, then **Resume chat** to return. Reloading clears the conversation. The demo sends no chat requests and respects reduced motion.

Use `PUBLIC_CHAT_DEMO=true npm run build` for a static demo on another device. Ordinary production builds keep the live Sierra integration.

To test live chat, configure the [Sierra Worker](AGENTS.md#environment-variables-and-secrets) and its local database. Run `npm ci` and `npm run dev` in `api/`. In a second terminal, run `PUBLIC_CHAT_DEMO=false npm run dev` at the repo root. Astro proxies `/api/` to `http://localhost:8788`. The Worker uses remote `RAG_DB` and `VECTORIZE` bindings even in development. Keep secrets out of the site.

## Update the site

Use **H** for Home, **S** for Services, **W** for Writing and **P** for Projects. The shortcuts pause while you type or have the edition picker, a figure card or a dialog open.

- Home keeps the bio in `src/pages/index.astro` and the profile links in `src/components/SocialLinks.astro`. In live mode, Home mounts `JournalChat.tsx` directly. Other pages use `PageChat.astro` for inline chat, except the 404 page.
- Services lists website development and drone photography and videography in `src/pages/services.astro`.
- Projects reads `src/data/projects.ts` and uses the categories in `src/data/projectCategories.ts`. Select a title to read the full entry and follow its link where available.
- Writing builds automatically. Create a Markdown file in `src/pages/writing/` and use the following frontmatter. Set `category` to `publication`, `research` or `essay` so the article appears in the index. Quote the ISO date. Code fences can specify a language for syntax highlighting. The graduate earnings note includes an R example.

```yaml
---
layout: ../../layouts/Article.astro
title: "Article title"
description: "A short description for search engines."
date: "2026-12-11"
category: research
figure: odysseus
---
```

Set `PUBLIC_FEATURE_RESOURCES=true` to build the optional resources route.

Netlify redirects `/workspace` and `/workspace/` to Home. Sierra gets Andrew's desk setup from `api/knowledge/sources/workspace/workspace-setup.md`.

## Illustrations

The four editions use four sets of drawings under `public/sketches/`: `ink`, `fineliner`, `atlas` and `stipple`. `stipple` also has its own diagrams, sun and stars, but no Hermes or Ariadne, so Resources and the 404 show the `ink` figure. Check `traitsForFigure()` in `src/data/editions.ts` for the set each page uses. For example, Fresco uses `atlas` on Home and falls back to `ink` on Resources.

See the original [illustrator prompt and export guide](docs/art-agent/README.md) for drawing technique. The margin images are decorative. A separate button opens a mythology card for Icarus, Sisyphus, Odysseus or Prometheus. Edit the card text in `src/data/mythology.ts`. Include an explanation and accessible text for any diagram that conveys information.

## Online profiles

- 🌐 Website: [girg.is](https://girg.is)
- 💼 LinkedIn: [andrewagirgis](https://www.linkedin.com/in/andrewagirgis)
- 🐙 GitHub: [andrew-girgis](https://github.com/andrew-girgis)
- 🐦 X: [@AndrewGirgis](https://x.com/AndrewGirgis)
- 📊 Kaggle: [andrewagirgis](https://www.kaggle.com/andrewagirgis)
- 💻 StrataScratch: [AndrewGirgis](https://platform.stratascratch.com/user/AndrewGirgis)
