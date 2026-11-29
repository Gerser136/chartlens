# ChartLens changelog

## v4.0 - Phase 4: saved lists and GitHub sync
- Added: Settings > GitHub (owner/repo, branch, fine-grained token, Test GitHub) and Settings > Start page (Main page / a chosen list / Last page I was on). A "Lists" button on the watchlist opens the saved lists: Save as new, Update, Load, Delete (always asks first). Lists live in `watchlists.json` in your repository (tickers only, never prices or other derived numbers). The title shows the loaded list and "(modified)" after an edit.
- Sync: reads use `cache:'no-store'` and a timestamp query; writes send the file's sha; on a 409 conflict the page reads again, applies the same change to the newest file and retries once. The token stays in this browser only and travels only in the Authorization header.
- Deploy: upload `index.html` and `CHANGELOG.md`. Then create a fine-grained token (this repository only, Contents: Read and write) and paste owner/repo, branch and token in Settings on each device.
- Check: save a list on the computer, open the page on the phone, Settings > GitHub, then Lists > Load.
- Notes: the repository is public, so anyone can read `watchlists.json`. `industry-lookup.json` is not created yet; it arrives with the industry features. Chart style and the worker URL are not synced (they stay per device).

## v3.1 - 1H and 4H replace 5M
- Changed: the chart toolbar is now 1D, 1H, 4H (the 5M button is gone). 1H and 4H bars are built from the 5-minute data, regular session only, aligned on the 9:30 ET open: 1H bars start at 9:30, 10:30 ... 15:30 (the last one lasts 30 minutes); 4H bars are 9:30-13:30 and 13:30-16:00. Volume is the sum of the 5-minute volumes (IEX only, so partial, on the free Tiingo plan).
- Data: one request for about 75 days of 5-minute bars feeds both 1H and 4H (cached 9 minutes in the page). Switching between 1H and 4H costs no extra request. The Worker does not change.
- Zoom: 1H and 4H open on about 40 bars plus 7 empty bar-spaces; the zoom is remembered per timeframe while the chart stays open.
- Deploy: upload `index.html` and `CHANGELOG.md`.
- Check: open a chart, tap 1H then 4H; 1H shows 7 bars per day, 4H shows 2.
- Note: the 5-minute code (extended-hours tint and dashed open/close lines) is still in the file but has no button; it can come back with one line.

## v3.0 - Phase 3: charts
- Added: tap a watchlist row to open a full-screen chart (Lightweight Charts 5.3.0, self-hosted, `attributionLogo:false`). 1D and 5M buttons; OHLC bars in one green by default, candlesticks option in Settings > Chart (saved as `wm-chart-style`). Volume pane (green when close >= open, red otherwise) with a light grey `avg50` line. Editable moving averages in the Ind menu (EMA or SMA, any period 1-400, up to 8; defaults EMA 4/8/21 + SMA 50; global, saved as `wm-chart-mas`).
- Zoom: daily opens on about 40 bars plus 7 empty bar-spaces; zooming out or scrolling stops 10 bar-spaces beyond the first or last bar. 5M opens on a rolling one-day window. A round arrow appears after scrolling back and returns to the latest bar without changing the zoom. The zoom width carries over when you use Prev/Next. Rotating the phone rebuilds the chart from cached bars with the default zoom.
- 5M: pre-market and after-hours bars are dimmed with a faint tint, with dashed lines at the open (9:30) and the close (16:00), times shown in New York.
- Phantom candle fix: a live price may only update today's bar, using the New York date; ticks on weekends, before 9:30 ET and after 16:00 ET are ignored.
- Deploy: upload `index.html` and `CHANGELOG.md` to GitHub (the library file is already there). The Worker does not change.
- Check: tap AAPL on your phone; try 1D/5M, Ind (add an EMA 13), scroll back and tap the arrow, rotate the phone, Prev/Next.
- Notes: with the free Tiingo plan, 5M volume is IEX only (partial); today's daily volume bar stays empty until the end-of-day data arrives. Each chart opened costs 1 Tiingo request (cached 6 h for daily, 2 min for 5M); the free plan allows 50 per hour.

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
