// Covenant Lite: the cast. Every person, fund and firm here is invented.
//
// Who is speaking, and when:
//   RAIDERS[].lines
//     greet      first contact with the player
//     outbid     this rival has just topped the player's bid
//     win        this rival has won a contested company
//     lose       this rival has lost one to the player
//     taunt      unprompted, any time
//     greenmail  holds shares in a company the player runs and wants to be bought out at a premium
//     respect    the player has done something well
//     bankrupt   this rival's own firm has failed (last words, not a jab at the player)
//   FUNDS[].lines
//     in    joins the deal being proposed        out   declines it
//     sue   was left out, and files              coop  signs a cooperation agreement with other lenders
//   ADVISORS[].lines
//     welcome, idle (real advice), warn (before something risky), praise (after something good)
//
// Money is in $ millions. All 0-1 scores are fractions.

export const RAIDERS = [
  {
    id: 'R01',
    name: 'Rosalind Achterberg',
    firm: 'Achterberg Hammer & Co.',
    short: 'Achterberg',
    bio: 'Sold estates under the hammer in Antwerp for nineteen years before concluding that the better money was in the bidding. She has never come second at an auction without sending the winner a valuation. Keeps a gavel on her desk and has been asked by three courts not to bring it.',
    style: 'raider',
    risk: 0.66,
    ruth: 0.78,
    pat: 0.38,
    start: 2400,
    likes: ['APPR', 'LEIS', 'RETL', 'MDIA'],
    look: { hair: 'bob', hairTone: 0.55, glasses: false, beard: 'none', jaw: 0.62, age: 0.58, collar: 'pearls', hat: 'none' },
    lines: {
      greet: [
        'You have a paddle and a balance sheet. Let us find out which runs out first.',
        'Viewing was yesterday. Today we bid.',
        'I remember your first lot. Slight foxing, optimistic reserve.',
      ],
      outbid: [
        'The bid is against you. It is also from me.',
        'I have more in the room and more on the telephone. Do you?',
        'An advance on your offer, from the lady who does not blink.',
      ],
      win: [
        'Sold. Kindly collect your advisers on the way out.',
        'The hammer is down. Regret may be left at the cloakroom.',
        'A fair price for a good lot. The board wept, which I take as provenance.',
      ],
      lose: [
        'Sold to you, at a price I was delighted not to pay.',
        'I put down my paddle. My accountant has asked to frame it.',
        'Every auction needs an underbidder. I provided the service without charge.',
      ],
      taunt: [
        'I walked through your portfolio. Much of it is catalogued as "attributed to".',
        'Some lots are withdrawn before the sale, out of kindness. You might consider it.',
        'Your reserve price is showing.',
        'In my trade a fake is often betrayed by its frame. Yours is very handsome.',
      ],
      greenmail: [
        'I hold a stake in you and no particular affection for it. The estimate is printed on the card.',
        'You may buy my shares back at a premium, or I may start rearranging the furniture.',
      ],
      respect: [
        'You stopped bidding at exactly the right number. It is rarer than money.',
        'I have had you moved to the front row. Do not wave at friends.',
      ],
      bankrupt: [
        'I am told that I am now the lot. Please mind the corners.',
        'Going, going. You know the rest. I used to say it professionally.',
      ],
    },
  },
  {
    id: 'R02',
    name: 'Tobias Nwachukwu',
    firm: 'Open Letter Capital',
    short: 'Nwachukwu',
    bio: 'A former competition economist, raised in Enugu and Leeds, who publishes his thoughts in numbered paragraphs. His longest letter to a board ran to 94 pages and is taught at two business schools, at one of them as a warning. He owns a little under five percent of most things and has views on all of it.',
    style: 'activist',
    risk: 0.44,
    ruth: 0.5,
    pat: 0.62,
    start: 1150,
    likes: ['FOOD', 'HOUS', 'SOFT', 'MACH', 'MEDD'],
    look: { hair: 'crop', hairTone: 0.08, glasses: true, beard: 'full', jaw: 0.55, age: 0.36, collar: 'open', hat: 'none' },
    lines: {
      greet: [
        'Dear fellow shareholder: welcome. My concerns begin on page two.',
        'One, hello. Two, your cost of capital. We should discuss Two.',
        'I have prepared some slides about you. Only sixty of them are critical.',
      ],
      outbid: [
        'Please find attached a superior proposal. Footnote 4 explains how superior.',
        'My bid is higher for three reasons. The first two are arithmetic.',
        'I never wished to buy the company. I wished to be listened to. This is how it goes.',
      ],
      win: [
        'The board now agrees with me, as anticipated in my previous eleven letters.',
        'I own the thing I complained about. Further correspondence will be internal.',
        'Value has been unlocked. It was behind the executive dining room.',
      ],
      lose: [
        'I accept the result, and enclose a forty-page account of why it is wrong.',
        'You win. My first letter to you as the new owner is at the printer.',
        'I withdraw my nominees with regret and a chart.',
      ],
      taunt: [
        'I ranked your holdings by return on capital. I had to extend the axis downward.',
        'Paragraph one: who approved this. Paragraph two: why.',
        'Your annual report says "journey" nine times. Shareholders had hoped to arrive.',
        'I count one strategy and eleven adjectives.',
      ],
      greenmail: [
        'For the record, I deplore greenmail. For the price, see Exhibit C.',
        'You could adopt all nineteen recommendations, or buy back my shares. Exhibit B compares the cost.',
      ],
      respect: [
        'I read your filings twice for something to object to. I have a note about the font.',
        'I have drafted a letter praising you. Counsel is unsure what form such a thing takes.',
      ],
      bankrupt: [
        'Dear investors: there is no page two.',
        'I have identified the underperforming asset. A mirror was required.',
      ],
    },
  },
  {
    id: 'R03',
    name: 'Lucinda Betancourt',
    firm: 'Front Parlor Partners',
    short: 'Betancourt',
    bio: 'Buys family businesses with a casserole in one hand and a commitment letter in the other. She has closed forty buyouts from a house in Savannah, remembers every founder\'s birthday, and tends to mark the first anniversary with a dividend recapitalization. Nobody has left her office without dessert or another turn of leverage.',
    style: 'lbo',
    risk: 0.74,
    ruth: 0.64,
    pat: 0.52,
    start: 3100,
    likes: ['REST', 'HOSP', 'PACK', 'BLDG', 'HOUS'],
    look: { hair: 'curly', hairTone: 0.72, glasses: false, beard: 'none', jaw: 0.3, age: 0.64, collar: 'pearls', hat: 'none' },
    lines: {
      greet: [
        'Come in, sit down, have some pie. Now, who holds your senior debt?',
        'Well, look at you, all grown up with your own borrowing base.',
        'Any friend of the syndicate is a friend of mine.',
      ],
      outbid: [
        'The banks just kept offering, sugar. It seemed rude to refuse.',
        'I went a little higher. It\'s only the company that has to pay it back.',
        'That was a sweet bid. Here is one with some leverage on it.',
      ],
      win: [
        'Welcome to the family. Supper is at six and interest is quarterly.',
        'We are going to love this company like our own, for three to five years.',
        'Don\'t you fret about the founder. There\'s a portrait and an earn-out.',
      ],
      lose: [
        'I hope you two will be very happy. I\'ll keep my commitment letter warm.',
        'Keep it, darling. My lenders were starting to ask what it does.',
        'I never chase. I sit on the porch until the refinancing.',
      ],
      taunt: [
        'I saw your interest coverage and said a little something for you on Sunday.',
        'Honey, that is not a balance sheet. That is a cry for covenant relief.',
        'You have such lovely assets. A shame nobody has borrowed against them properly.',
        'My grandmother ran more leverage than that on a boarding house.',
      ],
      greenmail: [
        'I\'d hate to be a guest who overstays. A small premium and I\'ll fetch my coat.',
        'I bought a few of your shares to be neighborly. You can have them back at the neighbor price.',
      ],
      respect: [
        'Now that was a proper capital structure. I\'d serve that to company.',
        'You come sit at the good table, darling. I mean the one with the lenders.',
      ],
      bankrupt: [
        'The lenders have come to stay. I\'ve given them my room.',
        'Well. Somebody cover the pies and call the agent bank.',
      ],
    },
  },
  {
    id: 'R04',
    name: 'Ambrose Kettlewell',
    firm: 'Kettlewell Salvage',
    short: 'Kettlewell',
    bio: 'A third-generation scrap dealer from Hull who discovered that bonds could also be bought by weight. He reads indentures in bed, aloud if asked, and pays cents on the dollar with the air of a man doing a favour. He has sat through more bankruptcies than most judges and sends flowers to the good ones.',
    style: 'vulture',
    risk: 0.52,
    ruth: 0.84,
    pat: 0.9,
    start: 1700,
    likes: ['MINE', 'CHEM', 'AIRL', 'RETL', 'OILG'],
    look: { hair: 'bald', hairTone: 0.85, glasses: true, beard: 'none', jaw: 0.74, age: 0.78, collar: 'tie', hat: 'none' },
    lines: {
      greet: [
        'Now then. I only came to look at the pipes.',
        'Don\'t get up on my account. I\'m usually early.',
        'Sound enough business you have there. I\'ll wait.',
      ],
      outbid: [
        'I\'ve put a bit more in. It all goes to the creditors, and I\'m the creditors.',
        'That\'s my price. It includes the copper.',
        'You bid on the business. I bid on what\'s underneath it.',
      ],
      win: [
        'Right. Lights off, stock counted, and somebody find me the lease.',
        'Mine, for cents on the dollar. You\'d be surprised what\'s left in them.',
        'I\'ve had worse. I\'ve had worse this week.',
      ],
      lose: [
        'You paid how much. No, no. You keep it.',
        'Fair enough. They all come round to my yard in the end.',
        'I\'ll see you in class four.',
      ],
      taunt: [
        'I drove past your head office. Good roof. That\'s something.',
        'Your bonds are trading like you\'ve told folk something.',
        'I don\'t wish anybody ill. I just keep my diary clear.',
        'I\'ve read your indenture. Somebody ought to have.',
      ],
      greenmail: [
        'I\'ve a block of your shares and a solicitor with a free afternoon. Make us an offer.',
        'Buy me out and I\'ll stop asking about the pension fund.',
      ],
      respect: [
        'You left nothing on the floor. Not many sweep up after themselves.',
        'I looked for the loose brick in that deal. There wasn\'t one.',
      ],
      bankrupt: [
        'Weigh it fair, lads. It\'s my own.',
        'Nil recovery. I\'ve written that often enough. Never had to put my own name above it.',
      ],
    },
  },
  {
    id: 'R05',
    name: 'Dr. Sunniva Aasgaard',
    firm: 'Eigenhaus Research',
    short: 'Aasgaard',
    bio: 'Trained as an oceanographer in Bergen and bought her first option on a wave-height forecast. Eigenhaus employs sixty physicists, no analysts, and one person whose job is to telephone companies and confirm that they exist. She has not used an adjective in a meeting since the spring.',
    style: 'quant',
    risk: 0.58,
    ruth: 0.4,
    pat: 0.3,
    start: 4200,
    likes: ['SEMI', 'SOFT', 'INET', 'UTIL', 'BRKR'],
    look: { hair: 'long', hairTone: 0.8, glasses: true, beard: 'none', jaw: 0.42, age: 0.32, collar: 'turtleneck', hat: 'none' },
    lines: {
      greet: [
        'Hello. This exchange was forecast for this morning. You are within tolerance.',
        'I have modelled you. You have three parameters.',
        'You are now in the sample.',
      ],
      outbid: [
        'New bid. The model puts your walk-away point below this number.',
        'Raised. Expected value remains positive by 1.8 percent.',
        'You hesitated for four seconds. That was the signal.',
      ],
      win: [
        'Acquired. We will now find out what it makes.',
        'Outcome: win. Prior probability: 0.71. No celebration is scheduled.',
        'The company is ours. Its name has been replaced with an integer.',
      ],
      lose: [
        'You overpaid by two standard deviations. I have stored the observation.',
        'Loss recorded. The distribution permits this.',
        'An outlier. I have requested more data about you.',
      ],
      taunt: [
        'Removing you from the dataset improves the fit.',
        'Your returns correlate 0.94 with luck. The remainder is fees.',
        'I backtested your judgement. The test was halted on ethical grounds.',
        'Your last order moved the market four basis points. Against you.',
      ],
      greenmail: [
        'Position held: your shares. Exit price: attached. The offer decays at the close.',
        'The optimal outcome is that you pay me. The second-best outcome is long.',
      ],
      respect: [
        'You are no longer noise.',
        'My model of you has failed twice. I have assigned it a second physicist.',
      ],
      bankrupt: [
        'A one-in-ten-thousand-year event. It has now occurred twice this quarter.',
        'All correlations went to one. I was included.',
      ],
    },
  },
  {
    id: 'R06',
    name: 'Baldomero Zubiaurre',
    firm: 'Zubiaurre Universal',
    short: 'Zubiaurre',
    bio: 'Began with one tugboat in Montevideo and now owns businesses he is unable to list without assistance. Headquarters has a map room, a globe room, and a room for the larger globe. He has never sold a subsidiary, on the grounds that they are family, and most of them are run by family.',
    style: 'empire',
    risk: 0.7,
    ruth: 0.6,
    pat: 0.56,
    start: 7600,
    likes: ['TRAN', 'MINE', 'AGRI', 'MACH', 'TELE', 'PIPE'],
    look: { hair: 'slick', hairTone: 0.9, glasses: false, beard: 'mustache', jaw: 0.88, age: 0.76, collar: 'tie', hat: 'fedora' },
    lines: {
      greet: [
        'Welcome. You are standing, I believe, in one of my lobbies.',
        'A neighbour. All my neighbours become subsidiaries. It is nothing personal.',
        'Come to the map room. You are the small unpainted part.',
      ],
      outbid: [
        'I have raised the bid. It is cheaper than redrawing the map.',
        'You want this company. I want the industry. You see the difficulty.',
        'The price is higher now. History does not wait for a fairness opinion.',
      ],
      win: [
        'Another flag. Someone find out what they make.',
        'It is ours. The portrait goes up on Thursday.',
        'Splendid. We now compete with ourselves in eleven countries.',
      ],
      lose: [
        'Keep it. I shall buy the road that leads to it.',
        'A small province. We do not speak of the small provinces.',
        'You have won a company. I have merely postponed one.',
      ],
      taunt: [
        'I own a firm that prints only the letterhead of my other firms. It is larger than yours.',
        'Focus is a word for people with one building.',
        'My nephew runs a division your size. We do not trust him with the bigger ones.',
        'You diversify to reduce risk. I diversify because there are things I do not yet own.',
      ],
      greenmail: [
        'I never sell. But for a premium of this kind I could be persuaded to forget I was here.',
        'Consider it a toll. Every empire has one.',
      ],
      respect: [
        'You have built something. I looked at it through the good telescope.',
        'I have ordered a larger pin for you on the map.',
      ],
      bankrupt: [
        'They ask which subsidiary to sell first. I asked for a list. It is still printing.',
        'Let it be written that the sun set, and that we owned the hotel it set behind.',
      ],
    },
  },
  {
    id: 'R07',
    name: 'Wilhelmina Prokopchuk',
    firm: 'Long Winter Capital',
    short: 'Prokopchuk',
    bio: 'Kept the books at a grain elevator in Saskatchewan for thirty-one years and invested the petty cash, with permission. She owns nine stocks, drives the car she drove then, and reads annual reports from the back, where people hide things. Interviews are granted in February, when there is less to do.',
    style: 'value',
    risk: 0.16,
    ruth: 0.22,
    pat: 0.97,
    start: 3600,
    likes: ['AGRI', 'TRAN', 'INSR', 'UTIL', 'FOOD'],
    look: { hair: 'bun', hairTone: 0.96, glasses: true, beard: 'none', jaw: 0.36, age: 0.95, collar: 'scarf', hat: 'none' },
    lines: {
      greet: [
        'Wipe your feet. Then tell me what you paid, and what it earns.',
        'You\'ll want a coat. Markets get cold and people always act surprised.',
        'I\'ve been expecting somebody to overpay. Was it you?',
      ],
      outbid: [
        'I don\'t often raise. I did the sum twice and you were short.',
        'A little more, from me. I\'ve been saving since before you were listed.',
        'It\'s worth this. It isn\'t worth a penny over, so don\'t get excited.',
      ],
      win: [
        'Good. Now we leave it alone for fifteen years.',
        'I bought it for the cash flow. The rest of you may have the story.',
        'That\'s done. Somebody turn off the lights in the boardroom.',
      ],
      lose: [
        'At that price, dear, you didn\'t buy it. You adopted it.',
        'I stopped where the arithmetic stopped. I\'ll be here when it\'s cheaper.',
        'No hard feelings. There\'s another winter every year.',
      ],
      taunt: [
        'You trade a good deal. So did my brother-in-law. He rents.',
        'I keep your annual report by the stove. It catches nicely.',
        'Adjusted for what, exactly?',
        'I\'ve seen hail do less damage than your capital allocation.',
      ],
      greenmail: [
        'I\'d sooner hold my shares. But if you insist on overpaying, I was raised not to interrupt.',
        'I don\'t care for this sort of thing. I have written down what I\'d care for less.',
      ],
      respect: [
        'You bought it cheap and left it be. Somebody brought you up properly.',
        'I\'d trust you with the petty cash. I don\'t say that loosely. It\'s four hundred million now.',
      ],
      bankrupt: [
        'Fifty years of careful and one year of clever. Write that down.',
        'I\'ll manage. I never did buy the second car.',
      ],
    },
  },
  {
    id: 'R08',
    name: 'Anatole Pell',
    firm: 'Courtesy Call Partners',
    short: 'Pell',
    bio: 'Has held between five and nine percent of sixty-one companies and controlled none of them. He arrives with flowers, admires the boardroom, and is generally gone within the quarter, along with some of the quarter. Every board that has paid him receives a card at the new year.',
    style: 'greenmailer',
    risk: 0.48,
    ruth: 0.72,
    pat: 0.2,
    start: 180,
    likes: ['LEIS', 'HOUS', 'PACK', 'MDIA', 'AERO'],
    look: { hair: 'widow', hairTone: 0.4, glasses: false, beard: 'goatee', jaw: 0.24, age: 0.52, collar: 'bow', hat: 'none' },
    lines: {
      greet: [
        'Forgive the intrusion. I was passing, and found I owned a little of you.',
        'What a charming boardroom. I shan\'t touch anything yet.',
        'Don\'t trouble with the good china. I never stay long.',
      ],
      outbid: [
        'How awkward. I appear to have offered more. Do say when it becomes inconvenient.',
        'I don\'t want it, you understand. I simply can\'t bear to see you get it cheaply.',
        'After you. No, I insist. Slightly higher, though.',
      ],
      win: [
        'Oh dear. They accepted. Does anyone here know how to run one of these?',
        'This has never happened to me before. One is usually given a cheque by now.',
        'Mine? How very unexpected. I shall need somewhere to put it.',
      ],
      lose: [
        'Not at all, the pleasure was mine. So were the trading profits.',
        'I withdraw with every good wish and a modest gain.',
        'It is yours, with my blessing. I have kept a few shares to remember you by.',
      ],
      taunt: [
        'You have such a trusting set of bylaws.',
        'I was admiring your shareholder register. So many people who would prefer cash.',
        'A staggered board is like a garden gate. One compliments it while stepping over.',
        'I never make threats. I make appointments.',
      ],
      greenmail: [
        'Shall we say a small premium, a short standstill, and never mention it at parties?',
        'A proxy fight would devastate me. How devastated I become is up to your treasurer.',
      ],
      respect: [
        'You declined to pay me. Hardly anyone has the manners to say no properly.',
        'I have struck you off my calling list. It is the highest honour I confer.',
      ],
      bankrupt: [
        'It seems I have finally stayed too long somewhere.',
        'Do thank the creditors for coming. There are sandwiches, though not enough to go round.',
      ],
    },
  },
  {
    id: 'R09',
    name: 'Farida Halloran',
    firm: 'Halloran Event Capital',
    short: 'Halloran',
    bio: 'Grew up over a betting shop in Cork, where her mother, a bookkeeper from Lahore, set the odds and her father paid them. She buys targets after the announcement, sells them before the disappointment, and knows the holiday schedule of every regulator that matters. Her desk has six telephones and no chair.',
    style: 'arbitrageur',
    risk: 0.82,
    ruth: 0.46,
    pat: 0.08,
    start: 620,
    likes: ['BIOT', 'PHRM', 'MDIA', 'TELE', 'BANK'],
    look: { hair: 'crop', hairTone: 0.12, glasses: false, beard: 'none', jaw: 0.5, age: 0.42, collar: 'open', hat: 'none' },
    lines: {
      greet: [
        'Talk fast. I\'m long something that closes at four.',
        'New runner, is it? Opening you at twelve to one.',
        'You\'re in play. Everyone\'s in play. What\'s the spread?',
      ],
      outbid: [
        'Topped you. The spread said you\'d blink. Go on.',
        'Higher. I\'ve priced in the lawyers, the regulator and your face.',
        'Over you by enough to matter. Clock\'s running.',
      ],
      win: [
        'Closed. Paid. Next.',
        'Had it at eighty-nine percent. The other eleven cost me a night\'s sleep.',
        'That\'s the favourite home. Collect at the window.',
      ],
      lose: [
        'Grand. Half of it was hedged and the other half was yours.',
        'Broke my way until it didn\'t. What else is trading?',
        'Good race. I\'ll take the termination fee and a sandwich.',
      ],
      taunt: [
        'I\'m making a market in your next default. Tight on the offer.',
        'Your deal trades at a thirty percent discount to your confidence.',
        'You read the press release. I read the outs.',
        'I\'ve seen firmer financing on a ferry raffle.',
      ],
      greenmail: [
        'I\'m in at one price and out at a higher one. You know both. Ring me.',
        'Take me out, or I sell the block to someone with a worse temper.',
      ],
      respect: [
        'Laid against you twice. Cost me both times. Odds adjusted.',
        'You closed on the day you said you would. I had no position for that.',
      ],
      bankrupt: [
        'Every deal broke the same afternoon. I\'d have given you long odds on that.',
        'All bets settled. Mind the phones, they\'re rented.',
      ],
    },
  },
  {
    id: 'R10',
    name: 'Kit Ashdown-Lim',
    firm: 'The Ashdown-Lim Family Office',
    short: 'Ashdown-Lim',
    bio: 'Fourth-generation heir to the company that makes most of the world\'s elevator buttons. Kit has funded two orchestras, a regatta and a hedge fund, and is not certain which of them lost the most. Decisions are made at lunch and reversed by the trustees, who meet on Fridays.',
    style: 'heir',
    risk: 0.88,
    ruth: 0.14,
    pat: 0.26,
    start: 9000,
    likes: ['LEIS', 'APPR', 'MDIA', 'REIT', 'INET'],
    look: { hair: 'slick', hairTone: 0.04, glasses: false, beard: 'none', jaw: 0.34, age: 0.14, collar: 'scarf', hat: 'none' },
    lines: {
      greet: [
        'Oh, it\'s you. Did we meet at the regatta or the hearing?',
        'Great-grandfather said to befriend the competition. He owned it, of course.',
        'Lovely to see you. Are you the one with the railways?',
      ],
      outbid: [
        'I put a bit more in. I think it was a bit. Someone will ring if it wasn\'t.',
        'The trustees said no, so I used the other trust.',
        'You looked so keen on it that I assumed it must be good.',
      ],
      win: [
        'Apparently I own it. Does it come with anyone who knows what it does?',
        'Marvellous. I\'ll tell Mother we have a hobby again.',
        'They call it a controlling interest. I have never been accused of either.',
      ],
      lose: [
        'Oh well. I\'d only told a few hundred people about it.',
        'You take it. I\'ve remembered we already have one.',
        'The trustees are thrilled I lost. They\'re sending you a fruit basket.',
      ],
      taunt: [
        'You started with how much? And you just carried on?',
        'I once lost more than you\'re worth on an opera. It closed before the interval.',
        'I don\'t follow the market. I have someone who does, and someone who follows him.',
        'Grandmother says your money still has the tags on.',
      ],
      greenmail: [
        'The trustees would like our shares to go home at a profit. They\'ve written a number. It has commas.',
        'Just buy them back, would you? I\'ve a boat to name.',
      ],
      respect: [
        'Everyone at lunch was talking about you. I said I\'d always known. Do go along with it.',
        'You actually read the documents, don\'t you? I\'ve started doing the first pages.',
      ],
      bankrupt: [
        'It turns out there is a ground floor. We make the button for it.',
        'The trustees have resigned. They took the fruit basket.',
      ],
    },
  },
];

