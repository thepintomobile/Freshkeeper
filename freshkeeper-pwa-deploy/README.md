
# FreshKeeper PWA

Installable, offline-friendly kitchen inventory with receipt/product scanning.

## Local Dev
```bash
npm install
npm run dev
```

## Deploy to Vercel (fastest)
1. Create a new GitHub repo and push this folder.
2. Go to https://vercel.com/new and import the repo.
3. Framework: **Vite**, Build: `npm run build`, Output: `dist` (auto-detected).
4. Click **Deploy**. Your site will be live on an HTTPS URL.
5. Open it on your phone and choose **Install** / **Add to Home Screen**.

## Deploy to Netlify
- Connect repo at https://app.netlify.com or drag the `dist/` folder after running:
  ```bash
  npm run build
  ```

## Notes
- Camera requires **HTTPS** (Vercel/Netlify provide this).
- The service worker caches core assets for offline use.
- Data is stored locally in IndexedDB.
