# Shoaib Ahmed - 3D Portfolio Website

[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://reactjs.org/)
[![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=three.js&logoColor=white)](https://threejs.org/)
[![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![GSAP](https://img.shields.io/badge/GSAP-88CE02?style=for-the-badge&logo=greensock&logoColor=white)](https://gsap.com/)

🔗 **Repository:** [github.com/ShoaibAhmedSoomro/Shoaib-Ahmed-3D-Portfolio](https://github.com/ShoaibAhmedSoomro/Shoaib-Ahmed-3D-Portfolio)

A portfolio that plays as one night shift. Scrolling moves a camera from my desk at 21:40, into the code on my monitor, through a server room, over Dubai, where my career runs as a git history, and back to the desk at sunrise.

![Portfolio preview](public/og-image.png)

---

## How it works

| File | Purpose |
|------|---------|
| `src/world/shots.ts` | The film: camera positions, clock times and cuts, all keyed to one number `t` (section 4 on screen means `t = 4`) |
| `src/world/World.tsx` | Reads the scroll position, works out `t` and draws one frame |
| `src/world/{room,editor,hall,city,sky}` | The sets; `draw.tsx` paints their screens and logo tiles |
| `src/components/Page.tsx` | All the text, as normal HTML. Each `<Shot>` is one section, in the same order as `shots.ts` |
| `src/components/Character/utils/` | Loads, dresses and animates the 3D character |
| `src/styles/index.css` | All CSS |

- **No loader:** text shows at once and the desk lights come on when the character is ready.
- **Reduced motion:** the picture changes in cuts and nothing drifts.
- **No WebGL:** the page shows a painted sky with the project pictures inline.
- `DESIGN.md` has the concept, palette and type rules.

---

## 🚀 Getting Started

### Prerequisites

- Node.js 18+ 
- npm or yarn

### Installation

```bash
# Clone the repository
git clone https://github.com/ShoaibAhmedSoomro/Shoaib-Ahmed-3D-Portfolio.git

# Navigate to project directory
cd Shoaib-Ahmed-3D-Portfolio

# Install dependencies
npm install

# Start development server
npm run dev
```

### Available Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start development server with hot reload |
| `npm run build` | TypeScript compile + Vite production build |
| `npm run preview` | Preview production build locally |
| `npm run lint` | Run ESLint for code quality |

---

## 📘 Maintenance Guide

**Update content**
| What | Where |
|------|-------|
| Job titles / timeline / resume bullets | `src/data/career.json`, then run `python scripts/build-resume.py` to rebuild `public/resume/Shoaib_Ahmed.pdf` |
| Projects | `src/data/projects.ts` |
| About and skills text | `src/components/Page.tsx` |
| Education and work steps | `src/data/background.ts` |
| Tools, their logos and brand colours | `src/data/stack.ts` |

Adding or removing a job or project changes the number of sections, so update the constants at the top of `src/world/shots.ts` to match.

**SEO checklist** (domain `https://shoaibahmedsoomro.eu.cc`; `www.` redirects to it via `vercel.json`)
- `index.html`: title, description, canonical, Open Graph/Twitter, JSON-LD (`WebSite` + `Person`)
- `public/robots.txt`, `public/sitemap.xml`, `public/llms.txt`, `public/site.webmanifest`
- When the domain or job title changes, update all of the above plus `public/*.html`.

**Static pages:** `public/privacy.html`, `terms.html`, `disclaimer.html` and `404.html` share `public/legal.css`; Vercel serves them at `/privacy`, `/terms`, `/disclaimer` (`cleanUrls`) and uses `404.html` for unknown URLs. Add new ones to `sitemap.xml`.

**Deploy:** push to `main`; Vercel builds with `npm run build` (output `dist/`).

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## 👤 Author

**Shoaib Ahmed**

- Email: [soomro.shoaibahmed@gmail.com](mailto:soomro.shoaibahmed@gmail.com)
- LinkedIn: [linkedin.com/in/shoaibaofficial](https://linkedin.com/in/shoaibaofficial)
- GitHub: [github.com/ShoaibAhmedSoomro](https://github.com/ShoaibAhmedSoomro)
- Instagram: [instagram.com/Shoaib_AhmedSoomro](https://instagram.com/Shoaib_AhmedSoomro)
- Facebook: [facebook.com/shoaibahmedsoomroofficial](https://facebook.com/shoaibahmedsoomroofficial)

---

## 🙏 Acknowledgments

- Original template inspiration
- The Three.js community
- GSAP for powerful animation capabilities
