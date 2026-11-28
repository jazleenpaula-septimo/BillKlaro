# BillKlaro with Klari

Responsive web app for understanding a residential electricity bill (Iligan City). Built from the *Initial BillKlaro Prototype* in Figma (Resident flow only; the Admin pages are intentionally left out).

```powershell
npm install
npm run dev      # http://localhost:5174
npm run build    # type-check + production build
npm test         # Klari engine tests
```

## Stack
Vite · React 19 · TypeScript · React Router (hash routing, works on any static host) · plain CSS with design tokens. No UI or chart library; charts are SVG/CSS.

## Layouts (chosen from real width thresholds)
| Width | Layout |
|---|---|
| < 700 px | Top bar + bottom tab bar; tables become cards; Klari is the *Ask* tab |
| 700–959 px | Icon rail that expands as an overlay drawer; floating Klari panel |
| ≥ 960 px | Full sidebar (collapsible); floating Klari panel. A half-width desktop window keeps its navigation |

Page layouts react to the width of their own content area (CSS container queries on `.page`), not just the window, so they stay right whether the sidebar is open or collapsed. Content is capped at 1180 px (1320 px from 1500 px, 1480 px from 1800 px). Wide pages gain extras: chart and table side by side on Compare, a contextual help panel beside forms and guides, four-column card grids.

## Klari (the chatbot)
Adapted from the iSY *HUTTIE* engine: a deterministic, offline intent engine (`src/klari/engine.ts`), UI-independent and unit-tested.
- Answers only from the bill being viewed, `src/data/knowledge.ts`, or clearly labelled general explanations (each reply shows its source).
- Never invents data, payments or provider access; says so when a question is out of scope.
- Text only. No voice code from iSY was carried over, and no HUTline knowledge remains.

## Structure
```
src/
  data/        bills.ts (bills, charges, comparison maths) · knowledge.ts (FAQ, vocabulary, sources)
  klari/       engine.ts (+ tests) · useKlari.tsx (history, typing, retry) · Chat.tsx (panel + page)
  components/  Shell (3 layouts) · ui.tsx (buttons, fields, modal, toast…) · Charts.tsx · Icon.tsx · Brand.tsx
  pages/       Auth · Home · Bill · Compare · Learn · Questions · More
  styles/      tokens → base → components → layout → pages → klari → motion
public/        logo.png, logo-mark.png (from the Figma prototype) · klari-logo.svg (Klari mark, also built into components/Brand.tsx)
```

## Notes
- Data is built in. Sign-in/sign-up are local (profile stored in the browser, no password stored); uploading a bill is not supported and the UI says so.
- Respects `prefers-reduced-motion`. Text size can be changed under More.
