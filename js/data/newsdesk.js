// The newsdesk: headline templates, the paper itself, and the obituaries.
// Pure data. No functions, no imports.
//
// Tokens appear in braces, e.g. {co}. See TOKENS at the foot of the headline
// table for what each key needs and what each value means for that key.
// House rules the copy relies on:
//   - {pct} is always an unsigned magnitude ("14%"), never "-14%".
//   - {amt} is an unsigned magnitude ("$420m").
//   - {cmd} and {ind} may be passed in any case; capitalise the first letter
//     of h and b after substitution if they are passed in lower case.

export const HEADLINES = {

  // ------------------------------------------------------------------ RESULTS

  earnings_beat: [
    { h: "{co} beats forecasts by {pct}", b: "The company reported {val} a share. {ceo} called the result in line with internal expectations, which had not previously been shared with anyone." },
    { h: "{co} does better than analysts said it could", b: "Results of {val} a share came in {pct} above consensus. Several brokers have raised their price targets to slightly above where the shares already are." },
    { h: "Results at {co} top estimates by {pct}", b: "Earnings of {val} a share reflected firmer prices and what {ceo} called discipline on costs. The biscuits at the analyst meeting were noted to be fewer." },
    { h: "{co} ({t}) posts {val} a share, {pct} ahead of consensus", b: "Volumes rose, input costs fell and the tax rate was helpful. Management claimed credit for the first two." },
    { h: "Strong quarter for {co} as margins widen", b: "The company turned in {val} a share, better than expected by {pct}. The finance department is understood to have checked it twice." },
    { h: "{co} surprises on the upside; short sellers unavailable", b: "Quarterly earnings of {val} a share beat the average forecast by {pct}. Borrowed stock in {t} was being returned briskly by noon." },
    { h: "Brokers rework {co} models after {pct} beat", b: "The company reported {val} a share. One analyst said the revision was purely mechanical and asked for the rest of the afternoon off." },
    { h: "{ceo} has a good morning as {co} tops forecasts", b: "Earnings of {val} a share cleared consensus by {pct}. The chief executive thanked employees, customers and the weather, in that order." },
    { h: "{co} results: better", b: "The figure was {val} a share against a consensus some {pct} lower. The conference call lasted nineteen minutes, a company record." },
    { h: "{co} clears a bar it spent the quarter lowering", b: "Results of {val} a share were {pct} above a consensus that had been trimmed four times in ten weeks. The company thanked analysts for their diligence." },
    { h: "Order book lifts {co} past estimates", b: "A fuller order book and lower interest costs took earnings to {val} a share, ahead of forecasts by {pct}. {ceo} said demand was broad-based, meaning more than one customer." },
    { h: "{co} finds {pct} more earnings than expected", b: "The quarter came in at {val} a share. Auditors confirmed that the additional amount had been there all along." },
  ],

  earnings_miss: [
    { h: "{co} misses forecasts by {pct}", b: "The company reported {val} a share and cited timing. It did not say whose." },
    { h: "{co} falls short as costs outrun sales", b: "Results of {val} a share were {pct} below consensus. {ceo} said the second half would be stronger, as second halves are widely expected to be." },
    { h: "Results at {co} disappoint; shares take note", b: "Earnings of {val} a share undershot estimates by {pct}. The word 'headwinds' appeared eleven times in the release and once in a chart." },
    { h: "{co} ({t}) posts {val} a share, {pct} below consensus", b: "Margins narrowed in every division except the one being closed. Management will provide more detail when it has some." },
    { h: "{co} blames weather for shortfall of {pct}", b: "The company reported {val} a share in what it said was an unusually wet quarter. Competitors with the same sky reported on Tuesday and were fine." },
    { h: "{ceo} 'not satisfied' as {co} undershoots", b: "The quarter produced {val} a share, a miss of {pct}. Shareholders told this newspaper that they and the chief executive had at last found common ground." },
    { h: "Analysts cut {co} after results miss by {pct}", b: "Earnings came in at {val} a share. Two brokers moved from 'buy' to 'hold', a rating that in practice means 'you should have sold'." },
    { h: "{co} quarter weighed down by one-off items, again", b: "Results of {val} a share fell short of forecasts by {pct}. This is the seventh consecutive quarter to include a non-recurring charge." },
    { h: "Soft demand drags {co} below estimates", b: "The company said customers were 'elongating decisions' and reported {val} a share, {pct} under consensus. Inventories rose, as they do when nobody takes them away." },
    { h: "{co} misses, promises plan to stop missing", b: "Earnings of {val} a share were {pct} light. {ceo} announced a programme of operational excellence to replace last year's programme of operational excellence." },
    { h: "A long call for {co} after {pct} miss", b: "Management spent seventy minutes explaining a figure of {val} a share. Questions were limited to one per analyst, and were mostly the same one." },
    { h: "{co} results late in the evening, and low", b: "The company released its numbers at 6.47pm: {val} a share, short of consensus by {pct}. The press office was described by its own answering machine as closed." },
  ],

  earnings_inline: [
    { h: "{co} meets forecasts to the penny", b: "The company reported {val} a share, as predicted. Statisticians called the precision remarkable and accountants declined to." },
    { h: "{co} results as expected", b: "Earnings of {val} a share matched consensus. {ceo} said the company was pleased, and the market said nothing." },
    { h: "No surprises from {co} at {val} a share", b: "Sales were steady and margins unchanged. The shares moved briefly in both directions out of courtesy." },
    { h: "{co} ({t}) in line; analysts keep their notes", b: "The figure of {val} a share left forecasts where they were. One broker reissued last quarter's report with a new date and apologised for the cover." },
    { h: "Steady quarter at {co}", b: "Results came in at {val} a share against expectations of the same. {ceo} said the performance was solid, a word last used three months ago." },
    { h: "{co} delivers the quarter everyone had already written up", b: "Earnings were {val} a share. The conference call ended early when nobody could think of a question." },
  ],

  guidance_up: [
    { h: "{co} raises full-year outlook by {pct}", b: "{ceo} said trading had strengthened since the last update. The board considered saying so earlier but wished to be sure it was not a mistake." },
    { h: "{co} lifts forecasts, citing demand", b: "The company now expects earnings about {pct} above its previous range. Analysts who were already there accepted congratulations." },
    { h: "Better than we told you, says {co}", b: "Full-year guidance rises by {pct}. The new range was called prudent, as the old one had been." },
    { h: "{co} upgrades guidance as order book fills", b: "Management added {pct} to its earnings outlook on longer lead times and firmer pricing. {ceo} cautioned against extrapolation, then supplied a chart." },
    { h: "{ceo} turns cautiously optimistic at {co}", b: "The outlook moves up by {pct}. This is the first recorded use of optimism by the chief executive, who is understood to have cleared it with counsel." },
    { h: "{co} narrows guidance, in the good direction", b: "The bottom of the range has been moved to where the top was, a change worth roughly {pct} at the midpoint." },
  ],

  guidance_down: [
    { h: "{co} cuts full-year outlook by {pct}", b: "{ceo} said customers had become more careful with money. Shareholders are expected to follow their example." },
    { h: "Profit warning from {co}", b: "Earnings will be about {pct} below the range given last quarter. The company said visibility was limited, which had not stopped it giving the range." },
    { h: "{co} lowers its sights by {pct}", b: "Management blamed softer orders and an unhelpful mix. The full-year target has been reclassified as an aspiration." },
    { h: "{co} withdraws old guidance, regrets it was ever issued", b: "The replacement is {pct} lower. {ceo} said the revised figure contained no hope whatever and could be relied upon." },
    { h: "Outlook darkens at {co}", b: "A warning issued after the close trimmed the earnings range by {pct}. Three brokers cut their targets overnight; a fourth had been on holiday since the last warning." },
    { h: "{co} rebases expectations", b: "The rebasing was downward and amounted to {pct}. The company used the word 'transitional' to describe the year, without saying what to." },
  ],

  // ------------------------------------------------------------ CAPITAL RETURNS

  div_raise: [
    { h: "{co} raises dividend by {pct}", b: "The annual rate goes to {val} a share. The board said it reflected confidence in the business, or at any rate in the next ninety days of it." },
    { h: "Bigger cheque for {co} holders", b: "The payout rises by {pct} to {val} a share. Income funds received the news with what passes in that community for excitement." },
    { h: "{co} lifts payout to {val} a share", b: "The increase of {pct} was larger than analysts expected. The treasurer is said to have asked twice whether everyone was sure." },
    { h: "{co} shares the proceeds", b: "Directors approved an annual dividend of {val} a share, higher by {pct}. The balance sheet was judged strong enough to be made slightly weaker." },
    { h: "Dividend up {pct} at {co}", b: "The new rate is {val} a year. Several long-standing shareholders wrote in to say that it was about time, and to ask after the old chairman." },
  ],

  div_cut: [
    { h: "{co} cuts dividend by {pct}", b: "The annual payment falls to {val} a share. The board said the decision had been prudent, difficult and unanimous." },
    { h: "{co} to retain more of its shareholders' money", b: "The payout drops by {pct} to {val} a share, preserving cash for what the company called flexibility and its lenders call interest." },
    { h: "Income investors flee {co} after payout is reduced", b: "The dividend goes to {val} a share, lower by {pct}. The annual report, published in the spring, had called it sacrosanct." },
    { h: "{co} trims payout, reaffirms commitment to payouts", b: "Holders will receive {val} a share, a reduction of {pct}. The policy is now 'progressive over the cycle', the length of which was not specified." },
    { h: "Dividend at {co} falls to {val} a share", b: "Directors reduced the payment by {pct} to protect the balance sheet. Bondholders sent flowers." },
    { h: "{co} ends an unbroken run of dividend promises", b: "The cut of {pct} takes the annual rate to {val}. The shares, which had yielded an implausible amount, now yield a plausible one." },
  ],

  div_init: [
    { h: "{co} to pay its first dividend", b: "The company will distribute {val} a share each year, having concluded that it could not think of a better use for the money." },
    { h: "{co} joins the dividend payers at {val} a share", b: "Growth investors are expected to leave and income investors to arrive. The company has asked both to use the side entrance." },
    { h: "Maiden payout of {val} a share from {co}", b: "The board said the business had matured. The chief executive, asked whether this meant that growth was over, said that it had matured." },
    { h: "{co} discovers it has shareholders", b: "They will receive {val} a share annually, in the first dividend since the company listed. The registrar has been asked who they are." },
    { h: "{co} opens the cash drawer", b: "A regular dividend, set at {val} a share for the year, begins next quarter. Analysts called it a sign of discipline, having called the absence of one a sign of ambition." },
  ],

  buyback: [
    { h: "{co} to buy back {amt} of its own shares", b: "The board said the stock was undervalued, an opinion it has held at every price since listing." },
    { h: "{co} authorises buyback worth {amt}", b: "Purchases will be made from time to time, depending on market conditions and the option schedule of senior management." },
    { h: "{co} backs itself with {amt}", b: "The company will repurchase stock in the open market. The factory roof, also under consideration, was deferred to next year." },
    { h: "Fewer {co} shares promised after {amt} programme", b: "Earnings per share will rise if earnings do not fall. The finance director called this accretive and drew a small diagram." },
    { h: "{co} unveils repurchase plan of {amt}", b: "The programme has no expiry date and no obligation to buy anything. Holders welcomed the commitment." },
    { h: "{co} finds a bargain in its own share price", b: "Directors approved repurchases of {amt}. The rating agency said it had noted the decision and sharpened a pencil." },
  ],

  offering: [
    { h: "{co} sells {amt} of new shares at {px}", b: "Proceeds will be used for general corporate purposes, the most popular purpose in the market this year." },
    { h: "{co} taps shareholders for {amt}", b: "New stock was placed at {px} after the close. Existing holders will own a smaller part of a company that says it is worth more." },
    { h: "Share sale at {co} raises {amt}", b: "The offering priced at {px}. Demand was good, according to the banks that had agreed to buy whatever was left." },
    { h: "{co} issues equity 'from a position of strength'", b: "The company raised {amt} at {px} a share. Lenders are thought to have supplied the position and suggested the strength." },
    { h: "{co} dilutes, politely", b: "A placing at {px} brought in {amt}. The balance sheet improves today, and the earnings per share can expect a letter." },
    { h: "Fresh capital for {co} at {px} a share", b: "Investors put up {amt} in an overnight sale. The shares opened below the offer price, as a gesture to anyone who had missed it." },
  ],

  debt_issue: [
    { h: "{co} borrows {amt} at {val}", b: "The notes were sold to institutions, whose clients will be told about it in the annual statement. Covenants are customary, meaning few." },
    { h: "{co} places {amt} of notes to yield {val}", b: "Order books closed early. One buyer said the document ran to 312 pages and that it looked very thorough." },
    { h: "Bond investors take {amt} of {co} paper", b: "The yield was set at {val}. The bonds rank ahead of the shares and behind anything the company thinks of later." },
    { h: "{co} heads to the bond market for {amt}", b: "Proceeds will repay shorter debts and fund others. At {val}, the company said, the rate was attractive, though it did not say to whom." },
    { h: "{amt} debt deal from {co} priced at {val}", b: "The deal was marketed over two days and one lunch. It traded up a quarter of a point on the break and has not been seen since." },
    { h: "{co} adds {amt} to the pile", b: "The new notes pay {val} and mature in what the prospectus calls the long term. The company's existing creditors were notified by reading this." },
  ],

  refi: [
    { h: "{co} refinances {amt} and buys itself some years", b: "The new debt carries a rate of {val}. The maturity wall has been moved to a point beyond the current chief executive's contract." },
    { h: "{co} replaces {amt} of old debt with new debt", b: "Lenders agreed to {val}. The company said the transaction simplified its capital structure, which now requires only one fold-out page." },
    { h: "Refinancing at {co} clears near-term maturities", b: "A package of {amt} at {val} takes out loans falling due within eighteen months. The treasurer has been seen to smile, and has asked that this be kept in proportion." },
    { h: "{co} pushes out its maturities", b: "The company closed {amt} of new borrowings at {val}. Nothing material is now due for several years, and nobody has asked what happens then." },
    { h: "Lenders roll {amt} for {co}", b: "The facility was renewed at {val}. Existing lenders were given the first opportunity to continue being lenders, and took it." },
  ],

  // ------------------------------------------------------------- CREDIT RATINGS

  upgrade: [
    { h: "{co} upgraded to {val}", b: "The rating agency cited lower leverage and steadier cash flow. The bonds had been trading at the new rating since last summer." },
    { h: "Rating agency warms to {co}", b: "The credit moves to {val}. Analysts at the agency said the improvement was durable, subject to the usual list of things that would make it not." },
    { h: "{co} moves up a notch to {val}", b: "Interest on part of the group's bank debt falls as a result. The finance department has been allowed a cake." },
    { h: "Debt reduction lifts {co} to {val}", b: "The agency praised management's restraint. Shareholders, who had been hoping for less of it, were muted." },
    { h: "{co} bonds firm on rating of {val}", b: "The upgrade follows six quarters of paying things back. The agency said it would now like to see six more." },
  ],

  downgrade: [
    { h: "{co} cut to {val}", b: "The rating agency pointed to rising leverage and thinner interest cover. The company said it disagreed with the methodology, the conclusion and the timing." },
    { h: "Rating agency marks down {co}", b: "The credit is now {val}. The outlook remains negative, which the agency explained is a comment on the future and not on the people." },
    { h: "{co} slips to {val} as debts mount", b: "Spreads widened by the close. Bondholders observed that they had widened by most of that amount in March, when the agency affirmed." },
    { h: "Downgrade raises borrowing costs at {co}", b: "The move to {val} triggers a step-up in the coupon on certain notes. This will worsen interest cover, which was the reason for the downgrade." },
    { h: "{co} loses a notch", b: "The new rating is {val}. The agency said it would take further action if warranted and circled a date in pencil." },
    { h: "Agency lowers {co} to {val} on cash burn", b: "Free cash flow has been negative for four quarters. Management prefers a measure that excludes the cash." },
  ],

  fallen_angel: [
    { h: "{co} falls to junk", b: "The cut to {val} ends the group's life as an investment-grade borrower. Funds that may hold only investment-grade paper are now selling to funds that may not." },
    { h: "{co} loses investment-grade status", b: "The agency lowered the rating to {val}. High-yield managers extended a warm welcome and asked for another two points." },
    { h: "Another angel falls: {co} rated {val}", b: "Index trackers must sell the bonds by month-end. The buyers know this, and have cleared their diaries for month-end." },
    { h: "{co} crosses the line to {val}", b: "The company said its strategy was unchanged. Its commercial paper programme, however, has ended." },
    { h: "High-yield market gains a member in {co}", b: "The rating is now {val}. A spokesman said the group intended to regain investment grade in due course, a phrase bond investors discount at about eleven per cent." },
  ],

  // ----------------------------------------------------------------- MANAGEMENT

  ceo_out: [
    { h: "{ceo} leaves {co}", b: "The board thanked the departing chief executive for a period of transformation. A search is under way for someone to reverse it." },
    { h: "{ceo} to spend more time with counsel", b: "The chief executive of {co} steps down with immediate effect. The company said there was no disagreement on any matter it was prepared to list." },
    { h: "Chief executive of {co} departs", b: "{ceo} will remain available as an adviser for six months. Nobody at head office expects to ring." },
    { h: "{co} and {ceo} part by mutual consent", b: "The consent was understood to be more mutual on the company's side. A car had been ordered for ten o'clock." },
    { h: "Board removes {ceo} at {co}", b: "Directors met on Sunday, which is seldom a good sign. The severance terms run to nineteen pages, of which eighteen concern the aeroplane." },
    { h: "{ceo} retires from {co} sooner than announced", b: "The chief executive had previously planned to serve until the end of next year. An interim replacement has been found in the finance department." },
  ],

  ceo_in: [
    { h: "{co} names {ceo} chief executive", b: "The new chief executive has asked for a hundred days to review the business. Analysts have asked what is wrong with the first ninety." },
    { h: "{ceo} takes the helm at {co}", b: "The board praised a record of disciplined execution. Large write-downs are expected this quarter, while they can still be blamed on someone else." },
    { h: "{co} looks outside, finds {ceo}", b: "The search considered forty candidates and an internal favourite, who has since become an external candidate elsewhere." },
    { h: "New chief for {co}", b: "{ceo} starts on Monday with a sign-on award that vests over four years or a change of control, whichever is the sooner." },
    { h: "{ceo} arrives at {co} promising focus", b: "The appointment ends three months of interim leadership, during which, staff noted, costs were lower and the shares went up." },
    { h: "{co} turns to {ceo}", b: "The incoming chief executive is known as a cost-cutter and has already declined the second car. Shares rose on the first of these facts." },
  ],

  // ----------------------------------------------------------------- OPERATIONS

  recall: [
    { h: "{co} recalls product, sets aside {amt}", b: "Customers are advised to stop using it and to keep the receipt. The company said the risk was remote, but not as remote as it would like." },
    { h: "Recall at {co} to cost {amt}", b: "The fault was traced to a component changed last year to save money. The saving came to rather less than {amt}." },
    { h: "{co} asks for its products back", b: "The voluntary recall follows a conversation with regulators about whether it would be voluntary. A provision of {amt} has been made." },
    { h: "Defect forces {co} into {amt} recall", b: "A helpline has been opened. Callers are being told that their safety is important and that they are fourteenth in the queue." },
    { h: "{co} pulls line from shelves", b: "The company estimated the bill at {amt} and said the matter was contained. Retailers have begun photographing the empty shelves for insurance purposes." },
  ],

  breakthrough: [
    { h: "{co} claims a breakthrough", b: "Engineers say the process works at pilot scale. The {ind} sector has asked to see it work on a Wednesday, with visitors present." },
    { h: "New technology lifts {co}", b: "The company says the advance could lower unit costs across the {ind} sector. Rivals said they had been working on something similar and would check where they had put it." },
    { h: "{co} patents something useful", b: "Analysts who cover {ind} spent the morning finding out what it does. Most have concluded that it is worth at least a dollar a share." },
    { h: "Laboratory success at {co}", b: "The research team, budgeted to be closed in the spring, has been thanked warmly and given a larger building." },
    { h: "{co} steals a march on its rivals", b: "A development eight years in the making was announced at noon. The {ind} trade press is calling it significant, and the trade press is normally asleep by then." },
  ],

  trial_fail: [
    { h: "{co} drug fails late-stage trial; shares drop {pct}", b: "The treatment did not outperform the placebo. The company said the placebo had performed exceptionally well." },
    { h: "Trial setback wipes {pct} from {co}", b: "The primary endpoint was missed. Management drew attention to encouraging results in a subgroup of nine." },
    { h: "{co} to halt study after poor data", b: "An independent panel recommended stopping early. The shares, which had been a bet on one molecule, fell {pct} on the news that it was one molecule." },
    { h: "Hopes fade for lead {co} compound", b: "The stock lost {pct} in early dealings. A company presentation dated last week has been removed from the website, along with the photograph of the sunrise." },
    { h: "{co} misses endpoint", b: "Shares fell {pct}. Patients tolerated the drug well, the company said, and so did the disease." },
  ],

  trial_win: [
    { h: "{co} drug succeeds in late-stage trial; shares up {pct}", b: "The treatment met its primary endpoint with statistical room to spare. Larger rivals are understood to have looked up the telephone number." },
    { h: "Positive data send {co} up {pct}", b: "The result was clean enough that the scientists were allowed to present it. Filing for approval will follow within the year." },
    { h: "{co} trial hits its target", b: "Shares rose {pct}. The chief scientist thanked the patients, and the finance director thanked the chief scientist, for what is believed to be the first time." },
    { h: "Pivotal study goes right for {co}", b: "The stock gained {pct}. Price per dose has not been discussed, although analysts report having thought of little else." },
    { h: "{co} finds a medicine that works", b: "Investors marked the shares up {pct} on trial data that surprised even those running it. Side effects included a headache, mostly among short sellers." },
  ],

  strike: [
    { h: "Workers walk out at {co} in {city}", b: "Union leaders rejected a third pay offer overnight. The company said the offer was generous, and that production was unaffected by the absence of the people who do it." },
    { h: "Strike halts {co} site in {city}", b: "Pickets arrived at six and management at ten. Talks are to resume when both sides agree on the shape of the table." },
    { h: "{co} faces stoppage after ballot", b: "Members in {city} voted by nine to one for action. Contingency plans are in place and consist largely of overtime for the remaining tenth." },
    { h: "Pay dispute stops work at {co}", b: "The {city} plant is idle for the first time in eleven years. Suppliers have been asked to stop delivering, and customers to be understanding." },
    { h: "{co} and unions fail to agree in {city}", b: "Negotiators worked through the night to reach a position each side could describe as the other's fault." },
  ],

  strike_end: [
    { h: "{co} strike ends with rise of {pct}", b: "Workers return on Monday. Both sides claimed victory, and an economist worked out that both had lost by about the same amount." },
    { h: "Peace at {co} for {pct}", b: "The settlement covers three years. The overtime needed to clear the backlog is expected to cost more than the original demand." },
    { h: "{co} back to work", b: "Members accepted an offer worth {pct} by a narrow majority. The brazier has been put into storage, labelled with next year's date." },
    { h: "Union accepts {pct} at {co}", b: "The deal was reached after management and the shop stewards discovered a shared dislike of the mediator." },
    { h: "{co} settles, restarts production", b: "Pay goes up by {pct}. The company called the agreement sustainable and has begun a study into robots." },
  ],

  fraud: [
    { h: "{co} finds {amt} hole in its accounts", b: "An internal review identified transactions that did not have another side. {ceo} said the company was co-operating fully with everyone who had asked." },
    { h: "Accounting irregularities at {co}", b: "The company will restate results by {amt}. Prior-year statements should no longer be relied upon, a view the market had been moving towards on its own." },
    { h: "Auditors resign from {co}", b: "Their letter refers to {amt} of revenue from customers who could not be located. {ceo} described the customers as private." },
    { h: "{co} revenue included sales to itself", b: "Investigators have questioned {amt} in contracts between subsidiaries that shared an address and, on inspection, a chair." },
    { h: "Trading halted in {co} amid questions over {amt}", b: "The cash was believed to be in an overseas account. The overseas bank has written to say that it would remember." },
    { h: "Two sets of books at {co}, neither of them good", b: "Forensic accountants put the discrepancy at {amt}. {ceo} has retained separate counsel and stopped attending the ordinary kind of meeting." },
  ],

  lawsuit: [
    { h: "{co} sued for {amt}", b: "The complaint runs to 140 pages and uses the word 'knowingly' on most of them. The company said it would defend itself vigorously, the only way companies do." },
    { h: "Plaintiffs seek {amt} from {co}", b: "The suit was filed late on Thursday. The company called it meritless and increased its legal reserve." },
    { h: "{co} faces claim over {amt}", b: "Former partners allege breach of contract. The contract itself is said to be clear, and both sides have attached it." },
    { h: "Class action filed against {co}", b: "Lawyers say the class could number in the thousands and the damages {amt}. Members may eventually receive a coupon." },
    { h: "Legal trouble for {co}", b: "A claim for {amt} has survived a motion to dismiss. Discovery begins next month, and with it the search for who thought it wise to put that in an email." },
  ],

  lawsuit_win: [
    { h: "{co} wins in court", b: "A judge threw out a claim for {amt}, finding the argument creative but not in the good sense. Shares firmed." },
    { h: "Court clears {co} of {amt} claim", b: "The jury was out for forty minutes, including sandwiches. The plaintiffs intend to appeal." },
    { h: "{co} sees off {amt} lawsuit", b: "The case was dismissed with prejudice. The company said justice had been done and released half of its legal reserve." },
    { h: "Judge sides with {co}", b: "The ruling lifts a potential liability of {amt}. Counsel for the losing side praised the court's patience, of which the opinion made separate mention." },
    { h: "{co} prevails, at some expense", b: "The claim for {amt} has failed after four years. The company's own legal costs amounted to a victory of a different kind, for different people." },
  ],

  lawsuit_loss: [
    { h: "Court orders {co} to pay {amt}", b: "The jury needed less than a day. The company will appeal, and in the meantime has been asked for a bond." },
    { h: "{co} loses {amt} case", b: "The judge described one witness as unhelpful to the side that had called him. An appeal is planned." },
    { h: "{amt} verdict against {co}", b: "The award exceeds both the company's insurance and its public statements on the subject. Lenders have asked for a word." },
    { h: "Jury finds against {co}", b: "Damages were set at {amt}. The company said it was disappointed and that the verdict had no bearing on its operations, only on its money." },
    { h: "{co} ordered to hand over {amt}", b: "The ruling turned on an internal memorandum entitled 'Do Not Forward', which had been forwarded." },
  ],

  hack: [
    { h: "{co} systems down after breach", b: "Intruders gained access through an account belonging to an employee who left some years ago. Clean-up costs are put at {amt}." },
    { h: "Customer data stolen from {co}", b: "The company learned of the breach from a customer. It expects to spend {amt} and to offer everyone affected a year of monitoring." },
    { h: "{co} hit by ransom demand", b: "Staff have been working with pencils since Tuesday. Management put the likely cost at {amt} and noted that error rates had fallen." },
    { h: "Hackers inside {co} for five months", b: "They are thought to have read the strategy documents and left. The company will spend {amt} on improvements to security." },
    { h: "Security lapse to cost {co} {amt}", b: "The password has been changed. It was the company's name followed by the year, and it was not the current year." },
  ],

  contract_win: [
    { h: "{co} wins contract worth {amt}", b: "Deliveries begin next year and margins the year after. Rival bidders have asked for an explanation of the scoring." },
    { h: "{amt} order lifts {co}", b: "The agreement runs for six years with an option to extend. The sales team has been asked to come down from the roof." },
    { h: "{co} lands {amt} deal", b: "The company beat three competitors on price and, it says, quality. The backlog now stretches beyond the horizon used in most models." },
    { h: "Big order for {co}", b: "The customer committed to {amt}. A second shift will be added as soon as someone has worked out where to park it." },
    { h: "{co} signs long-term supply agreement", b: "The contract is valued at {amt} over its life. Terms were not disclosed, though both parties were seen smiling, which cannot be right." },
  ],

  plant_fire: [
    { h: "Fire at {co} plant in {city}", b: "Nobody was hurt. Damage is put at {amt}, and the brigade says the building is still warm." },
    { h: "Blaze stops production for {co}", b: "The {city} site will be closed for at least a quarter. Insurers have been informed of the {amt} loss and are reading the policy with interest." },
    { h: "{co} counts cost of {city} fire", b: "The bill may reach {amt}. Competitors expressed sympathy and raised prices." },
    { h: "Explosion damages {co} facility", b: "The {city} works was evacuated in six minutes, a site record. Repairs are estimated at {amt} and output will be shifted elsewhere." },
    { h: "{city} fire disrupts {co} supply", b: "Investigators traced the cause to a new safety system. Losses are estimated at {amt} before insurance." },
  ],

  // ------------------------------------------------------------------ TAKEOVERS

  takeover_rumor: [
    { h: "Bid talk lifts {co} by {pct}", b: "The shares reached {px} on heavy volume. The company said it did not comment on market speculation, thereby encouraging it." },
    { h: "{co} said to be in play", b: "A buyer is believed to be running the numbers. The stock rose {pct} to {px} and options in {t} traded at nine times their normal volume." },
    { h: "Who wants {co}?", b: "Somebody does, judging by the tape. The shares added {pct} to {px}, and at least two banks have been seen in the car park." },
    { h: "{co} jumps on whispers of an approach", b: "The stock closed at {px}, up {pct}. The rumour began at noon and was believed by three." },
    { h: "Unusual activity in {t}", b: "Shares in {co} rose {pct} without news. Regulators will want to know who knew, and arbitrageurs would like to know what." },
    { h: "{co} silent as shares climb to {px}", b: "The rise of {pct} followed reports of preliminary interest. The chairman has cancelled a fishing trip, which the market took as confirmation." },
    { h: "Speculators circle {co}", b: "The board is said to have hired advisers, or to be about to, or to have been telephoned by some. The shares gained {pct}." },
    { h: "{co} at {px} on hopes of a bid", b: "One trader found the story thin but well tailored. The stock was up {pct} at the close." },
    { h: "Old rumour about {co} returns to work", b: "Talk of a takeover, last heard two years ago, put {pct} on the shares. Traders said it had aged well." },
    { h: "Arbitrageurs gather at {co}", b: "The stock touched {px}, a rise of {pct}. No offer has been made, and several people are already disappointed by the price." },
    { h: "{co} 'aware of the movement in its shares'", b: "The statement, issued after a rise of {pct}, went on for a paragraph without adding to this. The market read it four times and bought more." },
  ],

  stake_13d: [
    { h: "{who} takes {pct} of {co}", b: "A regulatory filing described the shares as undervalued and the holder as open to conversation. Companies generally prefer shareholders who are not." },
    { h: "{who} discloses {pct} stake in {co}", b: "The filing reserves the right to seek board seats, strategic alternatives or a change of control. It is otherwise a passive investment." },
    { h: "{co} has a new shareholder: {who}", b: "The holding stands at {pct}. The company said it welcomed dialogue with all investors and has retained defence advisers." },
    { h: "{who} surfaces at {co}", b: "The position of {pct} was built over several weeks through three brokers. The board learned of it from this newspaper's early edition." },
    { h: "{who} builds {pct} position in {co}", b: "The accompanying letter to directors began with a compliment and ended on page six. The shares opened higher." },
    { h: "Raider on the register at {co}", b: "{who} now holds {pct}. The investor relations office, a staff of one, has asked for an assistant." },
    { h: "{co} told to expect a call from {who}", b: "The buyer of {pct} of the company said it was interested only in value. The last board to hear this now meets by reunion." },
    { h: "{who} crosses the threshold at {co}", b: "Ownership of {pct} was disclosed after the close on the last permitted day. The purpose of the transaction is given as investment, in quotation marks supplied by us." },
    { h: "Filing reveals {who} owns {pct} of {co}", b: "Sources of funds are listed as working capital and margin. Analysts have begun to work out what the parts would fetch." },
    { h: "{who} likes {co}, {pct} worth", b: "The investor called the assets first class and the management available to discuss them. A meeting has been requested for this week." },
    { h: "{co} wakes to find {who} in the house", b: "The stake is {pct}. By noon the board had formed a special committee, the first thing it has formed quickly in some years." },
  ],

  stake_exit: [
    { h: "{who} sells out of {co}", b: "The holding of {pct} was placed overnight. The seller called it an outstanding company, now that it no longer owns any." },
    { h: "{who} dumps {pct} of {co}", b: "The block changed hands at a discount. The board said it wished the former shareholder well and was careful to say where." },
    { h: "{co} loses its loudest shareholder", b: "{who} has disposed of {pct}. The defence advisers have submitted a final invoice and a note of congratulation." },
    { h: "{who} walks away from {co}", b: "The {pct} position has been sold in the market. Takeover premium left by the same door." },
    { h: "Exit for {who} at {co}", b: "A filing showed the stake of {pct} reduced to nothing. No reason was given, although the share price since purchase may contain a clue." },
  ],

  tender_launch: [
    { h: "{who} bids {px} a share for {co}", b: "The cash tender values the company at {amt}, a premium of {pct}. The board urged shareholders to take no action while it considered what action to take." },
    { h: "{who} goes hostile at {co}", b: "The offer of {px} went straight to shareholders, the board having failed to return two letters and a fruit basket. The premium is {pct}." },
    { h: "{co} gets {amt} offer it did not ask for", b: "{who} will pay {px} a share in cash. Directors called the approach opportunistic, as offers tend to be when there is an opportunity." },
    { h: "{who} opens tender for {co} at {px}", b: "The offer represents a premium of {pct} and expires in twenty business days. Arbitrage desks have ordered in." },
    { h: "Bid battle looms as {who} offers {px} for {co}", b: "At {amt}, the price is {pct} above last night's close. The stock is already trading higher, which tells you what the market thinks of round one." },
    { h: "{who} appeals over the board's head at {co}", b: "Full-page notices will invite holders to tender at {px}. The company will respond with full-page notices of its own, to the benefit of page owners everywhere." },
    { h: "{co} under siege from {who}", b: "The {amt} tender is conditional on financing, regulatory approval and removal of the poison pill. It is not conditional on being liked." },
    { h: "{who} puts {pct} premium on the table for {co}", b: "The cash offer is {px} a share. The chairman said the bid undervalued the company, and has been asked where he was when the market did." },
    { h: "Unsolicited {amt} bid lands at {co}", b: "{who} calls the {px} offer full and fair. In the vocabulary of takeovers this means there is a little more." },
    { h: "{who} moves on {co}", b: "Shareholders have been offered {px} in cash, or {pct} over the market. The board has moved to a hotel for the duration." },
    { h: "Holders of {co} offered {px} by {who}", b: "The total comes to {amt}. Long-term shareholders said they would weigh the price against their loyalty and tender on Thursday." },
  ],

  tender_raise: [
    { h: "{who} raises {co} bid to {px}", b: "The new offer is worth {amt}, a premium of {pct}. The bidder called it final, in the sense used at auctions." },
    { h: "{who} finds more money for {co}", b: "The bidder went to {px} a share after the board called the first price inadequate. The board is understood to be studying synonyms." },
    { h: "Sweetened offer for {co}", b: "{who} will now pay {px}, or {amt} in all. Institutions holding out for more were pleased to learn that holding out works." },
    { h: "{who} ups the ante at {co}", b: "The premium rises to {pct}. Lenders to the bidder were told over breakfast and are said to have left the eggs." },
    { h: "{co} bid goes to {px}", b: "The increase from {who} takes the total to {amt}. Several directors are now reported to be listening with both ears." },
  ],

  tender_success: [
    { h: "{who} wins {co}", b: "Holders of a majority of the shares tendered at {px}. The board that called the offer inadequate has been thanked for the premium of {pct}." },
    { h: "{co} falls to {who} for {amt}", b: "The tender closed at midnight with the minimum condition met. New nameplates were ordered before the count was certified." },
    { h: "Shareholders deliver {co} to {who}", b: "Acceptances at {px} passed the halfway mark on the final day. Holders who did not tender will receive the same price and a sterner letter." },
    { h: "{who} takes control at {co}", b: "The {amt} acquisition will be completed by a short-form merger. The outgoing directors have expressed confidence in the company and collected their coats." },
    { h: "Victory for {who} in {co} tender", b: "The winning price was {px}. Financing costs begin this morning, and the celebration was accordingly brief." },
  ],

  tender_fail: [
    { h: "{who} falls short at {co}", b: "The {px} tender lapsed with too few acceptances. The shares fell back towards the price at which nobody had wanted them." },
    { h: "{co} fends off {who}", b: "The board said shareholders had recognised the company's long-term value, which it put at rather more than {amt}. It has now been asked to produce it." },
    { h: "Shareholders spurn {who} at {co}", b: "An offer at a premium of {pct} was not enough. The arbitrageurs, who thought it would be, are being comforted by each other." },
    { h: "{who} lets {co} offer expire", b: "The {amt} bid ended on Friday. Both sides claimed to have shown discipline, and both sides' advisers were paid." },
    { h: "{co} remains independent, for now", b: "The tender by {who} at {px} did not reach its minimum condition. Directors marked the occasion by extending their own contracts." },
  ],

  merger_announce: [
    { h: "{who} to buy {tgt} for {amt}", b: "The agreed price of {px} a share is a premium of {pct}. Synergies have been identified, and will be told on Monday." },
    { h: "{tgt} agrees to {amt} takeover by {who}", b: "Both boards approved the deal unanimously. The combined company will be led by one of the two chief executives, to the surprise of the other." },
    { h: "{who} and {tgt} to combine", b: "Holders of the target will receive {px} a share. Management called it a merger of equals, one of whom is paying {amt} for the other." },
    { h: "{who} strikes deal for {tgt} at {px}", b: "Bankers called the premium of {pct} full. Shares in the buyer fell, as is traditional." },
    { h: "{tgt} sold to {who}", b: "The {amt} transaction is expected to close within two quarters, subject to shareholders, regulators and nothing else going wrong." },
    { h: "{who} lands {tgt} in {amt} deal", b: "Talks began over dinner and were concluded over nine weeks. The name of the merged group will be decided by consultants and disliked by everyone." },
  ],

  merger_close: [
    { h: "{who} completes purchase of {tgt}", b: "The {amt} deal closed this morning. The integration team has been issued with lanyards." },
    { h: "{tgt} is now part of {who}", b: "Shares in the target ceased trading at the close after {amt} changed hands. A commemorative paperweight has been commissioned." },
    { h: "{who} closes {amt} acquisition of {tgt}", b: "The final regulatory approval arrived by post. Two head offices will become one, and staff in both have been told it will be theirs." },
    { h: "Done: {who} owns {tgt}", b: "Completion triggered {amt} of payments before lunch. Lenders, lawyers and former shareholders were all paid, and for once in that order." },
    { h: "{tgt} delisted as {who} takes possession", b: "The {amt} transaction ends the target's years as a public company. The bell was not rung, owing to a dispute over who owned it." },
  ],

  merger_break: [
    { h: "{who} and {tgt} call off {amt} merger", b: "The parties said that market conditions had changed. The parties had also met each other." },
    { h: "{tgt} deal collapses", b: "{who} has terminated the {amt} agreement. Lawyers are considering whether the break fee is payable, at rates that may consume it." },
    { h: "{who} walks away from {tgt}", b: "The {amt} transaction foundered on diligence. A box of documents requested in week one was delivered in week eleven and explained a good deal." },
    { h: "No wedding for {who} and {tgt}", b: "The agreement worth {amt} was abandoned by mutual consent on Sunday night. Arbitrage funds are understood not to have been consulted." },
    { h: "{amt} tie-up between {who} and {tgt} is off", b: "Each side blamed the other in statements of identical length. Shares in the target opened sharply lower." },
  ],

  antitrust_probe: [
    { h: "Antitrust authorities look into {who} deal for {tgt}", b: "Officials issued a second request for information. The first ran to four hundred questions and the answers to nine lorries." },
    { h: "Competition review for {who} and {tgt}", b: "The agency will consider whether the merger harms consumers. The companies say consumers will benefit, and have hired an economist who agrees." },
    { h: "{who} bid for {tgt} faces extended scrutiny", b: "The waiting period has been lengthened. Regulators are said to be interested in the definition of the market, which the parties would like to be the world." },
    { h: "Regulators want a closer look at {tgt} takeover", b: "A formal inquiry will delay the purchase by {who} for at least a quarter. Several customers have been invited to complain and have found the time." },
    { h: "Merger watchdog opens file on {who} and {tgt}", b: "The two have overlapping operations in several regions. An email predicting less price competition is expected to feature." },
  ],

  antitrust_block: [
    { h: "Regulators sue to block {who} from buying {tgt}", b: "The complaint quotes the acquirer's own presentation, which had a slide on pricing power. It was a good slide." },
    { h: "{who} deal for {tgt} blocked", b: "Authorities found that the merger would leave customers with too little choice. The companies said customers could choose to be happy." },
    { h: "Court halts {tgt} takeover", b: "A judge granted an injunction against the purchase by {who}. The economists on both sides have been released back into the wild." },
    { h: "Antitrust officials say no to {who} and {tgt}", b: "Offered divestitures were judged insufficient. The parties are considering an appeal, or a different hobby." },
    { h: "{tgt} merger dies in the regulator's office", b: "The authorities concluded that two into one would go rather too well. {who} said all options were under review." },
  ],

  antitrust_clear: [
    { h: "Regulators clear {who} to buy {tgt}", b: "The waiting period expired without objection. The parties said they had expected nothing else and then lay down." },
    { h: "{who} and {tgt} win antitrust approval", b: "Clearance requires the sale of two depots and a brand nobody could remember owning." },
    { h: "Green light for {tgt} takeover", b: "Competition officials found that the market remained adequately contested. {who} expects to complete within weeks." },
    { h: "{who} deal for {tgt} passes review", b: "The agency took no action. Its closing letter noted that taking no action should not be read as an opinion, and arbitrageurs read it as one." },
    { h: "Competition hurdle falls for {who} and {tgt}", b: "Approval came a month early. Customers who had lodged objections have been sent a brochure." },
  ],

  pill: [
    { h: "{co} adopts poison pill", b: "Rights will be triggered if any holder passes {pct}. The board said the plan was not aimed at any particular person, and spelled {who} correctly." },
    { h: "{co} board swallows hard, issues rights plan", b: "Any buyer crossing {pct} would be severely diluted. {who} called the measure an insult to shareholders and stopped just below it." },
    { h: "Directors at {co} reach for the pill", b: "The shareholder rights plan sets a ceiling of {pct}. Its name follows the convention that whatever is done to shareholders is a right." },
    { h: "{co} puts up the shutters against {who}", b: "A rights plan with a trigger at {pct} was adopted overnight without a vote. The company expects holders to be grateful when told." },
    { h: "{co} plans to be indigestible", b: "The new defence takes effect at {pct}. Governance advisers disapproved, as did {who}, and the board said this was how it knew the thing worked." },
  ],

  white_knight: [
    { h: "{who} rides to the rescue of {co}", b: "The friendly offer of {px} a share tops the hostile one. Directors who had vowed to stay independent said they had meant of the other fellow." },
    { h: "{co} finds a friendlier bidder in {who}", b: "The agreed deal is worth {amt}. Management will keep its jobs for an initial period, with some stress on initial." },
    { h: "White knight for {co}", b: "{who} has offered {px} a share after an invitation from the board. The knight is understood to have asked about the pension scheme before dismounting." },
    { h: "{co} accepts {amt} from {who}", b: "The rival bidder called it a sweetheart deal. The sweetheart is borrowing two thirds of it." },
    { h: "{who} outbids the raider at {co}", b: "At {px} a share, the recommended offer ends a six-week siege. The besieger still owns stock and will console itself with the profit." },
  ],

  greenmail: [
    { h: "{co} pays {who} to go away", b: "The company bought back the stake for {amt}, at {px} a share. The offer was not extended to other shareholders, who have not threatened anyone." },
    { h: "{who} sells {co} its own shares back", b: "The {amt} repurchase came with a ten-year standstill. The board called it a sound use of capital and asked that it not be described as anything else." },
    { h: "{co} settles with {who} for {amt}", b: "Directors said the price of {px} was fair. It was above the market, which is available to everyone, and so was presumably a different kind of fair." },
    { h: "Costly farewell at {co}", b: "{who} leaves with {amt} and a promise not to return. Remaining holders are left with a smaller company and a view of the car." },
    { h: "{who} agrees to stop being interested in {co}", b: "The loss of interest cost {amt}. The next interested party is expected shortly, the tariff having now been published." },
  ],

  proxy_start: [
    { h: "{who} launches proxy fight at {co}", b: "The investor, who holds {pct}, will nominate a full slate of directors. {ceo} said the current board had the right mix of skills, and listed one." },
    { h: "Boardroom battle at {co}", b: "{who} has asked shareholders to replace the directors. The company mailed its white card on Monday and the blue one arrived on Tuesday, heavier." },
    { h: "{who} seeks seats at {co}", b: "The holder of {pct} accused management of underperformance over one, three, five and ten years. {ceo} disputes the four." },
    { h: "{co} faces shareholder revolt led by {who}", b: "A forty-page presentation argues for change. Slide twelve compares the share price with the chief executive's pay, using two axes." },
    { h: "{who} wants {ceo} out at {co}", b: "The dissident, with {pct} of the votes already in hand, has retained proxy solicitors. Retail shareholders can expect to be popular for a month." },
  ],

  proxy_win: [
    { h: "{who} wins control of {co} board", b: "Dissident nominees took {pct} of the vote. {ceo} thanked the outgoing directors, and is thought to be drafting something similar for personal use." },
    { h: "Shareholders oust {co} directors", b: "The slate put forward by {who} received {pct} of votes cast. The old board left by the lift, in two groups." },
    { h: "{co} vote goes to {who}", b: "With {pct} in favour, the margin was not close. The new directors will hold their first meeting this afternoon and have asked for the keys to the filing cabinet." },
    { h: "{who} prevails in {co} proxy battle", b: "The final count gave the challenger {pct}. {ceo} said the company would listen to shareholders, having been given little choice as to volume." },
    { h: "New board at {co}", b: "Investors backed {who} by {pct}. The strategic review begins on Monday and its conclusions are at the printer." },
  ],

  proxy_loss: [
    { h: "{co} board survives challenge from {who}", b: "The dissident slate managed {pct} of the vote. {ceo} said shareholders had spoken, and that management would take a short break from listening." },
    { h: "{who} loses vote at {co}", b: "Only {pct} of holders backed the challenge. The investor said the result sent a strong message, and has gone to look for another way to send one." },
    { h: "{co} directors re-elected", b: "{who} fell short with {pct}. Index funds sided with the incumbents, as they do with most furniture." },
    { h: "Shareholders stick with {ceo} at {co}", b: "The campaign by {who} drew support of {pct}. The company will adopt several of the dissident's proposals and none of the credit." },
    { h: "Proxy fight at {co} ends quietly", b: "With {pct} of the votes, {who} conceded before the coffee. The solicitors on both sides embraced and exchanged cards for next year." },
  ],

  lbo: [
    { h: "{who} to take {co} private in {amt} buyout", b: "Holders receive {px} a share, most of it borrowed against the company they are selling. The leverage ratio has been given its own page." },
    { h: "{co} agrees leveraged buyout by {who}", b: "The {amt} price will be funded largely by debt. The business is said to be resilient, and will now be given the opportunity." },
    { h: "{who} buys {co}, using {co}", b: "Loans raised on the target's own assets will meet most of the {amt} bill. Existing bondholders have discovered that their covenant package was a pamphlet." },
    { h: "Buyout of {co} at {px} a share", b: "{who} said private ownership would allow a longer-term view, of about four years. Management is rolling over its stake and its eyes." },
    { h: "{co} heads into private hands", b: "The {amt} transaction led by {who} is the largest in the sector this year. Banks have committed the financing and are already telephoning people who might want it." },
    { h: "Debt markets line up behind {who} for {co}", b: "At {px} a share, the deal implies {amt} including borrowings. The marketing materials add back so many costs that the company is nearly free to run." },
  ],

  spinoff: [
    { h: "{co} to spin off division", b: "The unit, valued at about {amt}, will be handed to shareholders as a separate company. {ceo} said it deserved its own identity, along with some of the debt." },
    { h: "{co} splits itself in two", b: "The board concluded that the parts were worth more than the whole. The same board paid {amt} to assemble them." },
    { h: "Break-up plan at {co}", b: "A business worth some {amt} will be floated off by year-end. {ceo} will run the half with the better office." },
    { h: "{co} to set {amt} unit free", b: "The company said the separation would sharpen focus. The unit's staff learned of their independence from the lobby television." },
    { h: "Conglomerate discount too much for {co}", b: "The group will demerge operations estimated at {amt}. Two finance directors will be needed where one had been thought sufficient." },
  ],

  asset_sale: [
    { h: "{co} sells business to {who} for {amt}", b: "Proceeds will go towards debt. The unit was core until February, when it became non-core over a weekend." },
    { h: "{who} buys {co} unit", b: "The {amt} price was above most estimates. The seller called the disposal strategic, and the buyer called the seller twice more to check it was serious." },
    { h: "{co} raises {amt} from disposal", b: "The assets go to {who}. Lenders welcomed the news and reminded the company which clause it came under." },
    { h: "{co} parts with division to pay down borrowings", b: "{who} is paying {amt} in cash. What remains is a simpler company with a better balance sheet and slightly less to do." },
    { h: "{who} picks up assets from {co}", b: "The transaction is worth {amt}. It includes three sites, a brand and a long lease nobody mentioned until the last page." },
  ],

  ipo: [
    { h: "{co} lists at {px} a share", b: "The offering raised {amt}. The {ind} group trades under the ticker {t} and will report its first quarterly results sooner than it would like." },
    { h: "{co} goes public, raising {amt}", b: "Shares priced at {px}. Risk factors occupy forty-four pages of the prospectus and were summarised by the salesforce as 'the usual'." },
    { h: "Market debut for {co}", b: "The company sold {amt} of stock to investors who had heard good things about {ind}. Early backers retain a majority, for a hundred and eighty days." },
    { h: "{co} prices offering at {px}", b: "The deal was covered several times over by institutions that each asked for five times what they wanted. Dealings in {t} begin today." },
    { h: "Investors welcome {co} at {px}", b: "The flotation brought in {amt}. The founder rang the bell and was then introduced to the concept of a quiet period." },
  ],

  going_private: [
    { h: "{co} to leave the stock market", b: "{who} will buy out the remaining holders at {px} a share. The company said it would not miss the quarterly calls, and nor would those who dialled in." },
    { h: "{who} squeezes out {co} minority", b: "Outside shareholders will receive {px}. A special committee found the price fair after an opinion from a bank that had found it fairly quickly." },
    { h: "{co} taken private for {amt}", b: "The deal ends public trading in the shares. {who} said decisions could now be made without regard to the market, which had been making a few of its own." },
    { h: "Last call for {co} shareholders", b: "The {amt} offer from {who} closes this month. After that the annual report will be shorter and sent to one address." },
    { h: "{who} buys in the rest of {co}", b: "At {px} a share the minority is paid and dismissed. Appraisal rights are available to anyone with patience and a lawyer." },
  ],

  liquidation: [
    { h: "{co} to be wound up", b: "The board will sell the assets and distribute roughly {amt} to shareholders. It is the first strategic plan in a decade to add value." },
    { h: "{co} votes itself out of existence", b: "Holders are expected to receive about {px} a share. The directors concluded that the company was worth more as a memory." },
    { h: "Orderly end for {co}", b: "Assets will be sold over the coming year and {amt} returned. The office plants have been offered to staff in order of seniority." },
    { h: "{co} shares worth more dead", b: "Liquidation should yield {px} a share, above the price at which the living company traded. Analysts have withdrawn coverage with respect." },
    { h: "Shareholders approve break-up of {co}", b: "The sale of its remaining businesses should produce {amt}. The last item on the agenda was any other business, and there was none." },
  ],

  // -------------------------------------------------- COVENANTS AND CREDIT STRESS

  covenant_breach: [
    { h: "{co} breaches loan covenant", b: "Leverage reached {val}, above the maximum permitted under its {amt} facility. The company has asked lenders for patience, which is priced in basis points." },
    { h: "{co} trips leverage test", b: "The ratio came in at {val}. Holders of {amt} in loans now have rights they had forgotten asking for." },
    { h: "Lenders gather after {co} misses covenant", b: "The test showed leverage at {val}. No payment has been missed on the {amt} of borrowings, but counsel for several parties have begun using first names." },
    { h: "{co} in technical default", b: "The company stressed the word technical. Leverage of {val} puts {amt} of debt in the hands of whoever controls the majority of it." },
    { h: "Covenant trouble at {co}", b: "Debt stands at {val} earnings even after adjustments, and the adjustments were ambitious. Lenders to the {amt} facility have reserved their rights in writing." },
  ],

  waiver: [
    { h: "Lenders grant {co} a waiver", b: "Holders of the {amt} facility agreed to overlook the breach until next year in return for a fee, a higher margin and a monthly telephone call." },
    { h: "{co} buys time from its banks", b: "The covenant on {amt} of loans has been reset at a level the company can meet. It could meet the last one too, when that was set." },
    { h: "{co} wins covenant relief", b: "Required lenders consented to an amendment. In exchange the {amt} loan loses several baskets, and the company loses the use of a phrase beginning 'notwithstanding'." },
    { h: "Reprieve for {co}", b: "The waiver covers {amt} of borrowings for two quarters. Lenders asked for a thirteen-week cash forecast and received one in only nine." },
    { h: "{co} and lenders agree to try again", b: "The amended {amt} agreement tightens reporting and restricts payments to shareholders. The shareholders were not at the meeting." },
  ],

  missed_coupon: [
    { h: "{co} misses interest payment", b: "A coupon due this week was not paid, and the company, which owes {amt} in all, has entered a thirty-day grace period. Bondholders have entered a conference room." },
    { h: "{co} skips coupon on {amt} of debt", b: "The company has the cash and elected not to spend it on this. Advisers called the decision a tool, and holders used a similar word." },
    { h: "Grace period begins at {co}", b: "Interest went unpaid on Monday. Trustees have written to holders of the company's {amt} of debt, who had already noticed." },
    { h: "{co} withholds payment from creditors", b: "The company, which owes {amt}, said discussions with holders were constructive. Default protection on the name has stopped being quoted as a spread and is now quoted as a sum." },
    { h: "Nothing in the post for {co} bondholders", b: "An interest payment did not arrive. The company owes {amt} and has thirty days to find the money or a courthouse." },
  ],

  // ------------------------------------------------------- LIABILITY MANAGEMENT

  lmt_rumor: [
    { h: "{co} said to be weighing liability management", b: "Advisers are reading the documents governing {amt} of debt. {who} is reported to be reading them too, with a different highlighter." },
    { h: "{co} explores its credit agreement", b: "The company is studying ways to raise new money ahead of {amt} of existing loans. Lenders have been advised to find out which of them are friends." },
    { h: "Lenders to {co} sleep badly", b: "Talk of a priming transaction knocked several points off the {amt} term loan. {who} has been buying, which has not improved anyone's sleep." },
    { h: "{co} hires advisers with a reputation", b: "The appointment suggests the {amt} debt stack may be rearranged without everyone in it being asked. {who} is said to be organising." },
    { h: "Quiet talks at {co} over {amt} of debt", b: "The company has approached {who} and a small number of other holders under confidentiality agreements. The holders not approached have drawn a conclusion." },
    { h: "{co} finds room in its baskets", b: "Lawyers have identified capacity the original lenders to the {amt} facility did not know they had given. A transaction may follow." },
  ],

  coop_signed: [
    { h: "{co} lenders sign cooperation pact", b: "Holders of {pct} of the {amt} term loan have agreed to negotiate only as a group. {who} leads the group and holds the pen." },
    { h: "{who} locks up {pct} of {co} loans", b: "The cooperation agreement bars signatories from cutting side deals on the {amt} facility. It runs for six months, with exceptions already under discussion." },
    { h: "Lenders to {co} promise not to betray each other", b: "The pact covers {pct} of {amt} in loans. It was thought necessary to put this in writing." },
    { h: "Creditors close ranks at {co}", b: "With {pct} of the {amt} loan bound together, the company loses the easy version of an uptier. {who} said the group stood ready to be constructive." },
    { h: "{co} faces a united lender group", b: "{who} and others holding {pct} signed on Friday. Tiering within the {amt} group, where some members are more co-operative than others, remains a matter for the annex." },
  ],

  uptier: [
    { h: "{co} closes uptier with {who}", b: "Lenders holding {pct} of the loans provided {amt} of new first-out money and exchanged their old paper into second-out. The rest now hold what is known, optimistically, as third-out." },
    { h: "Majority lenders at {co} move to the front", b: "Holders of {pct} voted to permit priming debt and then provided it. The {amt} transaction left the minority with its sacred rights intact and its collateral some distance away." },
    { h: "{co} raises {amt}, subordinates the uninvited", b: "The credit agreement was amended by {pct} of lenders led by {who}. Excluded holders were informed by a notice posted after the close, both of the deal and of the market." },
    { h: "Priming deal at {co} splits lenders", b: "{who} led a group with {pct} of the loans into new super-senior debt. The exchange relied on an open market purchase, in a market to which not everyone had directions." },
    { h: "{who} jumps the queue at {co}", b: "The {amt} facility ranks ahead of loans that were first-lien at breakfast. Participating lenders, with {pct} of the old debt, said the terms were fair to participating lenders." },
    { h: "Non-pro-rata exchange at {co}", b: "New money of {amt} comes in first-out, with {pct} of existing loans rolled up behind it. Lien subordination was not listed among the sacred rights, and someone had checked." },
  ],

  dropdown: [
    { h: "{co} moves {ip} out of lenders' reach", b: "The asset has been transferred to an unrestricted subsidiary, which promptly borrowed {amt} from {who}. Existing lenders retain a lien on everything else, including the furniture." },
    { h: "{co} parts company with {ip}", b: "The company used investment baskets to drop the asset into an entity outside the credit group. {who} lent {amt} against it the same afternoon." },
    { h: "{co} raises {amt} on collateral lenders thought was theirs", b: "An unrestricted subsidiary now owns the item listed in the schedules as {ip}. The liens were released automatically, as section 9 had always said they would be." },
    { h: "Dropdown at {co} strips out {ip}", b: "{who} provided {amt} secured on the transferred asset. The old lenders have asked which basket was used and been told that it was several." },
    { h: "{co} creates subsidiary, gives it the best thing it owns", b: "The new entity owes {who} {amt} and has a single entry under assets: {ip}. It is not a guarantor, a restricted party or, the company added, anyone else's business." },
    { h: "{who} lends {amt} against {ip}", b: "The borrower is a newly designated unrestricted subsidiary of {co}. Holders of the original term loan are taking a fresh interest in the definition of 'Investment'." },
  ],

  doubledip: [
    { h: "{co} raises {amt} in double-dip financing", b: "{who} lent to a finance subsidiary with a guarantee from the main group, which also owes the subsidiary under an intercompany loan. One loan will therefore make two claims, and mean both." },
    { h: "{who} finds two ways to be owed {amt} by {co}", b: "The structure gives the lender a direct guarantee and a pledge of the intercompany note. Existing creditors have asked whether it may collect twice, and learned that it may ask twice." },
    { h: "Double-dip at {co} dilutes existing lenders", b: "New money of {amt} arrives with two claims against the same estate, capped at payment in full. Nobody has been primed, the company said, merely joined." },
    { h: "{co} borrows {amt} once and owes it twice", b: "The loan from {who} was made outside the guarantor group and on-lent within it. In a restructuring the lender would vote and recover on both legs." },
    { h: "{co} closes structured loan with {who}", b: "The {amt} deal fits within debt and lien baskets and required no consents. Holders of the old loans needed a diagram, and then a larger one." },
  ],

  pariplus: [
    { h: "{co} closes {amt} pari-plus loan", b: "The debt ranks equally with existing first-lien lenders and adds a separate claim on one further asset: {ip}. The old lenders keep the pari and {who} keeps the plus." },
    { h: "{who} lends {amt} to {co}, with extras", b: "The new facility shares the existing collateral and takes further security outside the credit group, namely {ip}. The company calls it equal treatment." },
    { h: "New loan at {co} sweetened with {ip}", b: "Lenders led by {who} receive a pari passu claim on the main group plus structurally senior recourse to the asset. Existing holders have been invited to admire it." },
    { h: "{co} raises {amt} without priming anyone, exactly", b: "The new debt sits alongside the old and has additional guarantors that the old does not. Among their possessions is something the old lenders had been admiring: {ip}." },
    { h: "Equal, and then some: {who} funds {co}", b: "The {amt} loan ranks level with the term loan at the parent and alone at a subsidiary formed to hold {ip}. Term lenders have spent the day comparing organisational charts." },
  ],

  ae_prorata: [
    { h: "{co} extends its loans, with everyone invited", b: "Holders of {pct} of the {amt} facility accepted a later maturity in return for a higher margin and a fee. The offer went to all lenders, a detail two of them confirmed with the agent." },
    { h: "Amend-and-extend at {co} wins {pct} support", b: "The {amt} loan now matures three years later. Extension of maturity is a sacred right, so each lender had to agree for itself, and those who did not keep the original date." },
    { h: "{co} treats lenders equally; market suspicious", b: "The pro rata amendment of {amt} drew {pct} participation. Several creditors asked counsel to look for the catch, which appears to be the business." },
    { h: "Lenders give {co} more time", b: "An extension covering {pct} of {amt} in loans closed on schedule. The remaining stub falls due on the old maturity and will be somebody's opportunity." },
    { h: "{co} clears maturity wall the old-fashioned way", b: "The company asked, and holders of {pct} said yes. The {amt} deal involved no unrestricted subsidiaries and, by all accounts, one meeting." },
  ],

  exchange_offer: [
    { h: "{co} offers to swap {amt} of bonds", b: "Holders would receive new secured notes at a discount to par. Those who decline would keep unsecured notes that rank behind all the people who did not." },
    { h: "{co} launches exchange; {pct} already signed up", b: "The offer covers {amt} of unsecured notes. Exit consents would strip the covenants from whatever is left, so holders are free to refuse in the usual sense." },
    { h: "Bondholders weigh {co} exchange", b: "The company is seeking to retire {amt} of debt for less than its face. Holders of {pct} have agreed, on the principle that the second-worst outcome has a deadline." },
    { h: "{co} exchange draws {pct} of holders", b: "The transaction trims debt and lengthens maturities on {amt} of notes. The rating agency will call it a selective default and the company a success." },
    { h: "Less, but sooner: {co} makes offer to creditors", b: "New notes worth fewer cents and more collateral will replace {amt} of old paper. An early-tender premium rewards those who do not read past page four." },
  ],

  lmt_suit: [
    { h: "Excluded lenders sue {co}", b: "The minority says the {amt} transaction breached its right to pro rata sharing. {who}, as lead lender, said the document permitted it and quoted the page." },
    { h: "{co} financing challenged in court", b: "Plaintiffs left out of the {amt} deal allege breach of contract and of the implied covenant of good faith. The defence is understood to be that there was no covenant about that." },
    { h: "Minority lenders take {co} and {who} to court", b: "The complaint asks a judge to undo {amt} of new debt. At its heart is the meaning of four words, on which nine law firms are now engaged." },
    { h: "Lender against lender at {co}", b: "Creditors subordinated by the {amt} transaction say their sacred rights were infringed. {who} replied that they were respected in full, and then worked around." },
    { h: "Suit seeks to unwind {amt} {co} deal", b: "The excluded holders say they would have participated if asked. {who} is expected to say that this was why." },
    { h: "{co} deal heads for trial", b: "A judge declined to dismiss claims over the {amt} financing. The court found the phrase 'open market' to be ambiguous, along with much of what followed." },
  ],

  lmt_upheld: [
    { h: "Court upholds {co} debt deal", b: "The judge found that the credit agreement allowed the {amt} transaction. Sophisticated parties, the opinion said, are presumed to have read the thing." },
    { h: "{who} wins ruling on {co} financing", b: "The {amt} debt keeps its priority. The excluded minority may appeal, and meanwhile ranks where it was put." },
    { h: "Judge leaves {co} lenders where they landed", b: "The court held that lien subordination was not among the sacred rights. Drafting committees across the market have booked rooms." },
    { h: "{co} deal survives challenge", b: "The ruling on {amt} of priming debt turned on the plain text. Several funds are rereading their other plain texts this evening." },
    { h: "Minority lenders lose at {co}", b: "The court called the outcome harsh and the contract clear. {who} hailed a victory for certainty." },
  ],

  lmt_unwound: [
    { h: "Court unwinds {co} debt deal", b: "The {amt} transaction breached the pro rata sharing provision, a judge ruled. Lenders who had been moved to the front of the queue have been asked to move back." },
    { h: "{who} loses priority at {co}", b: "The court held that a privately negotiated exchange was not an open market purchase. The ruling on {amt} of debt took fifty pages to say so and one paragraph to sting." },
    { h: "Excluded lenders win at {co}", b: "A judge restored their ratable share of the collateral securing {amt}. The company must now work out who is owed what, a question it had paid handsomely to have answered." },
    { h: "Priming debt at {co} struck down", b: "The majority could not amend away a right belonging to each affected lender, the court found. {who} will appeal." },
    { h: "{co} capital structure returned to sender", b: "The {amt} deal has been set aside. Holders who sold at the lows to {who} are taking the news quietly." },
  ],

  lmt_settled: [
    { h: "{co} lenders settle", b: "Excluded holders will be allowed into the {amt} facility on slightly worse terms than those who shut them out. All parties deny having been wrong." },
    { h: "Truce at {co}", b: "{who} and the minority group have resolved their suit over the {amt} transaction. The terms are confidential and were known to the loan market by three." },
    { h: "Dispute over {amt} {co} deal ends in settlement", b: "The minority may exchange into second-out loans. The trial, for which hotel rooms had been taken, has been replaced by a weekend." },
    { h: "{who} makes peace with left-out {co} creditors", b: "The agreement leaves the {amt} priming debt in place. The outsiders have become insiders and are said already to resent the remaining outsiders." },
    { h: "Holdouts at {co} bought off", b: "The lawsuit over {amt} of new debt has been withdrawn. Counsel called the outcome commercial, a term that covers most things." },
  ],

  // ----------------------------------------------------------------- CHAPTER 11

  ch11_file: [
    { h: "{co} files for Chapter 11 in {city}", b: "The petition lists funded debt of {amt}. The company said operations would continue as normal, which was among the reasons for the petition." },
    { h: "{co} seeks bankruptcy protection", b: "The automatic stay now halts collection on {amt} of debt. Creditors who had been about to act firmly have been asked to act later." },
    { h: "{co} bankrupt, with {amt} owing", b: "First-day motions to pay employees and critical vendors were heard in {city} this morning. An unusual number of vendors consider themselves critical." },
    { h: "Chapter 11 for {co}", b: "The company filed just after midnight in {city} with a restructuring support agreement covering most of its secured debt. The unsecured creditors were asleep, and are now a class." },
    { h: "{co} files, blames balance sheet", b: "A declaration from the restructuring officer traces the collapse to {amt} of borrowings, two acquisitions and a loss of confidence. The acquisitions were unanimous." },
    { h: "Judge in {city} takes charge of {co}", b: "The company sought relief with {amt} of debts and eleven days of cash. The court approved interim use of cash collateral until the first of the arguments." },
    { h: "{co} enters bankruptcy after talks fail", b: "Lenders and bondholders could not agree on how to divide {amt} of claims against rather less than that. They will continue not to agree in {city}, before a judge." },
    { h: "{co} runs out of road", b: "The company filed in {city} listing liabilities of {amt}. Shareholders were reminded that they come last, a position they had previously called upside." },
    { h: "Freefall filing by {co}", b: "The petition reached the clerk in {city} without a lender agreement, a plan or a completed cover sheet. Debts are put at {amt}." },
    { h: "{co} files prepackaged Chapter 11", b: "Creditors voted before the case began, and the company hopes to leave court within forty-five days with much of its {amt} debt converted. The judge's welcome was brisk." },
    { h: "{amt} of {co} debt frozen as company files", b: "The stay took effect on filing in {city}. Holders of default protection were the only creditors to describe the morning as satisfactory." },
    { h: "{co} goes to {city} to see a judge", b: "The company's headquarters are elsewhere, but a subsidiary formed last month was found to have deep local roots. Funded debt stands at {amt}." },
  ],

  ch11_dip: [
    { h: "Judge approves {amt} bankruptcy loan for {co}", b: "The debtor-in-possession facility from {who} primes the existing first-lien debt with its lenders' consent. Consent was easier to obtain because they are largely the same people." },
    { h: "{who} lends {co} {amt} to go bankrupt properly", b: "The financing carries superpriority status, a budget and eleven milestones. The company may miss none of them, and has already asked about the second." },
    { h: "{co} secures DIP financing", b: "Half of the {amt} facility is new money; the rest rolls up prepetition loans held by {who}. The committee has objected to the half that is not money." },
    { h: "Lifeline of {amt} for {co}", b: "The loan pays wages and suppliers while the case proceeds. A carve-out for professional fees ranks ahead of everything, and was not controversial among the professionals." },
    { h: "{who} takes the driving seat at {co}", b: "The bankruptcy loan of {amt} requires a sale or a plan within ninety days. Control, the lender's counsel explained, was too strong a word, and then listed the covenants." },
    { h: "Rival lenders fight over {co} financing", b: "{who} prevailed with {amt} after a junior group offered cheaper terms on condition of priming. The court found that adequate protection was not adequate to the task." },
  ],

  ch11_ucc: [
    { h: "Unsecured creditors' committee formed at {co}", b: "Seven members were appointed to represent {amt} of unsecured claims. Eleven law firms attended the meeting to express their admiration." },
    { h: "{co} creditors get a seat at the table", b: "The official committee includes two trade suppliers, a landlord, the bond trustee and a pension fund. It has retained counsel, at the estate's expense, and begun to disagree." },
    { h: "Committee at {co} questions lender liens", b: "Counsel for holders of {amt} in unsecured claims has until the challenge deadline to look for defects in perfection. One filing was found to be in the wrong county." },
    { h: "Unsecured creditors of {co} object", b: "The committee opposed the financing, the bidding procedures and the hearing date. It is said to be warming to the judge." },
    { h: "{co} committee to investigate earlier deals", b: "Transactions in the two years before filing will be examined as possible fraudulent transfers. The unsecured pool, at {amt}, has little else to look forward to." },
    { h: "Trade creditors organise at {co}", b: "The committee said a proposed recovery of four cents on {amt} was unacceptable. Six cents is thought to be a matter of principle." },
  ],

  ch11_bid: [
    { h: "{who} named stalking horse for {co}", b: "The {amt} bid sets the floor for a court-supervised auction. It comes with a break-up fee, in case somebody else has the misfortune to win." },
    { h: "{who} offers {amt} for {co} out of bankruptcy", b: "The buyer would take the assets free and clear of liens and leave the liabilities behind, where they will be well looked after." },
    { h: "{who} makes credit bid for {co}", b: "The lender will pay with {amt} of secured debt it already holds. Cash bidders have been invited to match this with actual cash." },
    { h: "Bidder emerges for {co}", b: "{who} has put {amt} on the table and asked for exclusivity. The debtor offered it a deadline instead." },
    { h: "Rival suitors eye {co}", b: "{who} opened at {amt}. Competing bids must be higher or otherwise better, the second of which has kept lawyers fed for decades." },
  ],

  ch11_sale363: [
    { h: "Court approves sale of {co} to {who}", b: "The {amt} transaction was approved in {city} under section 363, free and clear of liens, claims and most regrets. Closing is set for Friday." },
    { h: "{who} buys {co} assets at bankruptcy auction", b: "Bidding ran to fourteen rounds and ended at {amt}. The proceeds go first to secured lenders, and are expected to remain there." },
    { h: "{co} sold for {amt}", b: "The judge in {city} overruled nine objections and thanked the parties for their brevity, none of which was in evidence. The buyer is {who}." },
    { h: "363 sale hands {co} to {who}", b: "The order protects the winner as a good-faith purchaser for {amt}. The committee reserved its rights and collected its papers." },
    { h: "Gavel falls on {co}", b: "{who} won with {amt}. The back-up bidder is obliged to stay interested for thirty days, and is managing." },
    { h: "{co} business survives; {co} does not", b: "{who} takes the operations for {amt} and hires most of the staff. The corporate shell remains in {city} with the lawsuits." },
  ],

  ch11_plan: [
    { h: "{co} files reorganisation plan", b: "The plan would convert {amt} of debt into equity. {who}, holding most of the fulcrum security, would own most of what comes out." },
    { h: "{co} plan gives keys to {who}", b: "Secured lenders are to be paid in new notes, the fulcrum class in shares and everyone below in warrants. The warrants are struck at a price that is best thought of as decorative." },
    { h: "Creditors to vote on {co} plan", b: "The disclosure statement runs to 380 pages and concludes that the plan is in everybody's interest. {who} supports it, having written much of it." },
    { h: "{who} backs plan to shed {amt} at {co}", b: "Impaired classes have four weeks to vote. The company's valuation places the value break squarely in the class that commissioned the valuation." },
    { h: "Exit route mapped for {co}", b: "The proposal would eliminate {amt} of debt and distribute new equity to {who} and other fulcrum holders. Old shareholders receive releases, which is to say they give them." },
    { h: "Valuation fight looms over {co} plan", b: "{who} says the company is worth just enough to pay it. Junior creditors have found an expert who thinks it is worth {amt} more." },
  ],

  ch11_cramdown: [
    { h: "Judge crams down {co} plan", b: "The plan was confirmed over the objection of a dissenting class. One impaired class had accepted, as the code requires, and {who} had taken care to be in it." },
    { h: "{co} plan confirmed over creditor protest", b: "The court in {city} found it fair and equitable and free of unfair discrimination. The dissenting class found otherwise, but was not wearing the robe." },
    { h: "Cramdown at {co}", b: "Junior noteholders voted no and will receive what the plan gives them. The absolute priority rule was satisfied, since nobody beneath them gets anything either." },
    { h: "{co} secured lenders handed new paper", b: "The judge confirmed the plan with replacement notes at a rate the lenders called theoretical. {who}, as plan sponsor, called it the law." },
    { h: "Dissenters overruled at {co}", b: "After four days of valuation testimony in {city}, the court adopted a figure exactly between the experts. {who} will take control on the effective date." },
  ],

  ch11_exit: [
    { h: "{co} leaves bankruptcy", b: "The company emerged with {amt} less debt and {who} as its largest shareholder. Staff were told it was a new chapter, and asked which one." },
    { h: "{co} emerges, lighter by {amt}", b: "The plan went effective this morning. New shares, a new board and a new term loan were issued, the last of them within the hour." },
    { h: "{who} takes ownership of reorganised {co}", b: "The former creditor now holds most of the equity. It intends to manage for the long term, or until the shares are listed." },
    { h: "{co} exits Chapter 11", b: "Some {amt} of liabilities have been discharged. The professionals' final fee applications will be heard next month, in the larger courtroom." },
    { h: "Fresh start for {co}", b: "The company left court protection with a clean balance sheet and, under {who}, an appetite to do something about it." },
  ],

  ch11_liquidate: [
    { h: "{co} to be liquidated", b: "The case was converted to Chapter 7 in {city} after the financing ran out. A trustee will sell what remains against {amt} of claims." },
    { h: "No buyer for {co}", b: "The auction drew three visitors and no bids. The assets will be sold in lots to creditors' faint applause, with {amt} still owed." },
    { h: "{co} closes its doors", b: "Staff were told at noon. Secured lenders will recover part of {amt}; everyone else has been sent a claim form and a date in the distant future." },
    { h: "End of the line for {co}", b: "A judge in {city} confirmed a liquidating plan. The remaining asset of note is a lawsuit against the people who said this would work." },
    { h: "{co} auctioned by the pallet", b: "The sale of equipment began this morning. The boardroom table, around which {amt} was borrowed, went for sixty dollars to a school." },
  ],

  // --------------------------------------------------------------------- MACRO

  rate_hike: [
    { h: "Central bank raises rates to {val}", b: "Policymakers cited persistent price pressure. Borrowers with floating-rate loans cited it too, in stronger terms." },
    { h: "Rates go to {val}", b: "The increase had been signalled so thoroughly that some traders believed it had already happened. Bonds fell anyway." },
    { h: "Dearer money: policy rate now {val}", b: "The committee voted seven to two. The two were not named, but have been sent several bottles by the homebuilding industry." },
    { h: "Central bank tightens again", b: "The rate moves to {val}. The statement replaced the word 'some' with the word 'further', and a million mortgages were repriced accordingly." },
    { h: "Borrowing costs climb as rate hits {val}", b: "Officials said policy would remain restrictive for as long as necessary. Leveraged companies have begun to calculate how long that is in quarters of interest cover." },
    { h: "Policy rate lifted to {val}", b: "Bank shares rose on the prospect of wider margins and then fell on the prospect of customers." },
  ],

  rate_cut: [
    { h: "Central bank cuts rates to {val}", b: "Officials judged that the balance of risks had shifted. Equity investors judged that it had shifted towards equities." },
    { h: "Relief for borrowers as rate falls to {val}", b: "The reduction takes effect immediately for lenders and in due course for savers' tempers." },
    { h: "Cheaper money: policy rate at {val}", b: "The governor said the cut was insurance and not a sign of alarm. Markets asked what it was insurance against." },
    { h: "Rates lowered to {val}", b: "Treasurers across the country reached for the refinancing file. Investment banks had left it on their desks." },
    { h: "Central bank eases", b: "A rate of {val} will support employment and, incidentally, everything with debt on it. Homebuilders and junk bonds led the gains." },
    { h: "Policymakers blink; rate now {val}", b: "The decision was unanimous after a long discussion of the word 'transitory', which has been retired with full honours." },
  ],

  rate_hold: [
    { h: "Central bank leaves rates at {val}", b: "The committee will be guided by the data. The data have not yet indicated where they are going." },
    { h: "No change: policy rate stays at {val}", b: "The statement differed from the last one by a comma. Strategists have published eleven notes on the comma." },
    { h: "Rates on hold at {val}", b: "The governor said policy was well positioned. Pressed on what for, the governor remarked that the room was warm." },
    { h: "Policymakers wait and see", b: "The rate remains {val}. Two members would have preferred to move, though it is understood not in the same direction." },
    { h: "Central bank does nothing, carefully", b: "Holding at {val} was judged the prudent course. The announcement moved markets by more than several of the changes had." },
  ],

  recession_start: [
    { h: "Economy slips into recession", b: "Output has contracted for a second quarter. Economists were quick to confirm what hauliers have been saying since the spring." },
    { h: "Downturn made official", b: "The statistical office published the figure at half past eight. By nine, three forecasters had recalled predicting it." },
    { h: "Recession arrives", b: "Orders, hiring and confidence have fallen together. Sales of paperback thrillers, home haircutting equipment and default protection are up." },
    { h: "Growth turns negative", b: "Ministers said the fundamentals remained sound. Freight volumes, which are not briefed by ministers, fell for the fifth month." },
    { h: "Companies batten down as economy shrinks", b: "Capital budgets are being cut and credit lines drawn. Lenders report that borrowers have started returning calls on the first ring, or not at all." },
    { h: "The long expansion ends", b: "It had been expected to continue by all those whose job it was to say so. Cyclical shares had stopped listening some months ago." },
  ],

  recession_end: [
    { h: "Recession over, say statisticians", b: "Output rose last quarter for the first time in a year. The public has been informed and is waiting for evidence." },
    { h: "Economy returns to growth", b: "The recovery is modest, uneven and, according to the finance ministry, entirely the work of the finance ministry." },
    { h: "Green shoots, and this time some leaves", b: "Factory orders and freight both rose. Restructuring advisers called the news mixed." },
    { h: "Downturn ends", b: "Hiring has resumed at firms that survived and at several that were formed to buy the ones that did not." },
    { h: "Growth resumes after lean year", b: "Economists attribute the turn to cheaper money and depleted inventories. Shopkeepers attribute it to people coming in." },
  ],

  expansion: [
    { h: "Economy picks up speed", b: "Output, employment and restaurant bookings all rose. The bond market is watching the bookings." },
    { h: "Good times confirmed by data", b: "Growth beat forecasts for the third quarter running. Lenders are competing on terms, which historians of lending regard as a leading indicator." },
    { h: "Factories busy as demand strengthens", b: "Capacity is tight and delivery times are lengthening. Chief executives have begun to use the word 'transformational' about acquisitions." },
    { h: "Confidence at a ten-year high", b: "Households plan to spend more and businesses to borrow more. A small number of elderly investors have quietly moved into bills." },
    { h: "Boom, by most definitions", b: "Unemployment fell again and credit losses are negligible. One bank has disbanded its workout group, whose members have kept in touch." },
  ],

  infl_hot: [
    { h: "Inflation rises to {val}", b: "The figure was above every forecast. Economists said the core measure, which excludes items people buy, was more encouraging." },
    { h: "Prices up {val} on the year", b: "Food, fuel and rent led the increase. Bond yields jumped and the central bank was observed to sit up straighter." },
    { h: "Hot inflation number unsettles markets", b: "The annual rate reached {val}. Traders now expect higher rates sooner, having last week expected lower rates eventually." },
    { h: "Cost of living climbs again", b: "At {val}, inflation is running ahead of wages. Supermarkets report that customers have started reading the shelf labels aloud." },
    { h: "Inflation at {val} dashes hopes of easier money", b: "Gold rose, bonds fell and the statistical office asked to be left out of it." },
  ],

  infl_cool: [
    { h: "Inflation eases to {val}", b: "The reading was lower than expected. Officials welcomed it and warned against welcoming it." },
    { h: "Price pressures fade", b: "The annual rate fell to {val} on cheaper goods and softer rents. Bonds rallied before the release had finished downloading." },
    { h: "Softer inflation lifts markets", b: "At {val}, the figure strengthens the case for lower rates. Consumers said they had not noticed, as prices are still going up, only with better manners." },
    { h: "Inflation slows to {val}", b: "Statisticians credited energy, base effects and a revision to the treatment of second-hand furniture." },
    { h: "Cooler prices give policymakers room", b: "Inflation of {val} was the lowest in some time. The central bank said one month was not a trend, as it does for months it likes." },
  ],

  crash: [
    { h: "Shares plunge {val} in worst day for years", b: "Selling began at the open and did not pause for lunch. Margin desks made more calls than they had staff to dial." },
    { h: "Market falls {val}", b: "Trading was halted twice to allow investors to reflect. They reflected, and resumed selling." },
    { h: "Rout wipes {val} from share prices", b: "Every sector fell. The best performer of the day was a company that had been suspended since Tuesday." },
    { h: "Panic on the exchange", b: "The index lost {val} on record volume. Long-term investors reminded each other of the long term, at intervals of about four minutes." },
    { h: "A bad day, by {val}", b: "Portfolio insurance worked as it usually does, by selling into the fall. Several well-known optimists were unavailable for comment." },
    { h: "Prices give way", b: "Shares closed lower by {val}. Correlations went to one, and diversification was found to have been a fair-weather arrangement." },
  ],

  rally: [
    { h: "Shares surge {val}", b: "Buyers returned in force. Nobody could identify the cause, and by the close nobody was still asking." },
    { h: "Market leaps {val} as sellers run out", b: "Short covering accounted for much of the advance. The rest came from people who had sold at the bottom and wished to be there for the top." },
    { h: "Relief rally adds {val}", b: "The gains were led by the most indebted companies, as gains of this kind often are. Quality lagged and was told to be patient." },
    { h: "Index gains {val} in broad advance", b: "Rising shares outnumbered falling ones by nine to one. Strategists have raised their year-end targets to today's close." },
    { h: "Bulls back in charge", b: "The market finished up {val}, its best session in months. Champagne was mentioned in two dealing rooms and ordered in one." },
  ],

  vix_spike: [
    { h: "Volatility index jumps to {val}", b: "Demand for downside protection was heavy. It is cheaper to buy an umbrella before the rain, a point put on sale again this morning at three times the price." },
    { h: "Fear gauge at {val}", b: "Option premiums doubled in two sessions. Funds that had sold volatility for steady income have been introduced to the other kind." },
    { h: "Options market braces", b: "Implied volatility reached {val}. Dealers widened their quotes until several of them stopped being quotes." },
    { h: "Price of insurance soars", b: "The volatility index hit {val}. Investors who bought puts last month are being very quiet about it, and will not be for long." },
    { h: "Nerves show as volatility climbs to {val}", b: "Hedging flows pushed the market about in the final hour. One market maker reported two-way business, having been wrong in both." },
  ],

  credit_crunch: [
    { h: "Credit markets seize up", b: "High-yield spreads widened to {val}. New issues have been postponed until conditions improve or the issuers stop needing the money." },
    { h: "Junk spreads blow out to {val}", b: "Lenders have rediscovered covenants. Companies with maturities inside two years have rediscovered their lenders." },
    { h: "Banks pull back as spreads reach {val}", b: "Committed buyout loans are stuck on bank balance sheets at prices nobody wishes to say aloud. Three underwriters have invoked the clause about conditions." },
    { h: "Refinancing window shuts", b: "With high-yield spreads at {val}, only borrowers who do not need credit can get it. This was always true, but is now also policy." },
    { h: "Liquidity dries up in corporate bonds", b: "Spreads of {val} have brought trading close to a halt. Dealers are happy to make a price for anyone who agrees not to use it." },
  ],

  credit_thaw: [
    { h: "Credit markets reopen", b: "High-yield spreads narrowed to {val} and four borrowers rushed through the door. The first of them was also the last to be refused." },
    { h: "Spreads tighten to {val} as nerves settle", b: "Investors with cash to deploy have become less particular about where. Covenants are expected to thin out by the summer." },
    { h: "Lenders lend again", b: "The new-issue calendar is full for the first time in months. At spreads of {val}, treasurers said, it would be rude not to." },
    { h: "Bond buyers return", b: "Inflows pushed high-yield spreads down to {val}. Memories of the crunch are being marked to market." },
    { h: "Thaw in credit lifts weaker borrowers", b: "Spreads at {val} have brought refinancing back within reach. Restructuring advisers have booked their holidays." },
  ],

  // --------------------------------------------------------------- COMMODITIES

  cmd_spike: [
    { h: "{cmd} up {pct} to {px}", b: "Buyers scrambled for prompt delivery. Producers said they shared consumers' concern and would be thinking of them." },
    { h: "Supply fears push {cmd} to {px}", b: "The rise of {pct} caught hedgers short and speculators, for once, long. Inventories are said to be lower than reported and were reported to be low." },
    { h: "{cmd} jumps {pct}", b: "The market reached {px} on reports of disruption at a major producer. The producer has denied the disruption and declined to describe the queue." },
    { h: "Squeeze on in {cmd}", b: "Prices rose {pct} as short sellers bought back what they had borrowed. The front-month contract touched {px}, and the front month is where the fun is." },
    { h: "{cmd} hits {px} as stocks run down", b: "Warehouse figures fell for the ninth week. Industrial buyers who chose not to hedge are explaining the choice to their boards." },
    { h: "{cmd} buyers face bill higher by {pct}", b: "At {px}, manufacturers will have to raise prices or lower expectations. Most will begin with a surcharge and a sympathetic letter." },
    { h: "Speculators pile into {cmd}", b: "Open interest rose with the price, now {px}. A gain of {pct} has produced a number of experts in the subject." },
    { h: "{cmd} at {px} and nobody selling", b: "Holders of physical stock are in no hurry after a rise of {pct}. Storage tanks, sheds and silos are being admired by their owners." },
    { h: "{cmd} market tightens", b: "Prices gained {pct}. Consumers want to know when supply will respond, and producers have replied that it will do so once they have enjoyed this." },
    { h: "{cmd} futures limit out", b: "The contract settled at {px}, up {pct}. The exchange raised margins, which had the usual effect on those who had not kept any." },
    { h: "Run on {cmd} continues", b: "A further {pct} took the price to {px}. Analysts say it is justified by fundamentals, and will say so again on the way down." },
  ],

  cmd_crash: [
    { h: "{cmd} tumbles {pct} to {px}", b: "The market had been priced for scarcity and was delivered a shipment. Producers have called for calm and for subsidies." },
    { h: "Glut sinks {cmd}", b: "Prices fell {pct}. New supply encouraged by last year's prices has arrived to enjoy this year's." },
    { h: "{cmd} slides to {px}", b: "Demand weakened as stocks built up. High-cost producers now lose money on every unit and are considering volume." },
    { h: "Bottom falls out of {cmd}", b: "A drop of {pct} left the contract at {px}. Several funds with a structural view have closed the view and one has closed the fund." },
    { h: "{cmd} down {pct} as speculators leave", b: "The exit proved narrower than the entrance. Industrial buyers locked in {px} and went home early." },
    { h: "Producers wince as {cmd} hits {px}", b: "Hedged operators were seen smiling. The unhedged said they had preferred to give shareholders full exposure to the price, and now have." },
  ],

  cmd_weather: [
    { h: "Weather lifts {cmd} by {pct}", b: "Forecasters see no improvement for ten days. Traders who last week could not find the producing region on a map are now discussing its rainfall." },
    { h: "{cmd} climbs to {px} on forecasts", b: "Two weather services disagree about next week. The market has decided to believe the worse one, which charges more." },
    { h: "Bad skies, good prices for {cmd}", b: "The contract added {pct} as conditions threatened supply. Meteorologists are being returned calls they never made." },
    { h: "{cmd} at {px} with storms in the way", b: "Shipments are delayed and loading has stopped at two ports. Insurance adjusters have packed boots." },
    { h: "Season turns against {cmd} supply", b: "Prices rose {pct}. Growers, drillers and hauliers are united in saying that they have never seen anything like it, as they were last year." },
  ],

  cmd_corner: [
    { h: "Someone owns a great deal of {cmd}", b: "One unnamed buyer is thought to control most of the deliverable supply. Prices rose {pct} to {px}, and shorts are trying to find out whom to be polite to." },
    { h: "Exchange inquires into {cmd} position", b: "Officials have asked a large holder to explain its intentions. The price stands at {px}, which explains them." },
    { h: "{cmd} corner suspected as price reaches {px}", b: "Warehouse receipts have been leaving the market faster than the goods. The exchange is considering a change to the rules, which has ended more corners than arithmetic." },
    { h: "Shorts trapped in {cmd}", b: "A gain of {pct} left sellers unable to find anything to deliver. One is reported to have looked in a museum." },
    { h: "{cmd} up {pct} in curious circumstances", b: "Prompt contracts now cost far more than those for later delivery. A single account is receiving all of it and renting sheds." },
  ],

  geo_shock: [
    { h: "Border tensions send {cmd} higher", b: "Diplomats met for nine hours and issued a statement on the importance of meeting. Shipping insurers have issued something more specific." },
    { h: "Shipping lane closed; {cmd} traders scramble", b: "Vessels are taking the long way round. The canal authority expects normal service once it has been agreed whose canal it is." },
    { h: "Coup in producing nation rattles {cmd} market", b: "The new government has promised stability and the honouring of contracts, subject to a reading of the contracts." },
    { h: "Export ban hits {cmd} supply", b: "The measure is temporary and has been renewed. Trading partners expressed regret, and then drew up lists." },
    { h: "Sanctions widen to include {cmd}", b: "Officials said the rules were clear. Compliance departments have asked which ones, and hired six hundred people." },
    { h: "Pipeline blast unsettles {cmd} market", b: "Three governments have denied responsibility and a fourth has denied that there is a pipeline. Defence shares rose." },
  ],

  // ---------------------------------------------------------------- REGULATORS

  sec_probe: [
    { h: "Regulators examine trading in {co}", b: "The Commission has requested records from {who} concerning profits of about {amt}. It would like to understand the timing, which was excellent." },
    { h: "{who} receives letter from the Commission", b: "Investigators are looking at purchases of {co} ahead of an announcement. The recipient said the trades were based on public information and a strong feeling." },
    { h: "Inquiry opened into {co} share dealing", b: "Staff are interested in {amt} of gains attributed to {who}. Telephone records have been requested, along with an explanation of the word 'cousin'." },
    { h: "Commission takes an interest in {who}", b: "The informal inquiry concerns {co}. An informal inquiry is conducted in the same way as a formal one, but without the letterhead." },
    { h: "Well-timed {co} trades draw attention", b: "Positions worth {amt} were opened two days before the news. {who} is co-operating and has bought a new shredder, the latter for unrelated reasons." },
  ],

  sec_charge: [
    { h: "Commission charges {who} over {co} trades", b: "The complaint alleges illegal gains of {amt}. It quotes messages between the parties, in which they agree not to put anything in messages." },
    { h: "{who} accused of insider dealing", b: "Regulators seek the return of {amt} made in {co} shares, plus penalties. Counsel called the case circumstantial, and it does contain a remarkable number of circumstances." },
    { h: "Charges filed in {co} trading case", b: "The Commission says {who} traded on information that was both material and not public. The defence will contest the second adjective." },
    { h: "{who} faces {amt} penalty", b: "Officials allege a scheme involving {co}, two brokers and a dentist. The dentist is said to have co-operated early." },
    { h: "Regulators move against {who}", b: "The civil complaint over {co} was filed this morning. Prosecutors have asked for a copy, which is not usually a compliment." },
  ],

  sec_clear: [
    { h: "Commission closes file on {who}", b: "No action will be taken over trading in {co}. The letter stressed that this was not an exoneration, and was in a frame by three o'clock." },
    { h: "{who} cleared in {co} inquiry", b: "Regulators could not establish that the {amt} of profit was anything other than luck. Friends said they had always suspected luck." },
    { h: "Inquiry into {co} trading ends without charges", b: "{who} thanked supporters and counsel. The bill for the second group will be paid in instalments." },
    { h: "No case to answer, regulators tell {who}", b: "The eighteen-month review of {co} dealings produced four boxes and no recommendation." },
    { h: "{who} off the hook", b: "The Commission will not proceed over {amt} of gains in {co}. The investor said the system worked, and did not say how." },
  ],

  margin_call: [
    { h: "{who} hit with {amt} margin call", b: "The broker asked for funds by noon. Lenders of this kind are flexible about most things, but noon is not one of them." },
    { h: "Forced selling traced to {who}", b: "Positions were liquidated to meet a call for {amt}. The sales began with the best holdings, as nobody bid for the others." },
    { h: "Broker rings {who} about {amt}", b: "The account had fallen below its maintenance requirement. The conversation is believed to have lasted under a minute." },
    { h: "{who} scrambles for cash", b: "A margin deficiency of {amt} must be met today. Art dealers and yacht brokers report enquiries of a practical nature." },
    { h: "Leverage works both ways, {who} finds", b: "The lender has demanded {amt}. Investors had been told the strategy was market neutral, and the market has not remained so." },
  ],

  insider_tip: [
    { h: "Word reaches the desk about {co}", b: "The source is well placed, a little drunk and entirely sure. Using the information would be profitable and is also an offence." },
    { h: "A note about {co}, unsigned", b: "It arrived in a plain envelope with a date circled. Counsel recommends not having opened it." },
    { h: "Someone at {co} has been talking", b: "The talk concerns an announcement that has not been made. It was passed on at a school concert, during the quiet part." },
    { h: "Overheard at lunch: {co}", b: "Two advisers discussed a transaction at the next table, by its code name and then, helpfully, by its real one. The Commission also eats lunch." },
    { h: "{co}: you did not hear it here", b: "A friend of a friend at the printers has seen the proofs. The proofs are said to be interesting and the friend to be nervous." },
    { h: "Private view on {co} doing the rounds", b: "The caller asked for nothing in return, which is a price that tends to be revised. Anyone trading on it should first consider how it would sound read aloud in court." },
  ],

  // -------------------------------------------------------------- DAILY MARKET

  market_up: [
    { h: "Shares rise {val}", b: "Gains were spread across most sectors. Traders cited optimism, which is what they call it when they are long." },
    { h: "Market adds {val} in steady trade", b: "Buyers had the better of a quiet session. Cyclical stocks led, and utilities observed." },
    { h: "Stocks firm by {val}", b: "The advance was attributed to earnings, bonds and the absence of anything else. Volume was average." },
    { h: "Index closes up {val}", b: "A late push took prices to the day's high. The closing auction contained one very large order and many small ones hoping to be it." },
    { h: "Another good day, worth {val}", b: "Investors bought what went up yesterday. It went up." },
    { h: "Shares extend gains, up {val}", b: "The market climbed what commentators call a wall of worry, though most of the worry had taken the day off." },
  ],

  market_down: [
    { h: "Shares slip {val}", b: "Prices drifted lower from mid-morning. Analysts blamed profit-taking, a diagnosis that has never been known to alarm anyone." },
    { h: "Market loses {val}", b: "Sellers outnumbered buyers by the only measure that counts. Defensive stocks fell by less and expected thanks." },
    { h: "Stocks ease {val} as buyers hesitate", b: "The session lacked a theme until the close, when it acquired this one." },
    { h: "Index ends down {val}", b: "Banks and retailers led the decline. A rally at two o'clock was withdrawn at a quarter past." },
    { h: "Red ink, {val} of it", b: "The fall was orderly. Dealers said there was no panic, and several of them said it more than once." },
    { h: "Shares retreat {val}", b: "Bond yields rose and equities took the hint. Strategists said the pullback was healthy, as they do of other people's exercise." },
  ],

  market_flat: [
    { h: "Shares little changed", b: "The index moved {val} and seemed to regret it. Volume was light and conversation lighter." },
    { h: "Market goes nowhere, slowly", b: "A change of {val} concealed some movement underneath, though not much, and not for long." },
    { h: "Quiet session ends where it began", b: "The market shifted {val}. Three analysts called it consolidation; the remainder had left." },
    { h: "Stocks mark time", b: "Investors awaited data due on Thursday. The {val} move was within the margin of anyone caring." },
    { h: "Index moves {val}; tape naps", b: "Turnover was the lowest of the month. One specialist completed a jigsaw of a lighthouse." },
    { h: "Nothing to report from the exchange", b: "Prices moved {val}. This newspaper is contractually obliged to say more, and has now done so." },
  ],

  // ------------------------------------------------------------------- FILLER

  filler: [
    { h: "Conference on brevity enters third day", b: "Organisers of the national forum on concise corporate communication said the closing remarks had been extended to accommodate a second keynote." },
    { h: "Consultants recommend fewer consultants", b: "The 240-page report, prepared by a team of thirty over nine months, proposes a further study to determine how many." },
    { h: "Man reads entire credit agreement", b: "A junior associate finished the document on Sunday and found that section 7.04(xii) refers to a section 7.04(xiii), which does not exist. He has been told to keep this to himself." },
    { h: "Economists revise forecast for last year", b: "The panel now expects last year to have been somewhat better than it was. The estimate for the year before is unchanged at two decimal places." },
    { h: "Bank closes branch, opens museum of branch", b: "Visitors to the former premises in Lower Brindle can see a counter, a pen on a chain and, by appointment, a manager." },
    { h: "Town of Port Ansel sells its bridge, rents it back", b: "The transaction released funds to repair the bridge. The new owner has declined to allow repairs." },
    { h: "Pension fund moves into timber", b: "Trustees said trees were uncorrelated with equities. The portfolio grew four per cent last year, by the usual method." },
    { h: "Survey finds executives overwhelmingly above average", b: "Of six hundred chief executives polled, 91 per cent rated their own performance as better than most. The rest did not have time to respond." },
    { h: "Spreadsheet error discovered after eleven years", b: "A regional distributor found that a column had been summing the dates. Profits will be restated to a more recent century." },
    { h: "Working lunch acquitted of working", b: "A study of two hundred firms found that no decision had ever been taken over a sandwich, although several had been regretted there." },
    { h: "Auditors sign off on year-end party", b: "The accounts were found to give a true and fair view, with one emphasis of matter concerning the fountain." },
    { h: "Trade body for trade bodies elects president", b: "The association of association executives chose its deputy vice-president by acclamation. Its members' members were not consulted." },
    { h: "Short seller changes mind, name", b: "The author of last month's critical research on a mattress company has withdrawn it and moved to an undisclosed coast." },
    { h: "New index tracks companies left out of indices", b: "The product was launched on Monday. Its constituents were removed on Tuesday, having joined an index." },
    { h: "Office chair named most productive asset", b: "The furniture lessor's annual ranking put the photocopier second and the regional director, for the sixth year, outside the first hundred." },
    { h: "Hedge fund closes to new investors, also to old ones", b: "The manager cited a lack of opportunities. Clients cited a lack of statements." },
    { h: "Government sells thirty-year bond to buyers aged seventy", b: "Demand was firm at the auction. Officials said duration was a matter for the individual." },
    { h: "Merger of accountants delayed by accounting", b: "The two firms have agreed on a name, a logo and a date. They cannot agree on what either of them earned." },
    { h: "Lighthouse keeper outperforms strategists again", b: "The keeper at Cape Dunmore, who picks shares by the colour of passing ships, has beaten the professional panel for a fourth year. He attributes it to low turnover." },
    { h: "Lawyers bill for time spent preparing bill", b: "The invoice contained an entry for reviewing itself. The client has asked for a breakdown and been warned what that would cost." },
    { h: "Airport lounge declares itself full of leaders", b: "Management has introduced a second lounge, for people who find the first too crowded, and is planning a third." },
    { h: "Rare share certificate sells for more than the company", b: "The engraved 1904 document from a defunct tramway fetched nine thousand dollars. The tramway itself had been sold for scrap at six." },
    { h: "Village bank run ends amicably", b: "Forty depositors in Wexcombe queued on Friday to withdraw their savings. The manager made tea, and most redeposited after learning that it was the queue for the post office." },
    { h: "Actuary retires on precisely the expected date", b: "Colleagues presented him with a clock. He thanked them and told them, without being asked, how long it would run." },
    { h: "Quarterly outlook rated 'cloudy' by own authors", b: "The research department gave its forecast a confidence level of 'moderate', having first been advised that 'low' was not among the options." },
    { h: "Vineyard investors asked to accept wine", b: "The fund has suspended cash redemptions. Holders will receive the underlying asset, which the manager describes as young." },
    { h: "Chess club sues over hostile bid for clubhouse", b: "The members say the developer's approach was irregular. The developer says he moved in an L-shape, which is allowed." },
    { h: "Treasury to simplify tax form", b: "The new version replaces nine pages with a single page and an eight-page guide to the page." },
    { h: "Robot analyst issues first 'hold'", b: "The system was trained on thirty years of brokerage research and has requested a meeting with management." },
    { h: "Ferry company floats", b: "The offering was fully subscribed. A second vessel, bought with the proceeds, is expected to do the same." },
    { h: "Man who called last crash calls again", b: "The forecaster has predicted fourteen of the past two downturns. His newsletter now comes with a loyalty card." },
    { h: "Committee to reduce committees postpones meeting", b: "A quorum could not be reached because most members were at other committees. A subcommittee will look into it." },
    { h: "Umbrella maker reports excellent spring", b: "Directors thanked the climate, and warned shareholders that the company remained exposed to sunshine." },
    { h: "Private equity firm acquires lemonade stand", b: "The founder, aged nine, will stay on for a transition period. The jug has been sold and leased back." },
    { h: "Insurer declines to insure own building", b: "The underwriter, given the address without the name, described the risk as unattractive and the wiring as historic." },
    { h: "Statue of financier unveiled, partly paid", b: "The bronze shows the late Mr Aldous Brackwater pointing at the horizon. The horizon has asked the trustees when the balance will be settled." },
    { h: "Unclaimed dividends reach record", b: "Registrars are holding cheques for some four hundred thousand shareholders. They ask that anyone called Smith come forward in an orderly manner." },
    { h: "Goat appointed to dairy board", b: "The co-operative said the appointment was symbolic. Its attendance record is already the second best." },
    { h: "Free cash flow found to be neither", b: "An academic paper re-examined the measure as reported by three hundred companies and concluded that the remaining word was mostly accurate." },
    { h: "Branch manager retires after forty years and one loan", b: "Mr Edwin Stallworthy lent four thousand dollars to a baker in his first week. It was repaid, and he saw no reason to tempt fate." },
    { h: "Town crier replaced by app, app replaced by crier", b: "The council of Nether Alding said the software had been cheaper but could not be heard over the market." },
    { h: "Bond trustee marks centenary of being ignored", b: "The institution celebrated with a notice to all holders. Four have acknowledged it." },
    { h: "Startup pivots to profitability", b: "The founders described it as a bold experiment. Two early investors resigned from the board, saying it was not what they had signed up for." },
    { h: "Escalator at exchange stuck going down", b: "Engineers have been summoned. Members using the stairs reported that these also go down, depending on where one starts." },
    { h: "Regulator publishes guidance on guidance", b: "The document explains how to read earlier documents. A consultation on whether it is clear will run until autumn." },
    { h: "Golf handicap found to predict writedowns", b: "Researchers compared the scorecards of 180 chief executives with subsequent impairments. The relationship was strongest among those who had improved." },
    { h: "Clock at commodity exchange runs four minutes fast", b: "It has done so since 1961. Members voted against repair on the grounds that everyone had priced it in." },
    { h: "Library reclassifies prospectus as fiction", b: "The decision affects a single flotation and was taken by a volunteer on Saturdays. The issuer's counsel has asked to see her card." },
    { h: "Hotel group introduces fee for fees", b: "Guests will pay a small administration charge towards the cost of itemising the others. The group calls this transparency." },
    { h: "Fisherman's portfolio entirely in fish", b: "Advisers in Skerrow have urged him to diversify. He has agreed to look into crab." },
    { h: "Motivational speaker laid off with standard letter", b: "He is said to have taken it well and to have asked whether the letter could be used in a slide." },
    { h: "Zoo refinances penguins", b: "The enclosure was pledged against a five-year loan. The birds rank behind the lender and ahead of the gift shop." },
    { h: "Chairman's memoir to be published in instalments", b: "The second volume covers the restatement. The third will cover corrections to the second." },
    { h: "National debt counter overflows", b: "The illuminated sign in the capital ran out of digits on Wednesday night. Officials have ordered a wider one on deferred terms." },
    { h: "Parrot at brokerage repeats 'buy'", b: "Compliance staff at the firm in Upper Sedge have asked that it add the standard disclosure. It is learning, though it speaks too quickly to be understood." },
    { h: "Undertaker reports steady demand", b: "The family firm said volumes were in line. It does not give guidance, out of tact." },
    { h: "Annual meeting attended by one shareholder", b: "Mrs Winifred Orr, who owns eleven shares, asked nineteen questions and had two portions of the cake. All resolutions passed." },
    { h: "Gold bar found behind filing cabinet", b: "The vault company said its records had always balanced and that it would now be looking into why." },
    { h: "Team-building weekend ends in demerger", b: "The two divisions were asked to construct a raft. Each has retained its half." },
    { h: "Sun rises; futures had implied it", b: "The event occurred at 6.12am, in line with consensus. Volumes were thin and the reaction was orderly." },
  ],
};