export const FUNDS = [
  // Par CLO managers
  {
    id: 'F01',
    name: 'Plimsoll Loan Management',
    kind: 'clo',
    short: 'Plimsoll',
    bio: 'Runs thirty-one CLOs and worries about each of them individually. Will accept nearly any deal that keeps the loan at par and the rating at B minus.',
    aggr: 0.15,
    coop: 0.72,
    lit: 0.25,
    par: 0.96,
    size: 0.85,
    lines: {
      in: [
        'We can consent, provided nobody uses the word "distressed" in the release.',
        'Par is par. Send the signature pages.',
      ],
      out: [
        'This would put us over our limit on triple-Cs. We are already over our limit on triple-Cs.',
        'Our indentures do not let us hold that. We have checked all thirty-one.',
      ],
      sue: [
        'We regret the necessity of this filing. Pro rata was not a suggestion.',
        'Thirty-one vehicles, thirty-one plaintiffs. The caption alone runs to two pages.',
      ],
      coop: [
        'We will sign. There is comfort in numbers, and we have thirty-one of them.',
        'Agreed. Please circulate the list of who else has signed before we sign.',
      ],
    },
  },
  {
    id: 'F02',
    name: 'Larkmere CLO Advisors',
    kind: 'clo',
    short: 'Larkmere',
    bio: 'A first-lien purist that has never knowingly bought a second lien. Its credit committee meets twice daily and votes in order of seniority.',
    aggr: 0.1,
    coop: 0.8,
    lit: 0.35,
    par: 0.92,
    size: 0.6,
    lines: {
      in: [
        'First lien in, first lien out, same coupon. We have no further questions.',
        'The committee approved it in eleven minutes, which alarmed everyone.',
      ],
      out: [
        'We do not do new money. We are cautious about old money.',
        'You have described a super-priority tranche. We are not in it. We noticed.',
      ],
      sue: [
        'We were first lien on Monday. The complaint concerns Tuesday.',
        'Larkmere has not litigated in nine years. We kept the stationery.',
      ],
      coop: [
        'Signed. We would rather be bound to each other than to the sponsor.',
        'Cooperation is cheaper than counsel, by a small but verified margin.',
      ],
    },
  },
  {
    id: 'F03',
    name: 'Oast House Credit',
    kind: 'clo',
    short: 'Oast House',
    bio: 'Began as a brewery pension fund and still keeps an eye on hops. Slow to act, polite about it, and reliably among the last to sign.',
    aggr: 0.08,
    coop: 0.58,
    lit: 0.18,
    par: 0.88,
    size: 0.35,
    lines: {
      in: [
        'We have slept on it, twice, and we are in.',
        'Very well. We will take the exchange, and a paper copy of the documents.',
      ],
      out: [
        'We should like another fortnight. We understand the deadline was yesterday.',
        'Not for us, thank you. We have tasted this vintage before.',
      ],
      sue: [
        'We gave it a fortnight. Then we gave it to our solicitors.',
        'It takes a good deal to make us cross. This was not a good deal.',
      ],
      coop: [
        'If the others are in, we are in. Are the others in?',
        'We have signed in blue ink. Do say if it should have been black.',
      ],
    },
  },
  {
    id: 'F04',
    name: 'Quillfeather Structured Credit',
    kind: 'clo',
    short: 'Quillfeather',
    bio: 'The sharpest elbows among the par managers, with a workout desk it describes as a hobby. Happy to join a majority, and happier to have organized it.',
    aggr: 0.56,
    coop: 0.42,
    lit: 0.5,
    par: 0.68,
    size: 0.55,
    lines: {
      in: [
        'We are in. We would like a seat on the steering committee, and to steer.',
        'You need fifty point one. Think of us as the point one.',
      ],
      out: [
        'The economics are fine. Our place in them is not.',
        'Call us back when there is a backstop fee. We like those.',
      ],
      sue: [
        'Had we been invited, we would have called this innovation. We were not invited.',
        'Our workout desk has been waiting for something like this since spring.',
      ],
      coop: [
        'We will sign for ninety days. After that, everyone should watch everyone.',
        'Fine, we cooperate. Kindly note the early termination clause, as we have.',
      ],
    },
  },
  {
    id: 'F05',
    name: 'Dunmorrow Asset Management',
    kind: 'clo',
    short: 'Dunmorrow',
    bio: 'A vast loan platform that owns a little of everything and reads the documents when something happens. Something has recently happened.',
    aggr: 0.28,
    coop: 0.66,
    lit: 0.4,
    par: 0.82,
    size: 0.98,
    lines: {
      in: [
        'We hold this in forty-four accounts. Forty-three consent. We are looking for the other one.',
        'Approved. The analyst who covered you has left, but left a note saying yes.',
      ],
      out: [
        'Our system has you down as performing. We prefer to leave it that way.',
        'We cannot locate the position. Until we can, it votes no.',
      ],
      sue: [
        'We have now read the credit agreement. All of it. We are upset.',
        'We own enough of everything to be injured by this in several places.',
      ],
      coop: [
        'Please add us. And remind us of the borrower\'s name.',
        'We have signed. Compliance has questions, but Compliance always has.',
      ],
    },
  },

  // Distressed
  {
    id: 'F06',
    name: 'Gallowmere Partners',
    kind: 'distressed',
    short: 'Gallowmere',
    bio: 'Lends new money to old problems from the front of the line. It has led eleven uptier exchanges and describes each as consensual, counting those who consented.',
    aggr: 0.95,
    coop: 0.18,
    lit: 0.55,
    par: 0.04,
    size: 0.7,
    lines: {
      in: [
        'We will backstop it. The fee is on page one so that nobody misses it.',
        'New money, first out, everyone else behind us. We find this very fair.',
      ],
      out: [
        'There is not enough in it for us, and too much in it for the others.',
        'We would rather own the company. Ask again when it is cheaper.',
      ],
      sue: [
        'Someone did to us what we do. Drafting was quick; we had the template.',
        'We take the strongest possible view of sacred rights when they are ours.',
      ],
      coop: [
        'We will cooperate with a small group. Smaller. There.',
        'Signed, with a carve-out. The carve-out is most of the agreement.',
      ],
    },
  },
  {
    id: 'F07',
    name: 'Ostrakon Capital',
    kind: 'distressed',
    short: 'Ostrakon',
    bio: 'Named for the pottery shards with which Athenians voted a man out of the city. Applies the same procedure to minority lenders.',
    aggr: 0.9,
    coop: 0.24,
    lit: 0.62,
    par: 0.06,
    size: 0.5,
    lines: {
      in: [
        'We have the votes. Now we discuss who was never here.',
        'An elegant structure. Do close the door behind you.',
      ],
      out: [
        'We decline. You have left nobody out, which is poor craftsmanship.',
        'At those terms we would sooner be the ones excluded, and be paid for it later.',
      ],
      sue: [
        'Exclusion is a fine principle, here wrongly applied.',
        'We know this manoeuvre well enough to plead it from memory.',
      ],
      coop: [
        'A pact, then. We shall honour it as Athens honoured hers.',
        'We have signed. Count us among the loyal until the next draft.',
      ],
    },
  },
  {
    id: 'F08',
    name: 'Bitternmarsh Capital',
    kind: 'distressed',
    short: 'Bitternmarsh',
    bio: 'A litigation department with a fund attached. It buys the documents first and the debt second.',
    aggr: 0.6,
    coop: 0.48,
    lit: 0.97,
    par: 0.12,
    size: 0.45,
    lines: {
      in: [
        'We are in, reserving all rights, including several we have just thought of.',
        'Acceptable. Unusually, we could find nothing to plead.',
      ],
      out: [
        'No. And please preserve your documents.',
        'We decline by letter, by email and by process server.',
      ],
      sue: [
        'Filed at 9:01. The courthouse opens at nine; there was a queue.',
        'Count one is breach of contract. Counts two to fourteen are atmosphere.',
      ],
      coop: [
        'We will sign anything that improves our standing.',
        'Cooperation suits us. It is how one assembles plaintiffs.',
      ],
    },
  },
  {
    id: 'F09',
    name: 'Escheat Partners',
    kind: 'distressed',
    short: 'Escheat',
    bio: 'Takes a blocking position and then goes quiet. Admirers call the partners patient; everyone else calls them 34 percent of the class.',
    aggr: 0.7,
    coop: 0.4,
    lit: 0.66,
    par: 0.1,
    size: 0.4,
    lines: {
      in: [
        'Our block votes yes. You may now breathe out.',
        'We were always going to agree. We wanted to see what you would offer.',
      ],
      out: [
        'We are thinking of a number. That was not it.',
        'No. Take all the time you like. The maturity date is not negotiating.',
      ],
      sue: [
        'We prefer silence. Our counsel, at these rates, does not.',
        'You found a way around our block. We have found the way to the courthouse.',
      ],
      coop: [
        'We will stand with the group. Slightly in front of it.',
        'Signed. Our block is now a good deal larger than our block.',
      ],
    },
  },
  {
    id: 'F10',
    name: 'Cold Larder Special Situations',
    kind: 'distressed',
    short: 'Cold Larder',
    bio: 'Buys at forty, organizes at fifty, sells at seventy, and finds the underlying company a distraction. Named for the partners\' first office, which was one.',
    aggr: 0.76,
    coop: 0.55,
    lit: 0.45,
    par: 0.08,
    size: 0.3,
    lines: {
      in: [
        'Given what we paid for it, everyone is being very kind to us.',
        'We can live with this. We can live with most things at our cost basis.',
      ],
      out: [
        'We ran it at three recoveries and disliked each of them differently.',
        'The IRR is in the teens. We do not get up for the teens.',
      ],
      sue: [
        'A lawsuit is an asset like any other. This one we think is cheap.',
        'We bought it for forty cents. We intend to argue for a hundred.',
      ],
      coop: [
        'Everyone gets the same terms? Unusual. But yes.',
        'We will hold the line until somebody offers us a better line.',
      ],
    },
  },

  // Private credit
  {
    id: 'F11',
    name: 'Hushwater Direct Lending',
    kind: 'private',
    short: 'Hushwater',
    bio: 'Lends directly, alone and at length, and marks its loans at par out of courtesy. Would rather amend at dinner than default in public.',
    aggr: 0.32,
    coop: 0.3,
    lit: 0.12,
    par: 0.74,
    size: 0.65,
    lines: {
      in: [
        'We will do the whole thing ourselves. No syndicate, no rating, no witnesses.',
        'Extend it, amend it, add the interest to the loan. Nobody needs to see a price.',
      ],
      out: [
        'This involves other lenders. We find other lenders distracting.',
        'If we agree, someone will ask us for a mark. So, no.',
      ],
      sue: [
        'We dislike courts. Loans are discussed there by name.',
        'It has come to this. We are obliged to admit, publicly, that we hold it.',
      ],
      coop: [
        'We will sign, though we usually cooperate only with ourselves.',
        'Agreed, in confidence. The valuation committee reads things.',
      ],
    },
  },
  {
    id: 'F12',
    name: 'Thornapple Private Credit',
    kind: 'private',
    short: 'Thornapple',
    bio: 'The larger and less sentimental of the private lenders, known for accepting keys in lieu of interest. It currently operates a ski resort, a dental chain and part of a ferry.',
    aggr: 0.68,
    coop: 0.28,
    lit: 0.42,
    par: 0.38,
    size: 0.9,
    lines: {
      in: [
        'We will fund it. We will also take a board seat, an observer and a look at the keys.',
        'Interest in kind is fine. We can wait, and we compound.',
      ],
      out: [
        'Not at this margin. We have a ferry to run.',
        'We would rather not lend to it. We would consider having it.',
      ],
      sue: [
        'You moved our collateral. We would like to be told where it lives now.',
        'We own a ski resort because the last borrower tried this.',
      ],
      coop: [
        'We will sign with the others, and keep our own side letter.',
        'Fine. One group, one counsel, one bill. Send it to the company.',
      ],
    },
  },

  // Mutual funds
  {
    id: 'F13',
    name: 'Steadfold High Income Fund',
    kind: 'mutual',
    short: 'Steadfold',
    bio: 'Holds high-yield bonds for 2.3 million savers, many of whom believe they are in something else. Prices daily, redeems daily, and therefore frets daily.',
    aggr: 0.2,
    coop: 0.62,
    lit: 0.15,
    par: 0.64,
    size: 0.75,
    lines: {
      in: [
        'We will take the exchange. It must be done before the four o\'clock price.',
        'Our holders like a coupon. This has a coupon. Yes.',
      ],
      out: [
        'We have redemptions this week. We are sellers of everything, including this idea.',
        'We could not explain it to the trustees in one page. That is the test.',
      ],
      sue: [
        'We act for 2.3 million savers, each of whom is owed about eleven dollars.',
        'We had never sued anyone before. The savers have been very supportive.',
      ],
      coop: [
        'We will sign. Retail does not like to be alone.',
        'Count us in, so long as we may still sell on redemption days.',
      ],
    },
  },
  {
    id: 'F14',
    name: 'Hollis & Wray Floating Rate Fund',
    kind: 'mutual',
    short: 'Hollis & Wray',
    bio: 'An old fund house with portraits in the corridor, offering daily liquidity in an asset that settles in nineteen days. The contradiction is disclosed on page 88.',
    aggr: 0.24,
    coop: 0.5,
    lit: 0.22,
    par: 0.7,
    size: 0.5,
    lines: {
      in: [
        'The portfolio manager is agreeable. The portfolio manager is usually agreeable.',
        'We support the amendment, for the customary quarter point.',
      ],
      out: [
        'We sold it this morning. It settles in nineteen days, so for now we vote no.',
        'The house view is no. The house is a century old and rarely changes it.',
      ],
      sue: [
        'Mr. Wray never sued a borrower. Mr. Hollis kept a list.',
        'We join the other lenders\' complaint and adopt its adjectives.',
      ],
      coop: [
        'We will join. The portraits would have wanted it.',
        'Signed and returned. Do tell us if we are expected to attend things.',
      ],
    },
  },

  // Insurer
  {
    id: 'F15',
    name: 'Great Fenland Life Assurance',
    kind: 'insurer',
    short: 'Great Fenland',
    bio: 'Buys bonds to match annuities and plans in decades. Its actuaries have a view on when you will die, and would like your notes to mature shortly before.',
    aggr: 0.06,
    coop: 0.68,
    lit: 0.38,
    par: 0.9,
    size: 0.8,
    lines: {
      in: [
        'The cash flows still match our liabilities. That is as warm as we get.',
        'Extend by all means. Our policyholders are living longer as well.',
      ],
      out: [
        'The regulator would ask us to hold more capital against it. We would ask you why.',
        'You propose to defer interest. Our annuitants do not defer lunch.',
      ],
      sue: [
        'We expect the litigation to last six years. For us that is short-dated.',
        'Our policyholders are patient. Several have outlived defendants.',
      ],
      coop: [
        'We will sign for the longest term available.',
        'Mutual protection is, after all, the business we are in.',
      ],
    },
  },

  // Bank desk
  {
    id: 'F16',
    name: 'Sturmbridge Securities Loan Desk',
    kind: 'bankdesk',
    short: 'Sturmbridge',
    bio: 'The trading desk of a bank that arranged the loan, advised the borrower, and would like to do both again. There are walls between these functions, and some very tall people.',
    aggr: 0.44,
    coop: 0.2,
    lit: 0.08,
    par: 0.46,
    size: 0.25,
    lines: {
      in: [
        'We are supportive. We are also the agent, the arranger and the caterer.',
        'Yes. The relationship bankers asked nicely, through the wall.',
      ],
      out: [
        'We were flat by lunch. You want whoever bought it.',
        'Can\'t help. We are down to an odd lot and a sense of history.',
      ],
      sue: [
        'The bank does not sue clients. The bank will be asking a question, in a courthouse.',
        'We join reluctantly. Please still consider us for the refinancing.',
      ],
      coop: [
        'We will sign. It binds us for as long as we hold it, so, the morning.',
        'The desk is in. Legal is on the other line, being told.',
      ],
    },
  },
];

