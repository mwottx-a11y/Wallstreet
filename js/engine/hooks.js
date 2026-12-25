// Late-bound extension points. Core modules call H.x?.(...); feature modules assign them.
// This keeps the dependency graph acyclic: feature modules import the core, never the reverse.
export const H = {
  // onDistress(S, co, why)      company cannot pay or refinance; must resolve it (LMT, chapter 11...)
  // onControl(S, co, from, to)  ultimate controller changed
  // onReport(S, co, q)          quarter closed for co (q = the stored quarter record)
  // onCreditEvent(S, co, kind)  'bankruptcy' | 'failure-to-pay' | 'restructuring'
  // onDelist(S, co, info)       company stops trading: settle derivatives. info {kind, px, conv:{co, ratio}, deal: the bid that closed}
  // onRights(S, co, x)          shares are sold to holders below the market: what each share loses by it
  // before(S), after(S, was)    around every decision of the player's: what it did to prices his contracts depend on
  // onStake(S, co, eid)         a holding in co changed by trade
  // onPayout(S, co, dps)        a special dividend: the price of a pending offer for co falls by it
  // derivMV(S, e)               market value of options + swaps for an entity
  // derivMargin(S, e)           margin requirement for options + futures + swaps
  // dealPx(S, co, px)           price anchored to a pending deal (returns adjusted px)
  // buyRoom(S, eid, co)         shares a worked order may still buy before an antitrust filing is needed (Infinity if none is)
};