// ---------------------------------------------------------------------------
// What the engine must pass for each key. Every token used by any variant of a
// key is listed here, and nothing is listed that no variant uses.
//
// Meanings that are not obvious from the name:
//   earnings_*        pct = size of the beat or miss against consensus; val = EPS ("$1.12", "-$0.40")
//   guidance_*        pct = size of the change to the outlook
//   div_*             pct = size of the change; val = new ANNUAL dividend per share ("$1.28")
//   debt_issue, refi  val = all-in yield or rate ("8.3%"); amt = principal
//   upgrade, downgrade, fallen_angel   CREDIT rating actions; val = new rating ("BB-")
//   ceo_out / ceo_in  ceo = the person leaving / the person arriving
//   strike_end        pct = pay rise
//   trial_*, takeover_rumor   pct = share-price move
//   tender_*          who = bidder, co = target, px = offer per share, pct = premium, amt = total value
//   merger_*          who = acquirer, tgt = target, amt = deal value, px = price per share, pct = premium
//   antitrust_*       who = acquirer, tgt = target
//   pill              who = the raider, pct = trigger threshold
//   white_knight      who = the friendly bidder
//   greenmail         who = the raider, px = repurchase price, amt = total paid
//   proxy_start       pct = dissident's holding; proxy_win / proxy_loss: pct = dissident's share of the vote
//   spinoff           amt = value of the unit
//   covenant_breach   val = leverage multiple ("7.4x"); amt = facility size
//   missed_coupon     amt = total debt outstanding
//   LMT keys          who = lead fund; pct = share of lenders participating; ip = the asset moved.
//                     ip is passed bare, with no article ("Sawtooth core acreage").
//                     amt = NEW MONEY in uptier, dropdown, doubledip, pariplus, lmt_suit, lmt_upheld,
//                     lmt_unwound, lmt_settled; amt = EXISTING DEBT concerned in lmt_rumor,
//                     coop_signed, ae_prorata, exchange_offer
//   ch11_file, ch11_liquidate   amt = debt owed
//   ch11_dip          who = DIP lender, amt = facility size
//   ch11_ucc          amt = unsecured claims
//   ch11_bid, ch11_sale363      who = bidder or buyer, amt = price
//   ch11_plan, ch11_exit        who = main fulcrum holder / new owner, amt = debt eliminated
//   ch11_cramdown     who = plan sponsor
//   rate_*            val = the new policy rate ("4.25%"); infl_* val = annual inflation rate
//   crash, rally, market_*      val = index move, unsigned ("1.8%")
//   vix_spike         val = volatility index level ("41.2")
//   credit_*          val = high-yield spread ("870 bps")
//   cmd_*             pct = price move, px = new price
//   sec_*             amt = the profit in question (or penalty)
//   margin_call       who = the borrower, amt = the call
// ---------------------------------------------------------------------------