export const ADVISORS = {
  counsel: {
    name: 'Octavia Brandreth',
    title: 'Restructuring Partner, Brandreth Stroud & Pike LLP',
    look: { hair: 'crop', hairTone: 0.68, glasses: true, beard: 'none', jaw: 0.48, age: 0.6, collar: 'scarf', hat: 'none' },
    bio: 'Has spent twenty-eight years finding the paragraph everyone else agreed not to mention. Bills in tenths of an hour, and pauses in them.',
    lines: {
      welcome: [
        'Welcome. My rate is in the engagement letter. Read the rest of it as well; that is the first lesson.',
        'Good morning. You have some capital and no creditors. I look forward to the relationship deepening.',
      ],
      idle: [
        'Check the maturity wall before the share price. Companies seldom die of a bad quarter. They die of a date.',
        'Count votes before you draft. Most amendments need a bare majority; sacred rights need every lender affected.',
        'A drop-down needs basket capacity and no blocker. If the document has a blocker, look at an uptier or an exchange instead.',
        'Find the fulcrum, the class where the value runs out. Buy enough of it cheaply and a reorganization hands you the company.',
        'The more lenders you leave out, the more likely they are to sign a cooperation agreement and then a complaint. Include one more than you must.',
        'A dividend or transfer made while insolvent can be unwound as fraudulent. Move assets while the company is solvent, or expect to move them back.',
      ],
      warn: [
        'I would not put that in an email. I would not put it in a sentence.',
        'That covenant is tested at quarter end. You are proposing to fail it with confidence.',
        'You may do this. You may also be deposed about it. I mention them together because they arrive together.',
        'The other side will have that memorandum by spring. Write it as though they were the audience.',
      ],
      praise: [
        'Clean work. The excluded lenders called it coercive, which is how they spell effective.',
        'You read the definitions section. I have partners who do not.',
        'No litigation in sight. I am pleased for you, and have broken it gently to the associates.',
        'You captured the discount and nobody wept on the lender call. I consider that a good closing.',
      ],
    },
  },
  banker: {
    name: 'Giancarlo Beaumont-Shah',
    title: 'Vice Chairman, Harcastle Morrow & Co.',
    look: { hair: 'slick', hairTone: 0.35, glasses: false, beard: 'none', jaw: 0.8, age: 0.5, collar: 'tie', hat: 'none' },
    bio: 'Has advised on both sides of most industries, usually in sequence. Believes every company is a target, an acquirer, or a client who has not yet called back.',
    lines: {
      welcome: [
        'There you are. I have eleven ideas for you, and nine of them pay me a fee.',
        'Everything is for sale, including several things that have not been told. Shall we?',
      ],
      idle: [
        'Build your toehold quietly before you bid. Past five percent you file a 13D and the whole street reprices it for you.',
        'Pay in stock when yours is dear and in cash when yours is cheap. Most of my clients do the reverse and call it conviction.',
        'Look at enterprise value to EBITDA, not the share price. You inherit the debt whether or not you mention it at the press conference.',
        'Check combined market share before you fall for a competitor. Antitrust staff read concentration figures and have no sense of romance.',
        'Open with a credible premium. A stingy first bid mostly buys the target time to find a poison pill and a nicer bidder.',
        'Run the pro forma with EBITDA down a fifth. If interest coverage breaks there, borrow less or bid less. I say this against my own interest.',
      ],
      warn: [
        'The target has hired good advisers. They will be expensive, and right about half of it.',
        'This is a full price. I would ordinarily toast a full price, so do take that seriously.',
        'The financing is committed, in the sense that they have used the word.',
        'There is another bidder. I always say so, but this one exists.',
      ],
      praise: [
        'Announced, financed, closed. I have ordered the commemorative paperweights.',
        'You walked away from that one. I lost a fee and gained an anecdote.',
        'Accretive in the first year. I checked, having already told people so.',
        'They held out for more, and you let them hold it. Beautifully done.',
      ],
    },
  },
  trader: {
    name: 'Nell Tavares',
    title: 'Head of Trading',
    look: { hair: 'curly', hairTone: 0.1, glasses: false, beard: 'none', jaw: 0.56, age: 0.38, collar: 'open', hat: 'none' },
    bio: 'Runs your desk, your risk and, on expiry days, your lunch. Has been fired once for being early and rehired for the same reason.',
    lines: {
      welcome: [
        'Desk\'s live. Give me name, side, size and limit, and give it to me before the close.',
        'Morning. Two rules. Know your exit before your entry, and never ask me where it closes.',
      ],
      idle: [
        'A big order in a thin name moves the price against you. Slice it over a few days and stay a small part of the volume.',
        'Options get dear going into earnings. Buy your protection before everyone else remembers the date.',
        'Long an airline? You\'re short crude whether you like it or not. Buy some crude against it and own the business, not the fuel bill.',
        'A short pays borrow and has no ceiling on the loss. If you only want the downside, a put caps what you can lose at the premium.',
        'Watch the bonds. When the spread has blown out and the stock hasn\'t moved, the stock is late.',
        'Leave cash for margin calls. Being right next month is no use if you\'re sold out on Thursday.',
      ],
      warn: [
        'You\'re most of the volume in this name. When you sell, who\'s buying? Right.',
        'That\'s a lot of delta for something you called a hedge.',
        'Margin\'s thin. One bad open and the clearing house makes your next decision for you.',
        'Time decay\'s against you here. Nothing has to go wrong for this to lose money.',
      ],
      praise: [
        'Good fill, good exit. Don\'t explain it to anyone, they\'ll do it too.',
        'You took the loss while it was small. Nobody frames those. They should.',
        'Spread came in, hedge held, nobody noticed. That\'s the job.',
        'Sold into the good news. Somebody had to, and they were asking so nicely.',
      ],
    },
  },
  fixer: {
    name: 'Mr. Umber',
    title: 'Independent Enquiries',
    look: { hair: 'widow', hairTone: 0.5, glasses: true, beard: 'mustache', jaw: 0.4, age: 0.66, collar: 'turtleneck', hat: 'fedora' },
    bio: 'Supplies information whose source is given on the invoice as "weather". Has no firm, no card, and by mutual understanding has never met you.',
    lines: {
      welcome: [
        'We haven\'t met. Let us keep it that way, and talk about what you might like to know.',
        'You\'ll find me when you need me. Sit on the bench by the fountain and look underinformed.',
      ],
      idle: [
        'The more you trade on a tip, the more it earns and the more it is noticed. The second curve is the steeper one.',
        'Not everything I hear is true. Check a rumour against the bond spread and the options volume before you pay for it twice.',
        'Heavy volume with no news usually means somebody is building a stake and has not yet had to say so.',
        'Published research costs money and is admissible. I cost more and am not. Try the research first.',
        'When several insiders sell in the same month, you need not pay me to mention it. It is in the filings.',
        'Every rival owns one weak company with a near maturity. Buy that debt and you will be invited to conversations.',
      ],
      warn: [
        'Someone in a government building has printed out your trading history. In colour.',
        'This one came too easily. In my experience the free ones are bait or wrong.',
        'I\'m told a subpoena is being typed. By a slow typist, but a thorough one.',
        'My source has left on a long holiday. The holiday was not his idea.',
      ],
      praise: [
        'I heard you did well. I heard it from myself, so it is reliable.',
        'Nobody is talking about you. I can\'t tell you what that usually costs.',
        'You ignored my tip and made money. I would thank you not to make a habit of it.',
        'Tidy. Had I been there, which I was not, I would have applauded.',
      ],
    },
  },
};

