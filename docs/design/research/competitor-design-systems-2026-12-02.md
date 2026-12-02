# Competitor design systems and brand languages (2026-12-02)

Research note for BeSync (calm, premium, serious-relationship dating app; launch market the Netherlands; Expo React Native app + Vite/React landing page).

## Method

- Scope: Hinge, Bumble, Breeze (NL), Tinder, Badoo, Muzz, plus Feeld (included: award-winning 2024 rebrand with documented design system work). Raya was checked and **left out**: no agency case study, design-system write-up or typeface source was found; the only design datum was a third-party colour scrape on [Brandfetch](https://brandfetch.com/rayatheapp.com) (unverified, not official).
- Sources, in order of trust: company engineering blogs and help centres, agency/design-press case studies (It's Nice That, Creative Boom, The Brand Identity, Fast Company, Instrument), Fonts In Use, job postings (stack evidence only: they show what a team hires for, not every line of production code), trade press (Global Dating Insights, TechCrunch, Axios).
- About 40 web searches and page fetches on 2026-12-02. Several primary pages blocked automated reading (Creative Review, Design Week, Fast Company, Tinder's Medium); where a claim rests only on a search-result excerpt of such a page, it is marked "(excerpt)".
- Rules: "unverified" = no source found or only a weak secondary source. No hex code or font name is given unless a source states it. Quotes are under 15 words.

---

## Hinge

| Aspect | Finding |
|---|---|
| Identity | Brand, UX and visual design with [Red Antler](https://www.redantler.com/work/hinge) (no year on page); 2019 refresh with brighter colour and bolder type, launched 9 April 2019 ([It's Nice That](https://www.itsnicethat.com/news/hinge-rebrand-less-addictive-graphic-design-100419)); built by the in-house team under CPO Tim MacGougan per [Design Week](https://www.designweek.co.uk/hinge-redesigns-to-get-people-off-dating-apps/) (excerpt) |
| Core idea | "Designed to be deleted": success measured in dates, not time in app ([It's Nice That](https://www.itsnicethat.com/news/hinge-rebrand-less-addictive-graphic-design-100419)); mascot "Hingie" is the anthropomorphic app icon ([Red Antler](https://www.redantler.com/work/hinge)) |
| Palette | Primary brand colours black and white per Hinge's own brand page ([hinge.co/brand](https://hinge.co/brand), excerpt; page now 404). No official hex published; hex sets online are self-declared guesses ([Made Good Designs](https://madegooddesigns.com/hinge-brand-guidelines/)) |
| Type | App/product typeface: **unverified**. 2025 "No Ordinary Love" campaign by Dazed Studio used Forevs, Lora and ATF Garamond ([Fonts In Use](https://fontsinuse.com/tags/46847/hinge)) |
| Illustration / motion | Line-figure illustration on deletion screens; notifications that fade rather than game-like animation ([It's Nice That](https://www.itsnicethat.com/news/hinge-rebrand-less-addictive-graphic-design-100419)) |
| Design system | No public name or write-up found (unverified) |
| Stack | Native: Swift with MVVM/Clean, Auto Layout and Core Animation in iOS posting (SwiftUI not mentioned) ([eniac](https://jobs.eniac.vc/companies/hinge/jobs/71493602-software-engineer-ii-ios)); Swift or Kotlin in mobile roles ([Hinge careers](https://hinge.co/careers/jobs/mobile-engineering-manager-trust-safety)); Lottie listed in open-source attributions ([Hinge help](https://help.hinge.co/hc/en-us/articles/360013413034-Open-Source-Libraries-and-Data-Attributions)) |

- Distinctive because the **product promise drives the UI**: calm, less addictive patterns are the brand, not decoration.
- Restraint: black/white core with colour and editorial serif type carried by campaigns, not the product chrome (campaign fonts per [Fonts In Use](https://fontsinuse.com/tags/46847/hinge)).
- Leadership: Jackie Jantos moved from CMO to CEO ([Fast Company](https://www.fastcompany.com/91448301/brands-that-matter-hinge-cmo-jackie-jantos), excerpt), a marketing-led brand culture.
- No 2025–2026 Hinge app re-skin found; 2025 changes were features and policy ([Hinge newsroom](https://hinge.co/newsroom/hinge-2025-product-evolution)).

## Bumble

| Aspect | Finding |
|---|---|
| Identity | April 2024 refresh by Bumble's **in-house creative studio**: new logo, palette, typography, custom illustration ([Creative Boom](https://creativeboom.com/news/female-first-dating-app-bumble-unveils-bold-new-look-and-useful-new-feature)); wordmark moved from lowercase to capitalised "Bumble" with a round B ([Design Compass](https://designcompass.org/en/2024/05/01/bumble-rebrand)) |
| Core idea | Women first; launched with "Opening Moves" and the line "We've changed so you don't have to" ([Creative Boom](https://creativeboom.com/news/female-first-dating-app-bumble-unveils-bold-new-look-and-useful-new-feature)) |
| Palette | Black and yellow retained ([Creative Boom](https://creativeboom.com/news/female-first-dating-app-bumble-unveils-bold-new-look-and-useful-new-feature)); no official hex published |
| Type | "Bolder fonts"; name not published. Galano Grotesque claim comes from one weak source ([Logos-World](https://logos-world.net/bumble-unveils-new-logo-and-brand-identity/)): **unverified** |
| Design system | Inherits Badoo's **Cosmos** lineage ([Rastelli talk](https://speakerdeck.com/didoo/from-zero-to-cosmos-a-journey-to-a-multi-platform-design-system-at-badoo)); current Android DS role describes Atoms/Molecules/Organisms, playground, tokens, visual regression tests ([job posting](https://jobs.accel.com/companies/bumble/jobs/67778599-senior-android-engineer-mobile-design-system), excerpt) |
| Stack | Native iOS and Android ([Bumble Tech: iOS UI](https://medium.com/bumble-tech/implementing-ui-in-ios-better-faster-and-it-scales-9788659e482), [Android view styles](https://medium.com/bumble-tech/introduction-of-view-styles-at-bumble-dfffbe143ff3)) |

- The 2024 refresh was cosmetic plus one feature; brand health still slid ([YouGov](https://yougov.com/en-us/articles/51733-from-rebrand-to-controversy-bumbles-brand-health-struggles-in-2024-2025)).
- 2026 reset is product-led: swipe removed in select markets from Q4 ([Axios](https://www.axios.com/2026/05/07/bumble-removes-swipe-hinge-tinder)); women-message-first dropped ([Fortune](https://fortune.com/2026/08/12/bumble-ends-women-make-the-first-move-men-messages-whitney-wolfe-herd-identity/)); AI assistant "Bee" ([The Next Web](https://thenextweb.com/news/bumble-bee-ai-assistant-dating-swipe)).
- Paying users fell to 3.2M in Q1 2026 ([TechCrunch](https://techcrunch.com/2026/05/05/bumbles-paying-users-are-slipping-as-it-bets-on-an-overhaul-later-this-year/)): a fresh coat of yellow did not substitute for a product change.
- Lesson: a single owned colour (yellow) gives instant recall, but recall is not differentiation.

## Breeze (NL)

| Aspect | Finding |
|---|---|
| Identity | No identity agency found (**unverified**); in-house designer roles advertised ([Breeze careers](https://breeze.homerun.co/digital-designer), excerpt) |
| Core idea | No chat: a match becomes a booked first date at a partner venue ([Ads of Brands](https://adsofbrands.net/en/news/dating-leaps-off-the-screen-and-into-real-life-in-new-breeze-campaign/9205)) |
| Campaign | "Love Is Worth The Leap" by Cloudfactory, Jan 2026, UK launch plus NL awareness; tone chosen as "We chose sincerity instead." ([Ads of Brands](https://adsofbrands.net/en/news/dating-leaps-off-the-screen-and-into-real-life-in-new-breeze-campaign/9205)) |
| Palette / type / icons | **Unverified** (no published guidelines) |
| Design system | No public name (unverified) |
| Stack | **Flutter** app with a Go backend ([Fullstack role](https://www.wearedevelopers.com/en/jobs/ext/5807965/fullstack-developer), [Flutter role](https://www.jobbird.com/nl/vacature/24251458-flutter-developer), [Backend role](https://breeze.homerun.co/backend-engineer)); Rotterdam, founded 2019 ([CB Insights](https://www.cbinsights.com/company/breeze-2)) |

- The closest NL analogue to BeSync's "serious, calm" positioning, but its distinctiveness is **mechanic, not visual**.
- Proves a cross-platform stack can win the Dutch market; Breeze expanded to Belgium ([Team Lewis](https://www.teamlewis.com/be-nl/case-studies/breeze/)) and London ([Global Dating Insights](https://www.globaldatinginsights.com/featured/breeze-sees-growing-but-gradual-success-after-london-expansion/)).
- Visual identity is the open flank in NL: no Dutch app owns a premium, design-led look in published sources.

## Tinder

| Aspect | Finding |
|---|---|
| Identity | First rebrand in about a decade, by **Porto Rocha**, July 2026 ([It's Nice That](https://www.itsnicethat.com/features/porto-rocha-tinder-rebrand-graphic-design-spotlight-140726)) |
| Core idea | A voice modelled on a dating columnist "T"; trope flips like "happily TBD" ([It's Nice That](https://www.itsnicethat.com/features/porto-rocha-tinder-rebrand-graphic-design-spotlight-140726)) |
| Palette | Warm reds/oranges/pinks kept, blue and green added (same source); no hex published |
| Type | All-caps sans wordmark plus a new serif headline face ([Creative Bloq](https://www.creativebloq.com/design/branding/tinder-gets-a-dramatically-different-new-look-to-connect-with-gen-z), excerpt); serif's name and foundry **unverified** |
| Imagery / motion | Real daters, metaphoric still life, found media; glossy translucent icons; swipe turned into a reveal-based motion system ([It's Nice That](https://www.itsnicethat.com/features/porto-rocha-tinder-rebrand-graphic-design-spotlight-140726)) |
| Design system | **Obsidian**: Tokens Studio in Figma → sync script → Style Dictionary → Kotlin, Swift, TypeScript; base vs context tokens; dark mode by resolving context tokens; docs on Zeroheight (100+ pages); token lookup tool ([Life at Tinder](https://lifeattinder.com/blog/building-obsidian-tinders-design-system)) |
| Stack | Native. iOS about 1.5M lines Swift/Obj-C, ~50 iOS engineers ([Xcode 26 post](https://lifeattinder.com/blog/upgrading-tinder-to-xcode-26-with-cursor)); hybrid SwiftUI + UIKit ([open-source post](https://www.lifeattinder.com/blog/sharing-tinders-latest-contributions-to-the-open-source-community)); Android design system made Compose-first ([Tinder Medium](https://medium.com/tinder/sparking-jetpack-compose-at-tinder-8f15d77eb4da), excerpt) |

- The best-documented **token pipeline** in the category; the two-tier base/context model is the reusable idea.
- Signature brand gesture (the swipe) became the motion grammar, so the identity moves the way the product moves.
- Reception split: Creative Bloq ran "not everyone is so sure" ([Creative Bloq](https://www.creativebloq.com/design/branding/is-the-tinder-rebrand-a-total-success-not-everyone-is-so-sure)); a strategist called it brave but lacking "the finished thought" (excerpt, same link).
- A serif in a mobile dating UI is now a mainstream move, which lowers its value as a differentiator.

## Badoo

| Aspect | Finding |
|---|---|
| Identity | 2019 rebrand "Date Honestly", smile added to the heart ([Global Dating Insights](https://www.globaldatinginsights.com/featured/interview-badoo-cmo-announces-major-rebrand/)); sonic logo by A-MNEMONIC with Untold Fable ([Creativepool](https://creativepool.com/AMNEMONIC/projects/badoo-for-bumble)) |
| Palette | 2022 light powder-pink shift per a secondary site ([Made Good Designs](https://madegooddesigns.com/badoo-brand-guidelines/)): **unverified**; no 2024–2025 rebrand found |
| Type | **Unverified** |
| Design system | **Cosmos**: began as a style guide, became a multi-platform system (mobile web, iOS, Android) for a 400M-user product ([Rastelli](https://speakerdeck.com/didoo/from-zero-to-cosmos-a-journey-to-a-multi-platform-design-system-at-badoo)) |
| Stack | Native Android and iOS ([Bumble Tech](https://medium.com/bumble-tech/features-but-faster-the-life-of-an-android-developer-at-badoo-abd433fead45)) |

- Historically important for design-systems practice (Cosmos), weak as a current brand reference.
- A sonic logo is a rare, ownable non-visual asset in the category.
- Mass-market positioning; little relevance to a premium serious-dating look.

## Muzz

| Aspect | Finding |
|---|---|
| Identity | Renamed from muzmatch in 2022 after losing a Match Group trademark case; new app launched 5 May ([Salaam Gateway](https://beta.salaamgateway.com/story/muzmatch-rebrands-following-trademark-infringement-case-loss)); identity designer **unverified** |
| Palette / type / imagery | **Unverified** (no case study found) |
| Design system | No public name (unverified) |
| Stack | Native: Android "We love Kotlin. We love native." ([IT Jobs Watch](https://www.itjobswatch.co.uk/jv/Muzz/Android-Engineer-Job-London-UK-4te55w)); iOS Swift, SwiftUI, Combine, MVVM ([StudySmarter](https://talents.studysmarter.co.uk/companies/muzz/mid-ios-engineer-61284105/)); React/TypeScript web ([WTTJ](https://app.welcometothejungle.com/jobs/_WJA20g9/company)) |

- Distinctive through **community and values** (marriage-minded Muslim users), not through a documented visual system.
- Shows that serious-intent framing can carry a brand even without design-press attention.
- The forced rename is a warning: clear trademark search before locking the BeSync name and mark in Benelux/EU.

## Feeld (included as design leader)

| Aspect | Finding |
|---|---|
| Identity | Strategy Concept Bureau, design Made Thought, type Charlotte Rohde, photography Molly Matalon; Feeld in-house team led by VP Creative Andrew Peet ([The Brand Identity](https://the-brandidentity.com/project/turning-up-the-heat-feelds-rebrand-born-of-collaboration-is-charged-with-electricity-and-energy), Jan 2024) |
| Core idea | Movement and energy, fluidity over rigidity; only the name was kept (same source) |
| Palette | No hex palette: "auras" from filmed footage, used only at emotional moments (connect, like) (same source) |
| Type | Custom "FEELD Edge Rounded" from Rohde's New Edge 666, paired with ABC Diatype ([Fonts In Use](https://fontsinuse.com/uses/78852/feeld)); variable weight and corner radius ([It's Nice That](https://www.itsnicethat.com/news/feeld-rebrand-graphic-design-141123)) |
| Motion | Breathing, pulsing, flowing motion across app and comms ([The Brand Identity](https://the-brandidentity.com/project/turning-up-the-heat-feelds-rebrand-born-of-collaboration-is-charged-with-electricity-and-energy)) |
| Design system | Instrument expanded Feeld's style guide into a cross-platform UI kit with a "gloops" motif on buttons, controls, icons, derived from the typeface ([Instrument](https://www.instrument.com/work/feeld-app)) |
| Stack | **Unverified** |

- Won graphic design at Fast Company's 2024 Innovation by Design Awards ([Fast Company](https://www.fastcompany.com/91128467/made-thought-innovation-by-design-2024), excerpt).
- The most **ownable** system in the set: one typographic idea propagates into UI controls, motion and colour behaviour.
- Colour is rationed to emotional moments, which keeps the base UI calm; directly relevant to BeSync.
- Real members as photographers and subjects grounds the brand (The Brand Identity, above).

---

## Lessons for BeSync

1. **Adopt: derive one motif from the product truth and let it run the whole system.** Feeld's "gloops" come from its typeface ([Instrument](https://www.instrument.com/work/feeld-app)); Tinder's motion comes from the swipe ([It's Nice That](https://www.itsnicethat.com/features/porto-rocha-tinder-rebrand-graphic-design-spotlight-140726)). BeSync's equivalent is "sync": two rhythms coming into phase. Use it for the alignment visual, loading, the match moment and the logo, and nowhere else.
2. **Adopt: ration colour to emotional moments.** Feeld's auras appear only on connect/like ([The Brand Identity](https://the-brandidentity.com/project/turning-up-the-heat-feelds-rebrand-born-of-collaboration-is-charged-with-electricity-and-energy)). A calm, near-neutral base with one accent reserved for "in sync" moments reads premium and avoids Tinder-style heat.
3. **Adopt: two-tier tokens, one source, two outputs.** Copy Obsidian's base vs context split and dark mode via context resolution ([Life at Tinder](https://lifeattinder.com/blog/building-obsidian-tinders-design-system)). For BeSync, one TypeScript token source can emit the React Native theme and CSS variables for the Vite site; Style Dictionary is optional at this size.
4. **Adopt: let the promise shape interaction tone.** Hinge removed game-like animation for fading, subtle notifications ([It's Nice That](https://www.itsnicethat.com/news/hinge-rebrand-less-addictive-graphic-design-100419)). BeSync should use slow easing, sparse haptics and no slot-machine reward loops.
5. **Avoid: a reskin as the strategy.** Bumble's 2024 in-house refresh did not stop the decline ([YouGov](https://yougov.com/en-us/articles/51733-from-rebrand-to-controversy-bumbles-brand-health-struggles-in-2024-2025)); its 2026 reset is product-led ([Axios](https://www.axios.com/2026/05/07/bumble-removes-swipe-hinge-tinder)). Design must express a real mechanic (alignment, Vault, pause), not stand in for one.
6. **Avoid: the default editorial serif.** Tinder (2026) and Hinge campaigns (Lora, ATF Garamond) already use serif headlines ([Fonts In Use](https://fontsinuse.com/tags/46847/hinge)). If BeSync uses a serif, pick one with a distinct voice and a licence that covers app embedding and web, and plan a custom wordmark rather than a stock face.
7. **Ownable: commission one custom asset early.** Feeld's custom variable face ([Fonts In Use](https://fontsinuse.com/uses/78852/feeld)) and Badoo's sonic logo ([Creativepool](https://creativepool.com/AMNEMONIC/projects/badoo-for-bumble)) show small, owned assets outlast trends. A custom wordmark or sync-motion signature is affordable at launch; a full typeface can follow.
8. **Ownable: be the design-led serious app in NL.** Breeze owns the mechanic (no chat, booked dates) and a sincere tone ([Ads of Brands](https://adsofbrands.net/en/news/dating-leaps-off-the-screen-and-into-real-life-in-new-breeze-campaign/9205)), but no published visual identity was found. A calm, premium visual language is still unclaimed in the Dutch market.
9. **Stack is not the moat.** Leaders are native (Tinder, Hinge, Bumble, Muzz), yet Breeze ships Flutter ([Jobbird](https://www.jobbird.com/nl/vacature/24251458-flutter-developer)). Expo React Native is fine; put the effort into motion quality (Reanimated/Skia-class native-thread animation, Lottie as Hinge does for illustrated moments ([Hinge help](https://help.hinge.co/hc/en-us/articles/360013413034-Open-Source-Libraries-and-Data-Attributions))) and keep tokens and motion specs platform-neutral.
10. **Photography and voice: real people, sincere tone, a fixed point of view.** Feeld shot its own members; Tinder mixes real daters with metaphor and a named voice; Breeze chose sincerity (sources above). BeSync should brief real Dutch daters and couples (with consent), avoid stock, and write in a calm, direct voice in Dutch and English.