export const TOKENS = {
  earnings_beat:   ["co", "t", "ceo", "pct", "val"],
  earnings_miss:   ["co", "t", "ceo", "pct", "val"],
  earnings_inline: ["co", "t", "ceo", "val"],
  guidance_up:     ["co", "ceo", "pct"],
  guidance_down:   ["co", "ceo", "pct"],
  div_raise:       ["co", "pct", "val"],
  div_cut:         ["co", "pct", "val"],
  div_init:        ["co", "val"],
  buyback:         ["co", "amt"],
  offering:        ["co", "amt", "px"],
  debt_issue:      ["co", "amt", "val"],
  refi:            ["co", "amt", "val"],
  upgrade:         ["co", "val"],
  downgrade:       ["co", "val"],
  fallen_angel:    ["co", "val"],
  ceo_out:         ["co", "ceo"],
  ceo_in:          ["co", "ceo"],
  recall:          ["co", "amt"],
  breakthrough:    ["co", "ind"],
  trial_fail:      ["co", "pct"],
  trial_win:       ["co", "pct"],
  strike:          ["co", "city"],
  strike_end:      ["co", "pct"],
  fraud:           ["co", "ceo", "amt"],
  lawsuit:         ["co", "amt"],
  lawsuit_win:     ["co", "amt"],
  lawsuit_loss:    ["co", "amt"],
  hack:            ["co", "amt"],
  contract_win:    ["co", "amt"],
  plant_fire:      ["co", "amt", "city"],
  takeover_rumor:  ["co", "t", "px", "pct"],
  stake_13d:       ["co", "who", "pct"],
  stake_exit:      ["co", "who", "pct"],
  tender_launch:   ["co", "who", "amt", "px", "pct"],
  tender_raise:    ["co", "who", "amt", "px", "pct"],
  tender_success:  ["co", "who", "amt", "px", "pct"],
  tender_fail:     ["co", "who", "amt", "px", "pct"],
  merger_announce: ["who", "tgt", "amt", "px", "pct"],
  merger_close:    ["who", "tgt", "amt"],
  merger_break:    ["who", "tgt", "amt"],
  antitrust_probe: ["who", "tgt"],
  antitrust_block: ["who", "tgt"],
  antitrust_clear: ["who", "tgt"],
  pill:            ["co", "who", "pct"],
  white_knight:    ["co", "who", "amt", "px"],
  greenmail:       ["co", "who", "amt", "px"],
  proxy_start:     ["co", "who", "ceo", "pct"],
  proxy_win:       ["co", "who", "ceo", "pct"],
  proxy_loss:      ["co", "who", "ceo", "pct"],
  lbo:             ["co", "who", "amt", "px"],
  spinoff:         ["co", "ceo", "amt"],
  asset_sale:      ["co", "who", "amt"],
  ipo:             ["co", "t", "amt", "px", "ind"],
  going_private:   ["co", "who", "amt", "px"],
  liquidation:     ["co", "amt", "px"],
  covenant_breach: ["co", "amt", "val"],
  waiver:          ["co", "amt"],
  missed_coupon:   ["co", "amt"],
  lmt_rumor:       ["co", "who", "amt"],
  coop_signed:     ["co", "who", "amt", "pct"],
  uptier:          ["co", "who", "amt", "pct"],
  dropdown:        ["co", "who", "amt", "ip"],
  doubledip:       ["co", "who", "amt"],
  pariplus:        ["co", "who", "amt", "ip"],
  ae_prorata:      ["co", "amt", "pct"],
  exchange_offer:  ["co", "amt", "pct"],
  lmt_suit:        ["co", "who", "amt"],
  lmt_upheld:      ["co", "who", "amt"],
  lmt_unwound:     ["co", "who", "amt"],
  lmt_settled:     ["co", "who", "amt"],
  ch11_file:       ["co", "amt", "city"],
  ch11_dip:        ["co", "who", "amt"],
  ch11_ucc:        ["co", "amt"],
  ch11_bid:        ["co", "who", "amt"],
  ch11_sale363:    ["co", "who", "amt", "city"],
  ch11_plan:       ["co", "who", "amt"],
  ch11_cramdown:   ["co", "who", "city"],
  ch11_exit:       ["co", "who", "amt"],
  ch11_liquidate:  ["co", "amt", "city"],
  rate_hike:       ["val"],
  rate_cut:        ["val"],
  rate_hold:       ["val"],
  recession_start: [],
  recession_end:   [],
  expansion:       [],
  infl_hot:        ["val"],
  infl_cool:       ["val"],
  crash:           ["val"],
  rally:           ["val"],
  vix_spike:       ["val"],
  credit_crunch:   ["val"],
  credit_thaw:     ["val"],
  cmd_spike:       ["px", "pct", "cmd"],
  cmd_crash:       ["px", "pct", "cmd"],
  cmd_weather:     ["px", "pct", "cmd"],
  cmd_corner:      ["px", "pct", "cmd"],
  geo_shock:       ["cmd"],
  sec_probe:       ["co", "who", "amt"],
  sec_charge:      ["co", "who", "amt"],
  sec_clear:       ["co", "who", "amt"],
  margin_call:     ["who", "amt"],
  insider_tip:     ["co"],
  market_up:       ["val"],
  market_down:     ["val"],
  market_flat:     ["val"],
  filler:          [],
};