// Name parts for generated chief executives.
export const FIRST = [
  'Adaeze', 'Alistair', 'Amara', 'Anders', 'Anjali', 'Beatriz', 'Benedict', 'Bronwen', 'Callum', 'Camille',
  'Cedric', 'Chidi', 'Clarence', 'Cordelia', 'Dalia', 'Darnell', 'Demetrius', 'Dolores', 'Edmund', 'Eileen',
  'Elif', 'Emeka', 'Esperanza', 'Ezekiel', 'Fatima', 'Felix', 'Fergus', 'Florence', 'Gideon', 'Giulia',
  'Graham', 'Greta', 'Hamish', 'Harriet', 'Hassan', 'Helena', 'Hideo', 'Ignacio', 'Imogen', 'Ingrid',
  'Isadora', 'Jasper', 'Joaquin', 'Josephine', 'Kavita', 'Keiko', 'Kwame', 'Lars', 'Leopold', 'Linnea',
  'Lorraine', 'Lucian', 'Magnus', 'Marisol', 'Mei', 'Miriam', 'Nadia', 'Nikolai', 'Noor', 'Olumide',
  'Otis', 'Paloma', 'Percival', 'Priya', 'Rafael', 'Renata', 'Roland', 'Rukmini', 'Samir', 'Saoirse',
  'Soren', 'Sunita', 'Thaddeus', 'Ulrich', 'Vivienne', 'Wendell', 'Yasmin', 'Yusuf', 'Zelda', 'Zoltan',
];

