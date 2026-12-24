# Covenant Lite

A hostile-takeover and capital-structure simulator, in the spirit of the 1990s Wall Street strategy games. Buy the stock. Buy the debt. Read the document.

- **A living market**: 272 fictional companies in 32 industries, Treasuries, loans and bonds, 14 commodities, options, futures and swaps, all driven by one linked economy.
- **Raiding**: tender offers, mergers, LBOs, proxy fights, greenmail, poison pills, antitrust, ten rivals with grudges.
- **Liability management**: uptiers, drop-downs, double-dips, pari-plus, exchanges and co-op agreements, decided by the documents and the votes.
- **Chapter 11 from every chair**: owner, creditor, DIP lender, committee member, bidder.
- **Projections and reports**: Monte Carlo fans, scenarios, DCF, LBO, break-up, risk and a library of research reports.

Built for a phone first; works on a desktop too.

## Play
- One file: open `dist/covenant-lite.html` in a browser.
- From source: `npm start`, then http://localhost:8080. No build step is needed.

## Develop
- `npm test` runs the engine and analytics tests; `npm run sim -- 6 bust` runs a headless economy check; `npm run build` rebuilds the single file.
- Design and contracts: `docs/ARCHITECTURE.md`, `docs/UI.md`, `docs/LMT_MODEL.md`, `docs/CH11_MODEL.md`. Module notes: `docs/api/`.

Everything in the game is invented. The Codex is general information for a game, not legal or investment advice.