// ---------------------------------------------------------------------------
// The paper. classifieds and corrections are arrays of plain strings.
// ---------------------------------------------------------------------------

export const PAPER = {
  name: "The Pink Sheet",

  mottos: [
    "Established before the last one",
    "Read by those who ought to have known",
    "Accurate to within one edition",
    "Independent since the advertisers left",
    "Past headlines are no guide to future headlines",
    "A creditor of record in every city",
    "Without fear, favour or a comment from the company",
    "Printed daily, regretted quarterly",
  ],

  sections: [
    "Front Page",
    "Companies & Markets",
    "Mergers & Sieges",
    "Credit & Restructuring",
    "Commodities & Weather",
    "The Economy",
    "Law Courts",
    "People & Severance",
    "Opinion",
    "Corrections",
    "Classifieds",
    "Obituaries",
  ],

  op_eds: [
    { h: "In defence of the covenant", by: "Dorothea Quillam, credit columnist",
      b: "A covenant is a smoke alarm. It is irritating, it goes off when somebody is only making toast, and the modern fashion is to take out the battery at closing. I have now attended four fires at which the borrower assured me that the silence had been negotiated." },
    { h: "Why I still read the footnotes", by: "Basil Thornwick, retired auditor",
      b: "The front half of an annual report is written by people who wish to be admired and the back half by people who wish not to be sued. I begin at the back. In thirty-one years I have never once been lied to by a footnote, although several have cleared their throats at me." },
    { h: "Cash is unfashionable, and I am wearing it", by: "Ines Farrow-Quill, private investor",
      b: "My adviser tells me that idle cash is a drag on performance. He told me this last spring, by telephone, and again last month, from a smaller office. I hold bills to maturity and sleep on my left side." },
    { h: "Leverage is a seasoning", by: "Marguerite Oake, former treasurer",
      b: "A little debt brings out the flavour of a business. The mistake is to reason that since a pinch improved the soup, the soup might be dispensed with. I have seen balance sheets one could have used to grit a road." },
    { h: "This board has my full confidence", by: "Sir Lionel Grathe, chairman, various",
      b: "Critics ask how one man can sit on eleven boards. The answer is that I am seated for all of them. Oversight demands distance, and I am seldom nearer than an hour by air." },
    { h: "Against synergy", by: "Tobias Wrenfield, professor of accounting",
      b: "In the merger documents of the past twenty years I count eighty billion of promised synergies. In the subsequent accounts I can find about nine. The remainder has presumably been reinvested in the next set of merger documents." },
    { h: "A shorter conference call", by: "The editors",
      b: "We propose a limit of twenty minutes. The operator would read the number, the chief executive would say whether it was good, and an analyst chosen by lot would ask why. Anyone congratulating management on a great quarter would be disconnected and invoiced." },
    { h: "Bring back the paper certificate", by: "Horace Vellacott, engraver",
      b: "A share used to be something one could frame, burn or find in an attic. It bore a goddess, a locomotive and a border no forger could follow. Now it is an entry in somebody else's computer, and people wonder why nobody becomes attached to a company." },
    { h: "What my father's hardware shop taught me about duration", by: "Constance Abelard, bond manager",
      b: "He bought nails on ninety days and sold them on thirty, and never heard of a yield curve. The year he bought a warehouse on overnight money we ate a great deal of soup. Everything I have learned since has been a longer word for this." },
    { h: "Sacred rights are only as sacred as the drafting", by: "Philippa Marchmain-Voss, finance lawyer",
      b: "Clients are shocked to learn that a lender may not have its interest rate reduced without consent but may, on some forms, have its lien placed behind a stranger. The document protects what it lists. The remedy is to improve the list, preferably before the money goes out." },
    { h: "In praise of the unsecured creditor", by: "Reuben Tansley, supplier of cardboard",
      b: "We sold them boxes. We asked for no lien, no covenant and no seat on anything, only to be paid in sixty days for some boxes. I now receive very handsome mail from a claims agent, and I will say that the envelopes are excellent." },
    { h: "The raider performs a service, up to a point", by: "Augusta Feverell, shareholder",
      b: "Nothing improves a management like the sound of someone else counting its assets. The corporate aeroplanes vanish, the divisions acquire purposes, and the chairman learns the price of the shares. My complaint is only that the service is billed to the patient." },
    { h: "The poison pill as literature", by: "Lucian Hartsbane, critic at large",
      b: "Few modern texts achieve such menace with so little punctuation. The heroine, a Right, spends ninety pages asleep, to be woken by an Acquiring Person whom she then ruins. The ending is rarely performed." },
    { h: "Let the bankers have a hobby", by: "Winifred Tarleton, spouse",
      b: "My husband advised on six acquisitions last year, of which five should not have happened and the sixth did not. During the only quiet fortnight he built a bird table. It is the one transaction of his with a use." },
    { h: "Volatility is not risk, until it is yours", by: "Emeric Valcourt, derivatives strategist",
      b: "The textbooks distinguish carefully between a price that moves and a loss that lasts. I used to make the same distinction from a desk with two screens. I now make it from my brother's spare room, with undiminished rigour." },
    { h: "The corn is trying to tell us something", by: "Jedediah Pomfret, grain correspondent",
      b: "I was in the fields on Tuesday and the leaves were rolled by ten in the morning. The satellite service says conditions are fair to good. The satellite has not been bitten by what I was bitten by, and I am long two contracts." },
    { h: "Advice to a young associate", by: "Name withheld, partner",
      b: "Learn the definitions, for that is where the bodies are. Never be the last person to have touched the disclosure schedule. If a client says there is no need to put it in writing, go back to your desk and put it in writing." },
    { h: "There is no such thing as a merger of equals", by: "Clementine Barraclough, integration director",
      b: "I have supervised nine. In each there came a moment, usually over the car park, when one side discovered which it was. It would save a good deal of stationery to announce this at the outset." },
    { h: "The case for losing money slowly", by: "Oswin Tredegar, fund manager",
      b: "My record has been compared unfavourably with a savings account. I would point out that my decline has been steady, documented and free of unpleasant surprises, and that several of my more brilliant contemporaries are now giving tours of their former premises." },
    { h: "A gardener's guide to capital allocation", by: "Hester Milverton, gardening correspondent",
      b: "Feed what is growing and stop watering what is dead, however much you paid for it. Prune in winter, when it is cheap. Beware the neighbour who offers cuttings from something vigorous, and find out first where it has been." },
    { h: "I was a stalking horse", by: "Anselm Dacre, industrial buyer",
      b: "We put in the first bid, did the diligence, negotiated the contract and were then outbid by someone who had read ours. We got a break-up fee and a fruit basket from the estate. I am told the winner has since found out what we found out." },
    { h: "On being marked to market", by: "Beatrix Ollerenshaw, private equity partner",
      b: "Our assets are not volatile, because we decline to look at them. Critics call this smoothing. When I decline to look at the bathroom scales my wife calls it something else, but the principle of patient, long-term valuation is the same." },
    { h: "How to apologise to shareholders", by: "Quentin Mossop, communications adviser",
      b: "Say what happened, say that it was your fault, and stop. In twenty-six years no client has accepted this advice, and I have consequently had a very comfortable twenty-six years." },
    { h: "A word for the workout department", by: "Silas Boothroyd, retired workout officer",
      b: "In good years they put us on the floor with the boiler and asked if we were strictly necessary. In bad years we were given the boardroom and a sandwich trolley. I can date every business cycle since my apprenticeship by the quality of the sandwiches." },
  ],

  classifieds: [
    "FOR SALE: Boardroom table, seats 24, walnut. One careful board. Some evidence of thumping at head end. Buyer collects from trustee.",
    "WANTED: Chief financial officer for growing company. Must have own explanation. Previous incumbent's desk available immediately.",
    "LOST: Between 40th floor and lobby, one maturity wall. Sentimental value only. Reward.",
    "TUITION: Learn to read a credit agreement in 600 easy lessons. First definition free.",
    "TO LET: Corner office, view of competitor. Short lease preferred. Tenant advised not to hang pictures.",
    "FOR SALE: Corporate jet, lightly used, mostly at weekends. Seller's shareholders were recently made aware of it.",
    "PERSONAL: First-lien lender, 50s, solvent, seeks similar for pari passu companionship. No unrestricted subsidiaries.",
    "SERVICES: Fairness opinions. Any price found fair. Same-day turnaround; unfairness by special arrangement.",
    "FOUND: Unsigned side letter, back seat of taxi. Owner may claim by describing contents, slowly, to counsel.",
    "FOR SALE: 4,000 lanyards bearing name of merger that did not proceed. Would suit two companies of same names.",
    "WANTED: Independent director. Must be free on alternate Thursdays and know the chairman at least twenty years.",
    "AUCTION: Entire contents of trading floor, including 200 telephones, 60 fleece waistcoats and a gong. Gong sold as seen.",
    "HOLIDAYS: Quiet cottage, no signal, no post, no process servers to date. Suit outgoing executive. References not requested.",
    "FOR SALE: Crystal ball, formerly property of research department. Accurate to one decimal place. Decimal place varies.",
    "PERSONAL: To the gentleman who bought my entire holding at the top on the fourteenth: thank you. We have named the boat after you.",
    "SITUATIONS: Night clerk for bankruptcy court. Busiest period is the ten minutes after midnight. Strong wrists.",
    "WANTED: Copies of our own indenture. Urgent. Apply Treasurer, box 11.",
    "FOR SALE: Storage for 90,000 bushels, together with 90,000 bushels. Owner had intended to sell the contract.",
    "SERVICES: Ghostwriter of letters to shareholders. Folksy, stern or contrite. Baseball metaphors charged separately.",
    "EXCHANGE: Will swap 10 per cent unsecured notes for anything with a roof.",
    "FOR SALE: Poison pill, never triggered. Expires in March. Also one white knight costume, large, some rust.",
    "PIANO LESSONS: Former arbitrageur, patient manner. Pupils must close out both hands by end of session.",
    "NOTICE: The annual dinner of the Society of Technical Analysts will be held when the pattern completes.",
    "MISSING: Grey cat, answers to 'Collateral'. Believed transferred to neighbour. Neighbour says this was permitted.",
  ],

  corrections: [
    "Monday's report that a chief executive had left 'to pursue other opportunities' should have read 'to be pursued by them'.",
    "An article on page 4 described a company as debt-free. The word intended was 'debt'.",
    "Tuesday's crossword was printed in place of the options table. Several readers report having traded on it successfully.",
    "A photograph captioned 'the new board' showed the previous board. We apologise to both for the resemblance.",
    "We stated that shareholders had met the proposal with applause. Our reporter has since established that it was hail.",
    "Because of an editing error, a merger was announced on page 2 and denied on page 3. The companies have asked us to transpose the pages.",
    "Our commodities column gave the price of cocoa in place of the price of copper. We thank the foundry that wrote in.",
    "A profile of a fund manager referred to his 'long and distinguished record'. He has asked us to clarify that the record is long.",
    "Friday's editorial calling for calm was printed in capital letters. This was a mechanical fault.",
    "An obituary of Mr Cuthbert Lamprey appeared in Thursday's edition. Mr Lamprey has pointed out several inaccuracies, of which the first was the main one.",
    "We reported that the finance director had 'cooked' at the staff dinner. The sentence was correct but should have continued.",
    "The chart accompanying yesterday's outlook was printed upside down. The forecast has been withdrawn, having proved right.",
    "An interview quoted a regulator as saying the rules were 'simple'. The recording, on review, has 'sinful'.",
    "Last week's league table of advisers ranked firms by fees and not by results. We regret the implication that there was another table.",
    "Our legal column said that unsecured creditors would be paid 'in due course'. It should have said 'in due course, some'.",
    "A correction published on Wednesday was itself incorrect. The original article was wrong in a different way.",
  ],
};

