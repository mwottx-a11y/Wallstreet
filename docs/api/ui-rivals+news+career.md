All five screens are finished in the working tree and uncommitted: `js/ui/screens/{rivals,news,career,over,inbox}.js`.

## Since the review round
- **Letters.** Every reply the engine can attach was sent by touch from harvested games (54 variants), and what the sheet said was compared with what happened. New or changed in `LOOK`: `rival.demand` names the concession
  (read from the rival's `ai.tgt`), `deal.cure` uses the price a sale of that size would fetch, `lmt.coop` says whether the pact would be big enough to stop a deal, `ch.dip` caps the roll-up at the judge's limit, `ch.file` states an
  owner's new-value terms. Titles the engine cuts at sixty letters are shown whole.
- A letter takes one answer. If it carried ballots for several classes, or a rights election, answering it opens the case's page, where the rest are.
- **Career** gives no yearly rate before half a year.

## Read first
- **I replaced files someone else committed.** At 04:35 short versions of `news.js`, `career.js` and `over.js` were written over my first `news.js` draft and committed as 210f96f. Those files are assigned to me, so I put my full versions in their place. The short ones cover less and are recoverable from 210f96f.
- **`dist/covenant-lite.html` is out of date.** Rebuild it after committing. I bundled a near-final tree to a scratch folder with the same esbuild settings, and the screens I opened loaded without errors.

## What each screen does
- **rivals**
  - The league has engraved portraits and net worth bars, and sorts by fortune, past year or mood.
  - Dossiers (`rivals/R06`) show mood with reasons, visible holdings with each rival's asking price, live bids, stakes in your companies, bids of late, and any open letter from them.
  - Actions are lunch, truce, buy a block and full report.
  - `rivals/lenders` lists the 16 funds with temperament and what they hold at your companies. Each fund page adds how it leans on five kinds of deal.
- **news**
  - The Pink Sheet is set as a broadsheet with back numbers. `news/wire` is a searchable feed with seven filters.
  - `career.seen` is sent once per game, when the page is entered.
- **career**
  - Tabs are standing, missions, medals, certificates and record.
  - The retire sheet shows the real obituary by running the engine's `finish()` on a throwaway copy, and says how much more money would reach the next class.
  - I added a portrait picker for the player, stored in `S.flags.face`.
- **over**
  - The obituary page has a scene chosen by ending; on the statue it is the player's own face.
  - It carries final figures, league, timeline and medals, plus "Keep playing" and "New career".
- **inbox**
  - One letter is open at a time, most urgent first, and margin calls count as urgent. From 1100 px up it becomes a list beside a reading pane.
  - Each reply shows what it will do, taken from the engine's preview where one exists. Consequential replies open a confirming sheet; harmless ones send at once.
  - `letter(m)` and `G.openLetter` are kept.

## Verification
- **Layouts:** I checked phone screenshots of every tab in light or dark, most in both, plus 360, 720 and 1440 px. There was no overflow, no phone control under 34 px and no console errors.
- **Clicks:** real taps covered every action, and nearly every letter reply was sent, with the engine audit clean each time. The wire search box kept focus while the clock ran.
- **Speed:** a render takes 0.2–2.8 ms here. Portraits and scenes draw a moment after the page, so slow phones show text first.

## Engine bugs and requests
1. **`ai.js` `overtures`:** `q = sig(…, 3)` can round above what the player holds, so "Sell for $…" is refused ("You hold 301k … not 301k"). I clamp it in `inbox.js`; please round down.
2. **`deals.js`:** letters stay open forever once their deal ends, still offering "Raise". My inbox hides them, but the engine should mark them done, as `ch11.js` does.
3. **`rival.lunch`:** it tests cash rather than buying power, so anyone with a margin loan can never buy lunch, however rich.
4. **`ch11.js` letter labels:** challenge titles are cut at 60 characters mid-word ("…of the pet").
5. **Best and worst trades:** the engine keeps no trade history. The obituary shows best and worst quarter, best and worst holding at the end, and largest company won.

## Known gaps
- **Not sent end to end:** the forbearance request (shown only as refused) and the rights-offering reply (never seen).
- **Hand-staged letters:** the rival truce, greenmail and activist letters, the board's buy-out offer, the regulator's divestiture settlement and the bankruptcy settlement were built with the engine's action payloads, because they did not come up in my simulated careers.
- **Copied constants:** the credit-rating thresholds and the funds' voting leanings are taken from the engine's constants. Update them if you retune `career.score` or `lmt.js`.
- **Back numbers:** they go back only about a year, because the news buffer holds 900 items.
- **Naming a price** (js/ui/haggle.js): `openHaggle({co,from|to,q,as?,mail?,letter?})` and `haggleBtn(o, class)`. One sheet from every door: the letters (the button is added by inbox.js to any letter with a price in it, so old saves have it too), the ticket, the deal room. `dutyNotes` and `graveNote` in parts.js are the insider's warnings it shares with the ticket
