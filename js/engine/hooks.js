// Late-bound extension points. Core modules call H.x?.(...); feature modules assign them.
// This keeps the dependency graph acyclic: feature modules import the core, never the reverse.
export const H = {
  // onDistress(S, co, why)      company cannot pay or refinance; must resolve it (LMT, chapter 11...)
  // onControl(S, co, from, to)  ultimate controller changed
  // onReport(S, co, q)          quarter closed for co (q = the stored quarter record)
  // onCreditEvent(S, co, kind)  'bankruptcy' | 'failure-to-pay' | 'restructuring'
  // onDelist(S, co, info)       company stops trading: settle derivatives. info {kind, px, conv:{co, ratio}, deal: the bid that closed}
  // before(S), after(S, was)    around every decision of the player's: what it did to prices his contracts depend on
  // onStake(S, co, eid)         a holding in co changed by trade
  // onPayout(S, co, dps)        a special dividend: the price of a pending offer for co falls by it
  // derivMV(S, e)               market value of options + swaps for an entity
  // derivMargin(S, e)           margin requirement for options + futures + swaps
  // dealPx(S, co, px)           price anchored to a pending deal (returns adjusted px)
  // adjust(S, id?)              the derivatives desk brings its contracts up to date. Called just before and just after a split or a special dividend, so that it sees that alone; id: what this company has paid since is special, however small
  // onRights(S, co, n)          new shares were offered to holders below the market: n is the price before over the price after, and contracts follow it as they would a split of n
  // onCheap(S, co, k)           the same, for deals to be paid in shares of co: the exchange ratio goes up by k
  // buyRoom(S, eid, co)         shares a worked order may still buy before an antitrust filing is needed or a standstill bites (Infinity if neither)
  // onBought(S, co, d)          the purchase d of a private company has closed: priv.js starts the cover and the earn-out
  // onSold(S, pay)              a private company he ran has been bought from him, and pay is his part of the price
  // beforeFloat(S, co), onFloat(S, co)   he floats a private company: a sentence if something has to come out first, and then the settling of what it still owes on the purchase
  // onAbsorb(S, A, B)           A is about to swallow B whole: false accounts go with it into a company of the player's, and he answers to a buyer he said nothing to (inside.js)
  // onWindUp(S, co)             he is about to wind up a private company: a sentence if something that nobody had mentioned has to be dealt with first
  // onClosure(S, co, seg, dRev) the owner has shut a works, and dRev of the company's sales went with it
  // lent                        not a call: whose stream, counter and lists S is running on ('private', 'municipal'), or absent. Neither half runs inside the other
  // sellMuni(S, id, q)          the broker sells his municipal bonds
  // muniReq(S, b)               what the broker wants held against a municipal bond, as a share of its value
};