export const LAST = [
  'Adebayo', 'Agarwal', 'Albrecht', 'Almeida', 'Amankwah', 'Andersson', 'Applegarth', 'Arbuthnot', 'Asante', 'Ashworth',
  'Bagshaw', 'Bakshi', 'Balakrishnan', 'Banerjee', 'Barragan', 'Bergstrom', 'Birtwistle', 'Blackwood', 'Boateng', 'Bondarenko',
  'Braithwaite', 'Burzynski', 'Cabrera', 'Calloway', 'Carmichael', 'Castellanos', 'Chakraborty', 'Chiang', 'Cisneros', 'Cobbold',
  'Corrigan', 'Crabtree', 'Dalgaard', 'Danso', 'Delacroix', 'Desrosiers', 'Dimitrov', 'Drummond', 'Duarte', 'Eberhart',
  'Eklund', 'Ellsworth', 'Engelhardt', 'Espinoza', 'Eze', 'Fairweather', 'Farouk', 'Featherstone', 'Ferreira', 'Fitzgibbon',
  'Fontaine', 'Fujimoto', 'Gallagher', 'Georgiou', 'Ghorbani', 'Goldfarb', 'Grabowski', 'Greenhalgh', 'Guerrero', 'Gunnarsson',
  'Haddad', 'Hashimoto', 'Hawthorne', 'Hendriksen', 'Hollingsworth', 'Horvat', 'Huang', 'Ibanez', 'Idowu', 'Inoue',
  'Iyer', 'Jankowski', 'Jaramillo', 'Kaplinsky', 'Karlsson', 'Kavanagh', 'Keough', 'Khalil', 'Kowalczyk', 'Kuznetsov',
  'Lachance', 'Lagerquist', 'Leclerc', 'Lindholm', 'Llewellyn', 'Lockridge', 'Macallister', 'Mahoney', 'Mandelbaum', 'Marchetti',
  'Matsuda', 'Mbatha', 'McCorkle', 'Mehta', 'Menon', 'Middlebrook', 'Moreau', 'Mukherjee', 'Nakagawa', 'Navarro',
  'Novak', 'Nyberg', 'Obi', 'Ogunleye', 'Okafor', 'Olufsen', 'Ortega', 'Osterman', 'Oyelade', 'Papadakis',
  'Parkhurst', 'Pemberton', 'Petrov', 'Pham', 'Quigley', 'Rahman', 'Ramanathan', 'Rasmussen', 'Rosenthal', 'Rutledge',
  'Sandoval', 'Schoenfeld', 'Sepulveda', 'Sithole', 'Stavropoulos', 'Takemura', 'Tennant', 'Thibodeaux', 'Trevelyan', 'Tsang',
  'Underhill', 'Valdivia', 'Vandermeer', 'Villanueva', 'Whitcombe', 'Wojcik', 'Yamashita', 'Yoon', 'Zamora', 'Zielinski',
];

