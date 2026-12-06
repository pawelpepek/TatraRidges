# Graniówki — front

React 19 + Vite. Dane w `src/data/` (w git). Edycja tylko w wersji deweloperskiej: panel administratora zapisuje pliki przez serwer Vite (`data-files.ts`).

```bash
npm start        # serwer deweloperski na http://localhost:3000, z panelem administratora
npm test         # testy Vitest w trybie watch
npm run build    # sprawdzenie typów i build do build/
npm run preview  # podgląd buildu
firebase deploy --only hosting
```
