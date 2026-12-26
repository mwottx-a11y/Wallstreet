# Covenant Lite

A hostile-takeover and capital-structure simulator, in the spirit of the 1990s Wall Street strategy games. Buy the stock. Buy the debt. Read the document.

- **A living market**: 272 fictional companies in 32 industries, Treasuries, loans and bonds, 14 commodities, options, futures and swaps, all driven by one linked economy.
- **Raiding**: tender offers, mergers, LBOs, proxy fights, greenmail, poison pills, antitrust, ten rivals with grudges.
- **Liability management**: uptiers, drop-downs, double-dips, pari-plus, exchanges and co-op agreements, decided by the documents and the votes.
- **Chapter 11 from every chair**: owner, creditor, DIP lender, committee member, bidder.
- **Municipal bonds**: forty-four real states, cities and authorities with invented finances. Exempt interest, exchange offers, chapter 9 and PROMESA, and a bondholder with a third of a class.
- **Private companies**: sixty more that are not listed, bought whole from families, funds and founders, or picked up as they fail.
- **Projections and reports**: Monte Carlo fans, scenarios, DCF, LBO, break-up, risk and a library of research reports.

Built for a phone first; works on a desktop too.

## Play
- One file: open `dist/covenant-lite.html` in a browser.
- From source: `npm start`, then http://localhost:8080. No build step is needed.
- Hosted over https, it installs to a phone's home screen and plays offline after one visit.
- Careers are kept in the browser. Use Save to a file (More, then Save, load, sound) to keep one elsewhere or move it to another machine; Saved games on the front page loads it.

## Develop
- `npm test` runs the engine, analytics and shell tests; `npm run sim -- 6 bust` runs a headless economy check; `npm run build` rebuilds the single file.
- Design and contracts: `docs/ARCHITECTURE.md`, `docs/UI.md`, `docs/LMT_MODEL.md`, `docs/CH11_MODEL.md`. Module notes: `docs/api/`.

Companies, people and funds in the game are invented. The States, cities and authorities whose bonds it trades are real places; their finances, ratings and cases here are not. The Codex is general information for a game, not legal or investment advice.