// skill, cost (appetite for cutting costs) and grow run -1..1; loyal runs 0..1.
export const CEO_TRAITS = [
  { id: 'steady', name: 'Steady Hand', blurb: 'Has met guidance for twenty-six quarters and exceeded it in none. Analysts find the calls restful.', skill: 0.45, cost: 0.2, grow: 0, loyal: 0.8 },
  { id: 'slasher', name: 'Cost Surgeon', blurb: 'Treats headcount as a rounding convention. The savings are real, and so is the quiet in the corridors.', skill: 0.3, cost: 0.95, grow: -0.5, loyal: 0.35 },
  { id: 'visionary', name: 'Visionary', blurb: 'Presents in the dark without notes. About one idea in six is worth more than the other five cost.', skill: 0.1, cost: -0.6, grow: 0.95, loyal: 0.4 },
  { id: 'empire', name: 'Empire Builder', blurb: 'Has never seen an adjacent market without wanting an office in it. Integration is scheduled for later.', skill: -0.15, cost: -0.5, grow: 0.8, loyal: 0.45 },
  { id: 'founder', name: 'Founder', blurb: 'Started the company in a garage that is now part of the tour. Knows every customer and resents every board meeting.', skill: 0.4, cost: -0.2, grow: 0.6, loyal: 0.95 },
  { id: 'accountant', name: 'Former Auditor', blurb: 'Knows where every dollar is and the reasons it may not leave.', skill: 0.35, cost: 0.6, grow: -0.4, loyal: 0.7 },
  { id: 'operator', name: 'Plant-Floor Operator', blurb: 'Can hear a bad bearing from the car park. Less at ease on an earnings call, where the noises are subtler.', skill: 0.85, cost: 0.4, grow: 0.1, loyal: 0.75 },
  { id: 'dealmaker', name: 'Serial Dealmaker', blurb: 'Has bought, sold and renamed three companies, one of them twice. Keeps a packed bag and a severance calculator.', skill: 0, cost: 0.1, grow: 0.65, loyal: 0.15 },
  { id: 'socialite', name: 'Society Page Regular', blurb: 'Sits on nine charitable boards and has met most of the company\'s other executives.', skill: -0.6, cost: -0.75, grow: 0.1, loyal: 0.3 },
  { id: 'nephew', name: 'Chairman\'s Nephew', blurb: 'Appointed after a worldwide search that began and ended at lunch.', skill: -0.9, cost: -0.3, grow: 0.2, loyal: 0.9 },
  { id: 'turnaround', name: 'Turnaround Specialist', blurb: 'Arrives in a crisis and leaves with a bonus. If the company is stable, will find the crisis.', skill: 0.7, cost: 0.75, grow: -0.2, loyal: 0.1 },
  { id: 'technocrat', name: 'Technocrat', blurb: 'Manages from a dashboard that is usually right and occasionally unplugged.', skill: 0.55, cost: 0.25, grow: 0.3, loyal: 0.5 },
  { id: 'caretaker', name: 'Caretaker', blurb: 'Named interim chief four years ago. Has made no decision of note, which compares well with the predecessor.', skill: -0.2, cost: 0, grow: -0.35, loyal: 0.6 },
  { id: 'lifer', name: 'Company Lifer', blurb: 'Started in the mailroom and still has the badge. Would sooner be fired than see the place sold, and may be offered both.', skill: 0.2, cost: -0.35, grow: -0.1, loyal: 1 },
];

export const FIRMS = {
  law: [
    'Brandreth Stroud & Pike LLP',
    'Ormsby Tuttle & Vane LLP',
    'Castellane Wick LLP',
    'Harrowgate Lindqvist LLP',
    'Pettibone Marsh & Osei LLP',
    'Threlkeld Nakamura LLP',
    'Dellacorte Finch & Finch LLP',
    'Wainscott Abiodun LLP',
  ],
  bank: [
    'Harcastle Morrow & Co.',
    'Sturmbridge Securities',
    'Banque Delorme-Vasseur',
    'Penhallow Brothers',
    'Kestrelgate Partners',
    'Nordhaven Markets',
    'Greville & Sato',
    'Ostrander Whitlock',
  ],
  ratings: [
    'Dunning & Tabor Ratings',
    'Crosswick Credit Opinions',
  ],
  fa: [
    'Wolverstone & Co.',
    'Ashgrove Pruitt Advisory',
    'Hallworth Ekdahl',
    'Redcastle Osgood',
  ],
  proxy: [
    'Ballot & Quorum Advisory',
  ],
};
