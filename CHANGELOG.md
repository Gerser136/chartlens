# ChartLens changelog

## v2.0 - Phase 2: prices through the proxy (Tiingo)
- Changed: data provider is Tiingo (free plan, IEX feed) because Alpaca does not accept Canadian residents. The Worker is `tiingo-proxy-worker.js` (routes /health, /snapshots, /bars, /asset; Alpaca-style answers so later phases need no page change).
- Added: columns Price, Chg% (latest trade vs previous close), ADV$ and ADR% (20 daily bars). Refresh every 10 min during the NY session, every 30 min otherwise, and when the app returns to the foreground (only if data is older than 2 min). Manual refresh button (15 s guard). Settings: Test connection. Friendly errors; last values stay on screen.
- Deploy: (1) Cloudflare: create a Worker, paste `tiingo-proxy-worker.js`, add the Secret `TIINGO_TOKEN`, deploy. (2) Upload `index.html` and `CHANGELOG.md` to GitHub. (3) Paste the Worker URL in Settings > Data Source.
- Check: Test connection says Connected; AAPL shows a price that matches your broker (IEX last trade, may differ by a few cents); ADV$ and ADR% fill in.
- Note: free-plan volumes are IEX only (a few percent of the market), so today's volume is partial. ADV$ uses end-of-day volumes. Holidays and early closes are not handled until Phase 7.
## v1.0 - Phase 1: skeleton and local watchlist
- Changed: first version. Header, Settings panel (version tag, Worker URL box, TradingView credit), Current Watchlist with add/remove, saved in localStorage (`wm-watchlist`). Prices show "-" (no data connection yet).
- Deploy: upload `index.html` and `CHANGELOG.md`.
- Check: add 5 tickers, reload the page, they are still there. Try it on the iPhone in portrait, landscape and from the Home Screen.

## Library: Lightweight Charts 5.3.0 (Step 2)
- Added: `lightweight-charts.standalone.production.js`, version 5.3.0 (Apache-2.0), 198,600 bytes, from the npm package `lightweight-charts@5.3.0` (`dist` folder). Header mentions "TradingView".
- SHA-256: 338a625ece52c5b85fb026e222dad5d0f365f745060afbfae96bda91636142e9
- Deploy: put the file next to `index.html`. It is not loaded yet; Phase 3 adds the script tag.
- To update later: `npm pack lightweight-charts@NEW`, test on a copy, then replace.
