# Andrew Girgis · Portfolio v4

Run `npm ci` followed by `npm run dev` to open the Astro site at [localhost:8080](http://localhost:8080/). Use `npm run build` to check the Netlify production build. Production uses the existing routes in `netlify.toml`.

## Compare the designs

The arrows at top left cycle through nine designs. Click the name to choose one directly. The moon and sun switch the paper between light and dark. Choices persist locally. A link such as [Star atlas](http://localhost:8080/?edition=atlas) selects a design on load. Edit `src/data/editions.ts` to change the order and `src/styles/journal.css` to adjust paper, ink and type.

## Update the site

- Home uses the inline Sierra interface in `src/components/JournalChat.tsx`. Press Enter to start a conversation. The local dev proxy expects the configured Sierra Worker at localhost on port 8788. Start it from `api/` with `npm run dev` after configuring development bindings, secrets and the local database. Keep secrets out of the site. The design preview can run independently.
- Projects reads `src/data/projects.ts` and uses the categories in `src/data/projectCategories.ts`. Select a title to read the full entry and follow its link where available.
- Connect uses the profile list in `src/pages/connect.astro`.
- Writing builds automatically. Create a Markdown file in `src/pages/writing/` and use the following frontmatter. Quote the ISO date. Code fences can specify a language for syntax highlighting. The graduate earnings note includes an R example.

```yaml
---
layout: ../../layouts/Article.astro
title: "Article title"
description: "A short description for search engines."
date: "2026-12-11"
figure: calliope
---
```

The workspace remains at `/workspace/`. Set `PUBLIC_FEATURE_RESOURCES=true` to build the optional resources route.

## Illustrations

See the [illustrator system prompt and export guide](docs/art-agent/README.md). The main routes each have nine drawings. [Fineliner](http://localhost:8080/?edition=fineliner) and [Marker](http://localhost:8080/?edition=marker) have their own drawings on every page. The first seven designs share ink drawings on secondary pages. The margin images are decorative. Include an explanation and accessible text for any diagram that conveys information.

## Online profiles

- 🌐 Website: [girg.is](https://girg.is)
- 💼 LinkedIn: [andrewagirgis](https://www.linkedin.com/in/andrewagirgis)
- 🐙 GitHub: [andrew-girgis](https://github.com/andrew-girgis)
- 🐦 X: [@AndrewGirgis](https://x.com/AndrewGirgis)
- 📊 Kaggle: [andrewagirgis](https://www.kaggle.com/andrewagirgis)
- 💻 StrataScratch: [AndrewGirgis](https://platform.stratascratch.com/user/AndrewGirgis)
