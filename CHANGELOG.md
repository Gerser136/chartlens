# ChartLens changelog

## v1.0 - Phase 1: skeleton and local watchlist
- Changed: first version. Header, Settings panel (version tag, Worker URL box, TradingView credit), Current Watchlist with add/remove, saved in localStorage (`wm-watchlist`). Prices show "-" (no data connection yet).
- Deploy: upload `index.html` and `CHANGELOG.md`.
- Check: add 5 tickers, reload the page, they are still there. Try it on the iPhone in portrait, landscape and from the Home Screen.

## Library: Lightweight Charts 5.3.0 (Step 2)
- Added: `lightweight-charts.standalone.production.js`, version 5.3.0 (Apache-2.0), 198,600 bytes, from the npm package `lightweight-charts@5.3.0` (`dist` folder). Header mentions "TradingView".
- SHA-256: 338a625ece52c5b85fb026e222dad5d0f365f745060afbfae96bda91636142e9
- Deploy: put the file next to `index.html`. It is not loaded yet; Phase 3 adds the script tag.
- To update later: `npm pack lightweight-charts@NEW`, test on a copy, then replace.