// ---------------------------------------------------------------------------
// Obituaries for the end of a career. {who} is the player; {amt} is final net
// worth, already formatted ("$0.3m", "$48.2bn"). For broke the amount may be
// passed with a minus sign; the copy reads correctly either way. No pronouns
// are used for {who}.
// ---------------------------------------------------------------------------

export const EPITAPHS = {
  broke: [
    { h: "{who}, investor, leaves many questions and one suitcase",
      b: "{who}, who has died, was for a short time a figure to be reckoned with and for a longer time a figure to be reconciled. The estate has been valued at {amt}. Creditors attended the service in order of priority." },
    { h: "{who}, early adopter of leverage, dies unhedged",
      b: "The career of {who} was marked by conviction, borrowed money and a dislike of stop-loss orders. Final net worth was put at {amt}, subject to appeal. Friends recall an unfailing generosity, latterly with other people's lunch." },
    { h: "{who}, financier, closes out all positions",
      b: "Few traders have bought with such confidence so near the top. {who} once held stakes in a dozen companies and ended with {amt} and a commemorative pen. The pen is the subject of a competing claim." },
    { h: "{who}, who was right too early, and then wrong",
      b: "{who} always maintained that the market would come round in the end, and it is thought that it may yet. The accounts were ruled off at {amt}. A broker sent a wreath and an invoice for the wreath." },
  ],

  modest: [
    { h: "{who}, investor of the middle ranks, dies",
      b: "{who} came to the market with a trust fund and left it with {amt}, a result that colleagues called respectable and an index fund would have called Tuesday. There were some good trades and a boat of moderate size. Both were mentioned often." },
    { h: "{who}, steady hand, remembered fondly by broker",
      b: "Neither feared nor pitied, {who} bought sensible companies and sold most of them again. The estate amounts to {amt} and a complete run of this newspaper. The commissions paid over a lifetime are believed to have put two brokers' children through college." },
    { h: "{who}, who nearly bought an airline, dies",
      b: "The great deal was always one signature away. {who} withdrew at the last moment, on what proved to be the only good advice either side received, and died with {amt} intact. It is a sum many airline owners would envy." },
    { h: "{who}, shareholder, declines further comment",
      b: "In a trade given to extremes, {who} achieved a comfortable average. The will disposes of {amt} in clear language and equal parts, and is being studied by lawyers as a curiosity." },
  ],

  rich: [
    { h: "{who}, corporate raider and patron of the opera, dies",
      b: "{who} acquired companies as others acquire hats, and with about as much regard for the previous head. The fortune is estimated at {amt}. A concert hall, a hospital wing and three former chief executives bear the name." },
    { h: "{who}, who read the documents, dies wealthy",
      b: "While rivals studied charts, {who} studied definitions, and was paid accordingly. An estate of {amt} rests, it is said, on a comma in a credit agreement. The comma is not expected to attend the funeral, but nine law firms have sent partners." },
    { h: "{who}, feared by boards and adored by arbitrageurs",
      b: "A letter from {who} could raise a share price by a fifth and a chairman by several inches. The career yielded {amt} and a wide circle of former enemies, many of whom profited too. They will gather on Thursday, and are expected to stay for the reading of the will." },
    { h: "{who}, dealmaker, completes final transaction",
      b: "{who} never overpaid twice for the same thing. The estate, put at {amt}, includes farmland, paintings and a controlling interest in a company nobody has been able to find. Executors have asked for patience and, separately, a map." },
  ],

  titan: [
    { h: "{who}, who owned most of it, dies",
      b: "At the height of an extraordinary career {who} controlled railways, refineries, a bank and the company that printed the annual reports. The fortune of {amt} is larger than the budget of several countries, two of which were customers. The exchange observed a minute's silence, during which the index rose." },
    { h: "Flags at half mast on the exchange for {who}",
      b: "There were industries before {who}, but they were less tidy. Beginning with a trust fund and a telephone, the late financier assembled {amt} and an empire on which regulators had only recently finished their first report. Competitors expressed deep sorrow and then met to discuss prices." },
    { h: "{who}, last of the great raiders, leaves {amt}",
      b: "It is hard to convey to younger readers what the name {who} once did to a boardroom. Water was poured, windows were opened, and counsel was sent for. The estate of {amt} will endow a university, a museum and roughly a decade of litigation." },
    { h: "{who}, whose holdings included this newspaper, dies",
      b: "{who} was a proprietor of rare wisdom, charm and restraint, and our editors have been assured that they reached this view freely. The fortune stands at {amt}. A more balanced assessment will appear once the estate has decided who owns us." },
  ],

  jailed: [
    { h: "{who}, financier and latterly librarian, dies",
      b: "{who} served the market for many years and the state for several. The conviction, for trading on what the judge called unusually good luck, was followed by reform of the prison commissary along commercial lines. The remaining estate is {amt}, and some cigarettes held in trust." },
    { h: "{who}, convicted of being told, dies",
      b: "The telephone call lasted forty seconds and was replayed in court for two days. {who} maintained to the end that it had concerned a horse. After fines, restitution and counsel, a sum of {amt} survives, together with the horse." },
    { h: "{who}, once of the forty-second floor, dies",
      b: "At the peak of the career {who} commanded a view of three rivers, and at its close a view of one wall. The authorities allowed the family to keep {amt}. Old colleagues have sent their condolences through intermediaries, as advised." },
    { h: "{who}, whose case is taught in law schools, dies",
      b: "Students know the name {who} from a leading decision on what constitutes a tip. The late investor corresponded kindly with several of them and corrected their arithmetic. The estate was agreed with prosecutors at {amt}, after what both sides called a constructive negotiation." },
  ],

  legend: [
    { h: "{who} dies; markets to open as normal, somehow",
      b: "It was once proposed that the business day be measured from when {who} got up. The fortune, at {amt}, defeated the first two firms engaged to count it. Every company in the index sent flowers, the florist having been acquired in the spring." },
    { h: "{who}, 1 trust fund, 1 telephone, {amt}",
      b: "The facts are brief and need no ornament. {who} read every document, honoured most of them, survived four recessions and caused one. The business schools will go on trying to explain the {amt}, and will charge for it." },
    { h: "There was the market, and there was {who}",
      b: "{who}, who has died, was for a generation the other side of every important trade. The estate of {amt} passes to heirs, foundations and a small charity for former chairmen. By the terms of the will, trading is to continue, and somebody has already taken the other side." },
  ],
};
