# 美教 Meijiao

Ad-free, mobile-first photo editor PWA. Vite + React + WebGL, MediaPipe face landmarks (on-device), Supabase for optional sign-in and sync.

- Live: https://brianjohnnychen.github.io/meijiao/
- Works fully as a guest (projects saved in the browser). Sign in to sync across devices.
- zh-TW / EN.

## Develop
```
npm i
cp .env.example .env   # fill in Supabase URL + anon key (optional)
npm run dev
```
Deploys to GitHub Pages on every push to `main` (see `.github/workflows/deploy.yml`). Supabase keys come from repo secrets `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

## Supabase
Run `supabase/schema.sql` once in the SQL editor. Add `https://brianjohnnychen.github.io/meijiao/` to Auth → URL Configuration → Redirect URLs.

## Layout
- `src/engine/` — rendering engine: `gl.ts` (WebGL passes), `facegeom.ts` (masks + liquify ops from landmarks), `filters.ts`, `overlay.ts`, `useEditor.ts`
- `src/pages/` — Home, Editor, Collage, Camera, Account
- `src/lib/` — i18n, storage (IndexedDB / Supabase), image helpers
