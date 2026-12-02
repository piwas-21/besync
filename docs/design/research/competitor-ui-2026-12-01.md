# Competitor UI/UX research — dating apps, 2026-12-01

Scope: how the leading dating apps handle nine UI areas that matter to BeSync (serious relationships, Netherlands launch, calm and premium, no dark patterns). Every factual claim carries an inline link. Anything not backed by a source is marked **unverified**.

## Method

- **Date of research:** 2026-12-01. Sources from 2025–2026 preferred; older sources used only where a feature has not changed since (dated in the text).
- **Sources used:** official newsrooms and help centres (Hinge, Bumble, Tinder/Match Group, Feeld, CMB), investor releases (Bumble IR), tech press (TechCrunch, The Next Web, Engadget), design press (Creative Review, Design Week, Fast Company), NL press (NL Times), a Pratt design critique, review aggregators (Trustpilot, Bustle, CBS) and data-protection authority pages (EDPB).
- **Refused fetching (HTTP 403 or timeout):** `help.hinge.co` article pages, `support.bumble.com` article pages, `help.tinder.com`, `fastcompany.com`, `bumble.com/the-buzz/bumble-opening-moves` (timeout). Their content is cited only through search-result snippets of those same pages; wording may be shortened.
- **Not verified from any source:** the Bumble "Liked You" category names in the brief ("Really into you", Notes, All, Nearby, Recent), the banner "They're selective with their likes", and Bumble's exact current intention labels ("open to seeing", "something casual"). A web search for the exact banner phrase returned no page containing it. Treat these as observations from the owner's own screenshots, not confirmed public facts.
- **Screens not seen first-hand:** no app was installed for this report. Layout statements without a link are **unverified**.
- **Why extra apps:** **Feeld** (best-in-class identity options, 20+ genders/sexualities, tap-and-hold definitions), **Breeze** (Dutch, the only growing dating app in NL in 2026), **Coffee Meets Bagel 2.0** (2026 relaunch aimed at serious daters), **Hily** (Consent Guard, Red Dot brand award), **Thursday** (cautionary case: app shut down for events).

---

## 1. Relationship intention / "looking for"

| App | Selection | Options (as published) | Shown on profile | Used in matching | Free vs paid |
|---|---|---|---|---|---|
| Hinge | Single choice + optional free-text "Backstory" ([TechCrunch 2022](https://techcrunch.com/2022/06/23/hinges-feature-easier-for-users-be-upfront-about-their-dating-intentions/embed/)) | Life partner; Long-term; Long-term, open to short; Short-term, open to long; Short-term; Figuring it out ([TechCrunch](https://techcrunch.com/?p=2341754)) | Yes, as a profile field | Preference filter; listed among subscriber filters ([Hinge help via search](https://help.hinge.co/hc/en-us/articles/360011063294)) | Filtering on intentions is subscriber-only per help centre snippet |
| Bumble | Up to **two** intentions since April 2024 ([TechCrunch](https://techcrunch.com/?p=2698298), [BusinessWire](https://www.businesswire.com/news/home/20240430323928/en/Bumble-Gives-Women-More-Choice-to-Make-the-First-Move)) | Includes "fun, casual dates", "intimacy without commitment", "life partner", "ethical non-monogamy"; older set was relationship / something casual / marriage / don't know yet ([TechCrunch](https://techcrunch.com/?p=2698298)) | Yes, as badges | Feeds Discover's daily "most compatible" picks ([Bumble Buzz](https://bumble.com/the-buzz/bumble-dating-features)); Advanced Filter only for paid tiers, and you must fill your own field to filter on it ([Bumble filters](https://bumble.com/the-buzz/bumble-advanced-filters)) | Badge free; filter paid |
| Tinder | Single "Relationship Goals" (Dec 2022), weekly check-in prompt asks if it is still true ([TechCrunch](https://techcrunch.com/2022/12/14/tinder-launches-relationship-goals-feature)) | Long-term partner; Long-term, open to short; Short-term, open to long; Short-term fun; New friends; Still figuring it out | Yes, profile badge ([Engadget](https://www.engadget.com/tinder-profiles-just-got-a-rizz-first-redesign-131015062.html)) | Separate "Relationship Type" field (monogamy, ENM, open, polyamory, "open to exploring") ([TechCrunch 2023](https://techcrunch.com/2023/03/16/tinder-will-now-let-daters-define-their-relationship-type-add-pronouns-to-their-profile)) | Free |
| The League | "GoalMate": members list goals; like-minded matches are boosted (Sept 2023) ([TechCrunch](https://techcrunch.com/2023/09/06/the-league-launches-goalmate-feature-to-help-users-find-goal-oriented-matches)) | Life goals rather than relationship type | Yes | Boosts ranking | Unverified |
| Bumble Bee (2026, pilot) | Conversational onboarding: AI asks about "values, relationship goals, communication style" ([TechCrunch](https://techcrunch.com/2026/03/12/bumble-introduces-an-ai-dating-assistant-bee/)) | Free conversation, not a picker | Explanation of "why you match" in the intro | Core of matching | Not stated |
| Hinge Match Note | Private 255-character note, shown to every new match before chat starts; match must view it, then acknowledge or unmatch ([Hinge press](https://hinge.co/press/match-note)) | Free text (e.g. sober, single parent, monogamy preference) | Private, only to matches | Lets the other person self-select out | Not stated |

**Best pattern:** Bumble's "pick up to two" model, plus Hinge's optional free-text Backstory, plus Tinder's periodic "is this still true?" check-in. Two picks absorb honest ambiguity ("long-term" + "marriage") without forcing "figuring it out". For BeSync, add a gentle mismatch notice rather than a silent filter.

**Users dislike:**
- Filtering by intention is paywalled on Bumble and (per help-centre snippet) Hinge, so free users see intention but can't act on it ([Bumble](https://bumble.com/the-buzz/bumble-advanced-filters)).
- "Figuring it out" options get used to dodge honesty; guides call this a common mistake ([roast.dating](https://roast.dating/blog/tinder-relationship-goals)).
- Bee drew negative public comments ("romance is dead") and expert worries about over-polished profiles ([TNW](https://thenextweb.com/news/bumble-bee-ai-assistant-dating-swipe), [NOW Toronto](https://nowtoronto.com/lifestyle/bumble-bets-on-ai-to-find-love-but-toronto-daters-arent-convinced/)).

---

## 2. Profile editor information architecture

| App | Structure | Controls | Sensitive fields | Visibility per field |
|---|---|---|---|---|
| Hinge | Sections Vitals (age, height, location, ethnicity, family plans, pets, zodiac), Virtues (job, education, religion, hometown, politics), Vices (drinking, smoking, marijuana, drugs) ([Hinge help via search](https://help.hinge.co/hc/en-us/articles/360011053094-How-do-I-edit-my-profile), [guide](https://digitaltrends.com/social-media/swipe-left-dating-apps-politics-social-justice-activism)) | 4–6 photos, 3 prompts required ([Hinge help snippet](https://help.hinge.co/hc/en-us/articles/360011053094-how-do-i-edit-my-profile)) | Politics asked explicitly and can be hidden ([Global Dating Insights](https://www.globaldatinginsights.com/news/hinge-adds-political-preference-section-to-profiles/)); sexuality required but "Prefer Not to Say" allowed ([Hinge help snippet](https://help.hinge.co/hc/en-us/articles/360011063294-How-do-I-change-my-Preferences)) | Checkbox "Visible on Profile" per field; gender toggle reads "Hidden" when off ([Hinge help snippet](https://help.hinge.co/hc/en-us/articles/360011053094-How-do-I-edit-my-profile)) |
| Hinge Prompt Feedback (Jan 2025) | AI review of prompt answers inside the editor, private | Three labels: "Great Answer", "Try a Small Change", "Go a Little Deeper"; never writes text for you ([Hinge press](https://hinge.co/press/prompt-feedback)) | — | — |
| Hinge filter education (2025) | Explains how dealbreakers and "Prefer Not to Say" affect who can see you ([Hinge 2025 recap](https://hinge.co/newsroom/hinge-2025-product-evolution)) | Nudges to widen filters | Honest disclosure of trade-off | — |
| Bumble | Profile guidance with AI tips on bio and prompts, global (Feb 2026); AI Photo Feedback US-only ([Bumble IR](https://ir.bumble.com/news/news-details/2026/Bumble-Announces-Two-New-Features-For-Confidence-and-Clarity-in-Dating-2026-36eaJ_omGR/default.aspx)) | Minimum 4 photos since 2024 redesign ([YouGov/press summary](https://marketingbrew.com/stories/2024/06/05/what-went-wrong-with-bumble-s-rebrand)) | Filters only usable on fields you filled yourself ([Bumble](https://bumble.com/the-buzz/bumble-advanced-filters)) | Gender display toggle (see §3) |
| Bumble 2026 | Testing "chapter-style" profiles beyond photos + short bio ([TechCrunch](https://techcrunch.com/2026/05/05/bumbles-paying-users-are-slipping-as-it-bets-on-an-overhaul-later-this-year/)) | Details not published | — | — |
| Hinge Friend's Take (Jul 2026) | Friends answer a prompt about you via a link (no account needed); link expires after 72 h or 10 responses; you pick up to 3 to show ([Hinge](https://hinge.co/newsroom/friends-take)) | Text, photo, voice or video | — | Owner curates |
| CMB 2.0 (2026) | Adds "Headlines" (short line under the name) next to prompts ([CMB blog](https://ww.coffeemeetsbagel.com/blog/a-new-era-of-intentional-serious-dating-coffee-meets-bagel-worldwide-launches-2.0-version)) | — | — | — |
| Feeld | Onboarding with percentage progress (top right); critique asks for a bar instead because jumps (0→5→37%) are uneven ([Pratt critique](https://ixd.prattsi.org/2025/09/design-critique-feeld/)) | Education page explaining relationship and sexuality terms | — | — |

Grouped rows with icons and right-aligned values, full-screen single-question pickers with Skip, and "How we use this information" sheets are common in these apps but **unverified** here (no screenshots fetched).

**Best pattern:** Hinge's per-field "Visible on Profile" checkbox + "Prefer Not to Say" + an honest note on what hiding costs in matching. Pair it with Hinge-style private, non-generative feedback labels on prompts.

**Users dislike:**
- Mandatory photo minimum raised to four in Bumble's 2024 redesign, which users read as a re-skin that skipped real UX problems ([Marketing Brew](https://marketingbrew.com/stories/2024/06/05/what-went-wrong-with-bumble-s-rebrand)).
- Feeld's uneven progress percentage and non-button-looking secondary CTA ([Pratt critique](https://ixd.prattsi.org/2025/09/design-critique-feeld/)).
- Sexuality is required on Hinge (only an opt-out label), and you cannot write in your own sexuality ([Hinge help snippet](https://help.hinge.co/hc/en-us/articles/36311196515731-Gender-and-Sexuality-on-Profiles)).

---

## 3. Gender and identity

| App | Primary | More specific | Display toggle | Pronouns | Orientation |
|---|---|---|---|---|---|
| Bumble | Man / Woman / Nonbinary | "Add more about your gender": e.g. Intersex man, Trans man, Transmasculine, Man & Nonbinary, Cis man; for nonbinary 21 options incl. Agender, Genderfluid, Two-spirit; catch-all "Tell us if we're missing something" ([Bumble Buzz](https://bumble.com/the-buzz/bumble-gender-options)) | Prompted after choice; can switch any time ([Bumble Buzz](https://bumble.com/the-buzz/bumble-gender-options)); only one identity shown ([Bumble help snippet](https://bumble.com/help/Bumble-包容性-性别-选项)) | Not in the Buzz article | Can share/change any time; "show me" = men, women, nonbinary, two of them, or everyone |
| Hinge | Man / Woman / Non-binary | "Add your gender identity" ([Hinge help snippet](https://help.hinge.co/hc/en-us/articles/36311196515731-Gender-and-Sexuality-on-Profiles)); 50+ options and write-in per 2022 press ([Pink Advocate](https://pinkadvocate.com/2022/02/15/dating-app-hinge-expands-to-offer-over-50-gender-options/)), current count unverified | "Visible on Profile"; toggle reads "Hidden" | Up to **four**, show/hide | Required, "Prefer Not to Say" allowed, no write-in |
| Tinder | Expanded options, tested in select markets ([Tinder help snippet](https://www.help.tinder.com/hc/articles/15668360470669-Gender-Sexual-Orientation)) | Pronouns added 2023 ([TechCrunch](https://techcrunch.com/2023/03/16/tinder-will-now-let-daters-define-their-relationship-type-add-pronouns-to-their-profile)) | Unverified | Yes | Yes |
| Feeld (best-in-class) | 20+ genders and 20+ sexualities "and counting", no change limits ([Feeld FAQ](https://feeld.co/about/faq)) | July 2025: tap-and-hold definitions during setup ([Feeld Raw 2025](https://feeld.co/press/releases/feeld-raw-2025)) | — | — | Reviewer wants write-in, which Feeld lacks ([mindbodygreen](https://mindbodygreen.com/articles/feeld-app-review)) |

**EU / NL privacy (GDPR art. 9):**
- Norway's DPA fined Grindr ~NOK 65m for breaching art. 6(1) and 9(1): data on sexual orientation is special-category, and even being a user of an LGBTQ app counts as such data. Consent was invalid because refusing it meant losing the free app ([EDPB](https://www.edpb.europa.eu/node/2607_en), [TechCrunch](https://techcrunch.com/2021/12/15/grindr-final-gdpr-fine/)).
- In the Netherlands, Stichting Take Back Your Privacy is suing MTCH (Tinder's owner) on behalf of Dutch users, naming sexual orientation, preferences, gender identity and religious belief as the most intimate data at stake ([summons, rechtspraak.nl](https://www.rechtspraak.nl/SiteCollectionDocuments/stichting-take-back-your-privacy-tegen-MTCH-technology-services-limited.pdf)).
- Tinder's Face Check (biometric) only rolls out "where local regulations permit", and in some regions you cannot delete verification data without deleting the account ([Tinder FAQ](https://policies.tinder.com/faq-mandatory-liveness-check/intl)). No EU market was named as of the Oct 2025 expansion ([9to5Mac](https://9to5mac.com/2025/10/23/mandatory-tinder-face-verification-starts-today-as-dating-apps-battle-scambots/)).
- Implication for BeSync: orientation, religion, politics (art. 9 "political opinions") and ethnicity need explicit, separate, revocable consent, and the free app must work without them.

**Best pattern:** Bumble's three-step flow (primary → optional specific identity sheet → "show on profile" toggle) with a "Tell us if we're missing something" row, plus Feeld's tap-and-hold definitions and Hinge's four-pronoun limit.

**Users dislike:**
- Early Bumble nonbinary rollout blocked some nonbinary users from messaging first ([NBC News](https://www.nbcnews.com/pop-culture/viral/bumble-expanded-gender-options-users-say-app-doesnt-allow-nonbinary-pe-rcna37649)).
- No write-in for sexuality on Hinge; no write-in at all on Feeld (see links above).

---

## 4. Likes received

| App | Free user sees | Paid unlock | Categories/filters | Notes/comments on likes | Priority signal |
|---|---|---|---|---|---|
| Hinge | One incoming like at a time ([swipestats](https://www.swipestats.io/blog/hinge-subscription)) | Hinge+ shows all likes; HingeX adds Priority Likes (stay near top for 7 days) | Comment Filter: custom word/emoji list plus AI auto-filter (Mar 2025); filtered likes go to a separate Hidden section, sender is not told ([Hinge](https://hinge.co/press/hidden-words), [TechCrunch](https://techcrunch.com/2024/04/24/hinge-adds-a-filter-for-words-and-phrases-you-want-to-avoid-while-getting-matches/)) | Every like targets a specific photo or prompt; comments **2×** more likely to lead to a date (Hinge data) ([Hinge](https://hinge.co/newsroom/convo-starters)) | Rose: 1 free/week, puts you at the top of their Likes You; Standouts can only be liked with a Rose ([Hinge help via search](https://help.hinge.co/hc/en-us/articles/13721759938835-What-is-the-difference-between-Standouts-and-HingeX)) |
| Bumble | Knows people liked them, can't view profiles ([Bumble help snippet](https://support.bumble.com/hc/en-us/articles/28423161699485-Viewing-who-s-liked-you)) | Premium shows everyone; Premium/legacy Boost can filter Liked You | Filters can hide likes you'd otherwise see ([same](https://support.bumble.com/hc/en-us/articles/28423161699485-Viewing-who-s-liked-you)); category names in brief **unverified** | Compliments: note up to 150 chars on a photo/prompt; now Premium+, 2/week ([Bumble help snippet](https://bumble.com/help/什麼是-compliment), [TechCrunch 2022](https://techcrunch.com/2022/11/30/bumble-message-before-match-feature-compliments/amp)) | SuperSwipe (paid) |
| Tinder | Blurred grid ([TNW 2020](https://thenextweb.com/news/its-painfully-easy-to-see-whos-liked-you-on-tinder-without-paying-for-gold)) | Gold "Likes You"; Top Picks Gold-gated ([Tinder FAQ](https://tinder.com/en-AU/faq), [TechCrunch 2018](https://techcrunch.com/2018/09/11/tinder-launches-its-curated-top-picks-feature-worldwide/)) | — | Super Like | Super Like |
| CMB 2.0 | Likes with messages +30% after June 2026 UI ([CMB blog](https://ww.coffeemeetsbagel.com/blog/a-new-era-of-intentional-serious-dating-coffee-meets-bagel-worldwide-launches-2.0-version)) | Unverified | Unverified | Encourages messages with likes | — |
| Raya | — | Raya+ shows who already liked you ([AOL/PureWow](https://www.aol.com/raya-actually-worth-hefty-price-120000008.html)) | — | — | — |

**Best pattern:** Hinge's "like a specific thing + optional comment" with a user-owned Comment Filter routing unwanted likes to a quiet Hidden folder. For BeSync: show likes unblurred (or at least the note text) for free, sorted by mutual-intention fit rather than by who paid.

**Users dislike:**
- Hinge "rose jail" and paywalled Standouts ([Bustle](https://www.bustle.com/wellness/dating-apps-have-gotten-worse-hinge-tinder-bumble-gen-z-millennials)); only 8 free likes/day felt tight ([CBS](https://www.cbsnews.com/news/hinge-dating-app-review/)).
- Blurred "who liked you" grids are named as a frustrate-into-paying tactic ([CBC](https://www.cbc.ca/lite/story/1.7144810)).
- Distrust that algorithms steer toward paid tiers; Hinge's CEO denies it ([Fortune](https://fortune.com/2024/01/18/hinge-ceo-justin-mcleod-interview-attractiveness-score-algorithm-rose-jail/), [NPR](https://www.npr.org/sections/money/2024/02/13/1228749143/the-dating-app-paradox-why-dating-apps-may-be-worse-than-ever)).

---

## 5. First message / match-to-chat

| App | Who starts | Timer | Starters | Anti-ghosting |
|---|---|---|---|---|
| Bumble (Aug 2026) | **Anyone** can send first; women-first rule ended. 66% of surveyed women preferred men to send first ([TechCrunch](https://techcrunch.com/2026/08/11/bumble-ditches-its-rule-that-kept-men-from-making-the-first-move/)) | 72 h (was 24 h); over half said longer window improved experience | Opening Moves (2024): pre-set questions the match answers ([TechCrunch 2024](https://techcrunch.com/2024/04/30/bumbles-opening-move-feature-takes-the-pressure-off-women-to-come-up-with-a-new-message-every-time/)) | Extend: +24 h, 1 free/day, unlimited on paid ([Bumble](https://bumble.com/the-buzz/bumble-extend-match)); Rematch paid ([Bumble](https://bumble.com/the-buzz/rematch-bumble)); "Suggest a Date" tested in Canada to signal intent to meet when a chat stalls ([Bumble IR](https://ir.bumble.com/news/news-details/2026/Bumble-Announces-Two-New-Features-For-Confidence-and-Clarity-in-Dating-2026-36eaJ_omGR/default.aspx)) |
| Hinge | Liker writes first (the like/comment opens the chat) | None | Convo Starters (Dec 2025, US; UK Feb 2026): three tips per photo/prompt, no copy-paste text, can be switched off ([Hinge](https://hinge.co/newsroom/convo-starters)) | **Your Turn Limits** (global Sept 2024): too many unanswered matches blocks new matches until you reply or end chats; +20% responsiveness in test ([Hinge](https://hinge.co/press/your-turn-limits)). Chat-specific notifications (2025) ([Hinge](https://hinge.co/newsroom/hinge-2025-product-evolution)) |
| Tinder | Either | None | Unverified | Double Date: 25% more messages per match than 1-on-1 ([TechCrunch](https://techcrunch.com/2025/09/10/tinder-evolves-some-features-into-dating-modes/)) |
| CMB 2.0 | Either | Unverified | Topic Suggestions from the match's likes and chat context, editable ([CMB blog](https://ww.coffeemeetsbagel.com/blog/a-new-era-of-intentional-serious-dating-coffee-meets-bagel-worldwide-launches-2.0-version)) | "Real Dates" suggests activities to move offline |
| Breeze (NL) | **No chat at all**: a match is a date; both give availability, Breeze books a partner bar ([App Store NL](https://apps.apple.com/nl/app/breeze-app-voor-%C3%A9chte-dates/id1478108023)) | Location revealed 1 day before ([review](https://imperfectidealist.com/breeze-dating-app-review-nyc/)) | — | Pay per date; only growing app in NL: 26k → 36k dates/month Jul 2025 → Jul 2026 ([NL Times](https://nltimes.nl/2026/08/18/dating-apps-quickly-falling-favor-dutch-users)) |
| Hinge Match Note | — | — | Note must be read before first message ([Hinge](https://hinge.co/press/match-note)) | Sets expectations early (e.g., "I reply slowly, double message me") |

**Best pattern:** Hinge's Your Turn Limits (cap on open "your turn" chats) combined with profile-anchored, non-generative starter tips. A soft timer (Bumble's 72 h + one free extend) adds focus without panic.

**Users dislike:**
- Women-first was Bumble's founding idea; dropping it after 66% asked is now framed as a product reset amid a 21% fall in paying users ([TechCrunch](https://techcrunch.com/2026/05/05/bumbles-paying-users-are-slipping-as-it-bets-on-an-overhaul-later-this-year/)).
- Breeze: few matches for some, "£10 per date is a lot", and no-shows/cancellations ([Global Dating Insights](https://www.globaldatinginsights.com/featured/breeze-sees-growing-but-gradual-success-after-london-expansion/), [Trustpilot](https://au.trustpilot.com/review/breeze.social), [review](https://imperfectidealist.com/breeze-dating-app-review-nyc/)).
- Dutch academics warn Gen Z increasingly rejects AI chat helpers ([NL Times](https://nltimes.nl/2026/08/18/dating-apps-quickly-falling-favor-dutch-users)).

---

## 6. In-chat safety menu

| App | Date sharing | Pre-send nudge | Recipient nudge / blur | Menu actions | Verification | Other |
|---|---|---|---|---|---|---|
| Tinder | Share My Date (Apr 2024): link with match name, place, time, note; up to 30 days ahead; editable; recipients need no account ([TechCrunch](https://techcrunch.com/2024/04/21/tinder-gets-a-share-my-date-feature-for-users-to-send-date-plans-to-their-curious-friends)) | "Are You Sure?" cut inappropriate language >10% in test ([Match Group](https://mtch.com/?p=1691)); LLM upgrade 2026 ([Mediaweek](https://www.mediaweek.com.au/tinder-unveils-biggest-product-overhaul-in-years-at-sparks-2026-keynote)) | "Does This Bother You?" raised reports 46% ([Axios](https://www.axios.com/2021/05/20/tinder-offensive-messages)); 2026: auto-blurs disrespectful messages | Unmatch; report possible even after unmatch since 2020 ([TechCrunch](https://techcrunch.com/2020/12/07/tinder-makes-it-easier-to-report-bad-actors-using-unmatch-to-hide-from-victims)) | Face Check mandatory for new users in 7 countries + California (Oct 2025) ([9to5Mac](https://9to5mac.com/2025/10/23/mandatory-tinder-face-verification-starts-today-as-dating-apps-battle-scambots/)); 3-min video speed dating for photo-verified users in test 2026 ([Mediaweek](https://www.mediaweek.com.au/tinder-unveils-biggest-product-overhaul-in-years-at-sparks-2026-keynote)) | Noonlight emergency button (US) still in help centre ([Tinder help](https://www.help.tinder.com/hc/en-us/articles/360039260031)); Garbo background checks ended ([Engadget](https://engadget.com/tinder-is-losing-the-tool-it-uses-for-background-checks-210539913.html)) |
| Bumble | Share Date, free, edit in real time ([Bumble Buzz](https://bumble.com/the-buzz/bumble-dating-features)) | "Review Before You Send": ~40% edited after alert | Private Detector blurs nudes; view / block / report choice; open-sourced 2022 ([TechCrunch](https://techcrunch.com/2022/10/24/bumble-open-sourced-its-ai-that-detects-unsolicited-nudes/)) | Unmatch; Block & Report ([Bumble safety](https://support.bumble.com/hc/en-us/sections/28055531417501-Safety)) | ID verification via Veriff (Mar 2025), badge, ask match to verify, "Verified profiles only" filter ([TechCrunch](https://techcrunch.com/2025/03/17/bumble-heightens-safety-measures-with-new-id-verification-feature/), [Biometric Update](https://www.biometricupdate.com/202503/bumble-adds-veriff-id-verification)) | Deception Detector auto-blocks ~95% of spam/fake accounts in test ([Bumble Buzz](https://bumble.com/the-buzz/bumble-deception-detector)) |
| Hinge | Unverified | "Are You Sure?" (early 2025) | "Did This Bother You?" + Comment Filter ([Hinge](https://hinge.co/newsroom/hinge-2025-product-evolution)) | Three-dot menu: **Hide** (reversible), Report, Unmatch (permanent); report after unmatch via Unmatch List ([Hinge help snippets](https://help.hinge.co/hc/en-us/articles/26848748680851-How-Can-I-Hide-a-Chat-Conversation), [Hinge](https://help.hinge.co/hc/en-us/articles/47066375568787-How-do-I-Report-Someone-After-We-ve-Unmatched)) | Unverified | **We Met**: days after numbers are exchanged, asks if you met and want to see them again; never shared with matches; can report via it ([Hinge help snippet](https://help.hinge.co/hc/en-us/articles/360010692913-What-is-We-Met)). Content-level moderation: only violating item removed, user told why (Sept 2025) |
| Hily | — | Consent Guard (Oct 2025): explicit content needs recipient opt-in before delivery ([Global Dating Insights](https://www.globaldatinginsights.com/featured/hily-emphasizes-human-intelligence-rather-than-ai-in-dating-apps/)) | Blur explicit images | — | — | — |
| Breeze | Dates at partner bars with staff ([App Store](https://apps.apple.com/us/app/id1478108023)) | — | — | — | All users screened ([same](https://apps.apple.com/us/app/id1478108023)) | — |

The order and colour of Unmatch / Block / Report in each menu is **unverified** (no screenshots fetched).

**Best pattern:** One "Safety" sheet in chat: Share Date (no-account link, editable) at top; Hide (reversible) → Unmatch → Report as escalating, clearly worded steps; Report still reachable after unmatch; a Hinge-style "Did you meet?" check-in later.

**Users dislike:**
- Unexplained bans and slow support dominate Hinge Trustpilot reviews ([Trustpilot](https://ie.trustpilot.com/review/hinge.co), [CBS](https://www.cbsnews.com/news/hinge-dating-app-review/)).
- Mandatory face scans raise privacy concerns, and data can't be deleted separately in some regions ([Tinder FAQ](https://policies.tinder.com/faq-mandatory-liveness-check/intl)).

---

## 7. Full profile view layout

| App | Hero | Badges | Body order | Location | Block/report placement |
|---|---|---|---|---|---|
| Hinge | First photo | Unverified | Photos interleaved with 3 prompts; vitals block; content is prompt-driven ([Hinge help snippet](https://help.hinge.co/hc/en-us/articles/360011053094-How-do-I-edit-my-profile), [roast.dating](https://roast.dating/blog/how-to-make-a-good-hinge-profile)). Each photo/prompt has its own like button ([swipestats](https://www.swipestats.io/blog/hinge-or-bumble)) | Unverified | Three dots top right of profile ([Hinge safety snippet](https://help.hinge.co/hc/en-us/articles/360010851434-I-need-to-report-something-thathappened-on-Hinge)); bottom-of-profile placement **unverified** |
| Tinder (2023–2026) | Edge-to-edge photos (2023), "fuller photo display" (2026) ([Engadget](https://www.engadget.com/tinder-profiles-just-got-a-rizz-first-redesign-131015062.html), [Mediaweek](https://www.mediaweek.com.au/tinder-unveils-biggest-product-overhaul-in-years-at-sparks-2026-keynote)) | Profile badges ([Tinder help NL](https://www.help.tinder.com/hc/nl/articles/14082909371917-Profielbadges)); Relationship Goal badge | Info tags (zodiac, drinking, love language), prompts, quizzes | "Lives in"/"km away" labels **unverified** | Unverified |
| Bumble | Unverified | ID/photo-verified badge ([TechCrunch](https://techcrunch.com/2025/03/17/bumble-heightens-safety-measures-with-new-id-verification-feature/)); interest badges ([Bumble](https://bumble.com/the-buzz/filter-by-interest-badges)); intention badges | Chapter-style profiles in test 2026 ([TechCrunch](https://techcrunch.com/2026/05/05/bumbles-paying-users-are-slipping-as-it-bets-on-an-overhaul-later-this-year/)) | Unverified | Unverified |
| Hinge Friend's Take | — | — | Up to 3 friend reflections shown on profile ([Hinge](https://hinge.co/newsroom/friends-take)) | — | — |
| CMB 2.0 | — | — | Headline under name; profile reading time +21% after 2026 redesign ([CMB blog](https://ww.coffeemeetsbagel.com/blog/a-new-era-of-intentional-serious-dating-coffee-meets-bagel-worldwide-launches-2.0-version)) | — | — |

**Best pattern:** Hinge's interleaving (photo → prompt → photo → facts) where every block is individually likeable, so a profile reads as a story and gives the first message a hook. Hinge says text-prompt likes were 47% more likely to lead to a date than photo likes in 2024 ([Hinge](https://hinge.co/press/prompt-feedback)).

**Users dislike:**
- Tinder's 2023 redesign was read by some as putting the focus back on looks ([Gadget Hacks](https://smartphones.gadgethacks.com/news/tinders-new-update-puts-emphasis-looks-0178883)).
- Distance readings called "never accurate" in an App Store review (anecdotal, seen via search snippet) ([App Store](https://apps.apple.com/sg/app/id547702041)).

---

## 8. Visual design language 2025–2026

| App | Type | Colour | Imagery / motion | Dark mode | Recognition |
|---|---|---|---|---|---|
| Hinge | Serif for explanatory onboarding text, sans for profiles and chat; bespoke sans logotype; type puts focus on written answers ([Design Week](https://www.designweek.co.uk/hinge-redesigns-to-get-people-off-dating-apps/)) | Primary black and white, deliberately not absolute for an organic feel ([Hinge brand](https://hinge.co/brand)) | Illustrative edge ([It's Nice That](https://www.itsnicethat.com/news/hinge-rebrand-less-addictive-graphic-design-100419)) | Not supported per an undated third-party source (**unverified**) | Seen as the "sober elder sibling" of brasher apps ([Medium critique](https://medium.com/8px-magazine/digital-dating-and-design-analysis-of-hinge-7bf2e9faa087)) |
| Tinder (rebrand 2026, Porto Rocha) | All-caps TINDER wordmark; sources disagree whether new headline face is serif ([Creative Review](https://www.creativereview.co.uk/porto-rocha-reveals-first-tinder-rebrand-in-a-decade/), [Creative Bloq](https://www.creativebloq.com/design/branding/tinder-gets-a-dramatically-different-new-look-to-connect-with-gen-z)) | Expanded palette with blues and greens | Mixed imagery (anime, oil painting, memes); copy "happily TBD" | Yes, since 2023 ([Engadget](https://www.engadget.com/tinder-profiles-just-got-a-rizz-first-redesign-131015062.html)) | Critics: "brave, fresh" but lacks finished thought ([Creative Bloq](https://www.creativebloq.com/design/branding/is-the-tinder-rebrand-a-total-success-not-everyone-is-so-sure)) |
| Tinder app UI 2026 | — | — | Fuller photos, "cleaner interface" (no specifics) ([Mediaweek](https://www.mediaweek.com.au/tinder-unveils-biggest-product-overhaul-in-years-at-sparks-2026-keynote)); Liquid Glass like/nope bar reported in one search summary (**unverified**) | — | — |
| Bumble (2024) | Bolder fonts, new logo ([Entrepreneur](https://entrepreneur.com/business-news/bumble-redesigns-app-with-updated-algorithm-first-moves/473465)) | Yellow | — | Unverified | Seen as a re-skin ([Marketing Brew](https://marketingbrew.com/stories/2024/06/05/what-went-wrong-with-bumble-s-rebrand)) |
| Feeld | Custom amorphous typeface (Made Thought) | — | Instrument redesign: "more expressive and cohesive" ([Instrument](https://www.instrument.com/work/feeld-app)) | Unverified | Fast Company Innovation by Design 2024 winner, graphic design ([Fast Company](https://www.fastcompany.com/91128467/made-thought-innovation-by-design-2024)) |
| Hily | 2024 identity relaunch with O0 studio | — | — | — | Red Dot Brand Design Identity, Dec 2025 (press release, not app UI) ([EIN Presswire](https://www.einpresswire.com/article/872142153/hily-dating-app-wins-red-dot-design-award)) |

Haptics and motion specs for any app: **unverified** (no public sources found).

**Most premium/modern:** Hinge, for restraint: near-black/white palette, serif + sans pairing, type serving the written answers ([Design Week](https://www.designweek.co.uk/hinge-redesigns-to-get-people-off-dating-apps/), [Hinge brand](https://hinge.co/brand)). Feeld has the only recent major design award for a dating brand found here ([Fast Company](https://www.fastcompany.com/91128467/made-thought-innovation-by-design-2024)).

**Users dislike:**
- Rebrands that change paint but not experience (Bumble 2024) ([Marketing Brew](https://marketingbrew.com/stories/2024/06/05/what-went-wrong-with-bumble-s-rebrand)).
- Unfamiliar icons (Feeld's sun "Ping") versus learned symbols like Hinge's rose ([Pratt critique](https://ixd.prattsi.org/2025/09/design-critique-feeld/)).

---

## 9. Trust and wellbeing features that stand out (2025–2026)

| Feature | App | What it does | Reception |
|---|---|---|---|
| Prompt Feedback | Hinge, Jan 2025 | Private AI tips, three levels, no ghost-writing ([Hinge](https://hinge.co/press/prompt-feedback)) | 63% of daters said they struggle with what to write (Hinge survey) |
| Match Note | Hinge, Feb 2025 | 255-char private note read before chat ([Hinge](https://hinge.co/press/match-note)) | ~2 in 3 of 2,000+ testers said it helped them show up authentically ([Hinge](https://hinge.co/newsroom/hinge-2025-product-evolution)) |
| Your Turn Limits | Hinge, 2024 | Caps unanswered chats ([Hinge](https://hinge.co/press/your-turn-limits)) | +20% responsiveness; 48% said it focused them on quality |
| Friend's Take | Hinge, Jul 2026 | Friends vouch on your profile ([Hinge](https://hinge.co/newsroom/friends-take)) | Too new for reception data |
| Content-level moderation | Hinge, Sept 2025 | Remove only the violating item, explain why, keep account standing ([Hinge](https://hinge.co/newsroom/hinge-2025-product-evolution)) | Addresses ban complaints |
| Discover | Bumble | Daily most-compatible picks, free ([Bumble](https://bumble.com/the-buzz/bumble-dating-features)) | Unverified |
| ID verification + filter | Bumble, Mar 2025 | Veriff ID, badge, filter ([TechCrunch](https://techcrunch.com/2025/03/17/bumble-heightens-safety-measures-with-new-id-verification-feature/)) | Positive press; filter mixes photo- and ID-verified ([Bumble help snippet](https://bumble.com/help/id-verification)) |
| Snooze | Bumble | Hide profile 24 h / 72 h / week / indefinitely, optional away status ([Bumble](https://bumble.com/the-buzz/bumble-snooze-mode)) | Subscription keeps billing while snoozed ([Bumble help snippet](https://support.bumble.com/hc/en-us/articles/28537106111261)) |
| Bee AI matchmaker | Bumble, pilot 2026 | AI interview → curated intro with "why you match"; swipe phase-out in select markets Q4 2026 ([TechCrunch](https://techcrunch.com/2026/03/12/bumble-introduces-an-ai-dating-assistant-bee/)) | Negative social reaction; expert scepticism ([NOW Toronto](https://nowtoronto.com/lifestyle/bumble-bets-on-ai-to-find-love-but-toronto-daters-arent-convinced/)) |
| Double Date / Modes | Tinder, 2025 | Pair with a friend, match pairs ([TechCrunch](https://techcrunch.com/2025/09/10/tinder-evolves-some-features-into-dating-modes/)) | +25% messages per match (Tinder data) |
| Chemistry + Camera Roll scan | Tinder, 2025–2026 | Opt-in AI reads questions and photos for curated daily matches ([Mediaweek](https://www.mediaweek.com.au/tinder-unveils-biggest-product-overhaul-in-years-at-sparks-2026-keynote)) | Privacy concerns in coverage ([AOL](https://www.aol.com/articles/tinder-ai-scan-users-photos-181605701.html)) |
| Face Check | Tinder, 2025 | Mandatory liveness for new users in some markets ([9to5Mac](https://9to5mac.com/2025/10/23/mandatory-tinder-face-verification-starts-today-as-dating-apps-battle-scambots/)) | Biometric data concerns |
| Consent Guard | Hily, Oct 2025 | Opt-in before explicit content ([Global Dating Insights](https://www.globaldatinginsights.com/featured/hily-emphasizes-human-intelligence-rather-than-ai-in-dating-apps/)) | "Human intelligence" positioning |
| CMB 2.0 | CMB, 2026 | ML mutual-compatibility, Topic Suggestions, Real Dates ([CMB blog](https://ww.coffeemeetsbagel.com/blog/a-new-era-of-intentional-serious-dating-coffee-meets-bagel-worldwide-launches-2.0-version)) | Company stats only |
| Offline-first | Breeze (NL), Thursday | Breeze: no chat, booked dates; Thursday shut its app for events ([City AM](https://www.cityam.com/?p=2296926)) | Breeze growing in NL while Tinder −14%, Bumble −9% users ([NL Times](https://nltimes.nl/2026/08/18/dating-apps-quickly-falling-favor-dutch-users)) |

**Best pattern:** Hinge's bundle (Match Note + Your Turn Limits + We Met + Prompt Feedback) is the clearest "serious and kind" system: each piece pushes honesty or follow-through without generating fake text.

**Users dislike:**
- AI-heavy matchmaking and photo scanning (Bee, Chemistry) see pushback; NL academics expect AI features to backfire with Gen Z ([NL Times](https://nltimes.nl/2026/08/18/dating-apps-quickly-falling-favor-dutch-users)).
- Monetised visibility (Roses, Priority Likes, Rematch) reads as pay-to-be-seen ([Bustle](https://www.bustle.com/wellness/dating-apps-have-gotten-worse-hinge-tinder-bumble-gen-z-millennials)).

---

## Top 15 opportunities for a serious-relationship app (ranked by impact)

1. **Free, unblurred likes with notes.** Every competitor paywalls "who liked you"; it is the most-cited frustration ([CBC](https://www.cbc.ca/lite/story/1.7144810), [Bustle](https://www.bustle.com/wellness/dating-apps-have-gotten-worse-hinge-tinder-bumble-gen-z-millennials)). Showing likes free is a visible no-dark-pattern promise.
2. **Date-first bridge for NL.** Breeze is the only growing app in NL ([NL Times](https://nltimes.nl/2026/08/18/dating-apps-quickly-falling-favor-dutch-users)). Add a "Suggest a date" step (Bumble is testing one: [Bumble IR](https://ir.bumble.com/news/news-details/2026/Bumble-Announces-Two-New-Features-For-Confidence-and-Clarity-in-Dating-2026-36eaJ_omGR/default.aspx)) with time slots and venue type, without removing chat.
3. **Open-chat cap (Your Turn Limits).** Proven +20% responsiveness ([Hinge](https://hinge.co/press/your-turn-limits)); fits a ghost-free brand.
4. **Two-choice intentions + free intention filter + periodic re-confirm.** Combine Bumble's 2 picks, Tinder's check-in ([TechCrunch](https://techcrunch.com/2022/12/14/tinder-launches-relationship-goals-feature)), and give the filter free.
5. **Match Note equivalent.** A private note read before the first message ([Hinge](https://hinge.co/press/match-note)) suits dealbreakers like kids, faith, sobriety.
6. **GDPR-first sensitive fields.** Separate explicit consent for orientation, religion, politics, ethnicity; app must work fully without them ([EDPB Grindr](https://www.edpb.europa.eu/node/2607_en)); a short "How we use this" line per field; Dutch litigation risk is live ([rechtspraak.nl](https://www.rechtspraak.nl/SiteCollectionDocuments/stichting-take-back-your-privacy-tegen-MTCH-technology-services-limited.pdf)).
7. **Per-field visibility + honest trade-off copy.** Hinge-style "Visible on profile" plus a note on how hiding affects matching ([Hinge 2025](https://hinge.co/newsroom/hinge-2025-product-evolution)).
8. **Like-a-specific-thing with optional comment.** Comments double date likelihood ([Hinge](https://hinge.co/newsroom/convo-starters)); include a user-owned comment word filter ([Hinge](https://hinge.co/press/hidden-words)).
9. **One chat safety sheet.** Share Date link (no account needed, editable) + Hide → Unmatch → Report, report still possible after unmatch ([Tinder](https://techcrunch.com/2024/04/21/tinder-gets-a-share-my-date-feature-for-users-to-send-date-plans-to-their-curious-friends), [TechCrunch 2020](https://techcrunch.com/2020/12/07/tinder-makes-it-easier-to-report-bad-actors-using-unmatch-to-hide-from-victims)).
10. **"Did you meet?" check-in.** Private, feeds matching, doubles as a report route ([Hinge We Met](https://help.hinge.co/hc/en-us/articles/360010692913-What-is-We-Met)).
11. **Pre-send and recipient nudges.** "Review before you send" (~40% edited: [Bumble](https://bumble.com/the-buzz/bumble-dating-features)) and blur-with-choice for images ([Bumble Private Detector](https://techcrunch.com/2022/10/24/bumble-open-sourced-its-ai-that-detects-unsolicited-nudes/)), consent before explicit content ([Hily](https://www.globaldatinginsights.com/featured/hily-emphasizes-human-intelligence-rather-than-ai-in-dating-apps/)).
12. **Optional ID verification with badge and filter, no forced biometrics.** Bumble's opt-in model ([TechCrunch](https://techcrunch.com/2025/03/17/bumble-heightens-safety-measures-with-new-id-verification-feature/)) avoids Face Check's EU friction ([Tinder FAQ](https://policies.tinder.com/faq-mandatory-liveness-check/intl)).
13. **Non-generative profile coaching.** Three-level labels, never writes for you ([Hinge](https://hinge.co/press/prompt-feedback)); matches NL scepticism of AI ([NL Times](https://nltimes.nl/2026/08/18/dating-apps-quickly-falling-favor-dutch-users)).
14. **Inclusive identity flow with definitions.** Primary → specific sheet → show toggle, "Tell us if we're missing something" ([Bumble](https://bumble.com/the-buzz/bumble-gender-options)), tap-to-define ([Feeld](https://feeld.co/press/releases/feeld-raw-2025)), up to 4 pronouns ([Hinge](https://help.hinge.co/hc/en-us/articles/36311196515731-Gender-and-Sexuality-on-Profiles)).
15. **Pause that also pauses billing; transparent moderation.** Bumble's Snooze keeps charging ([Bumble help snippet](https://support.bumble.com/hc/en-us/articles/28537106111261)); Hinge's item-level removal with a reason ([Hinge](https://hinge.co/newsroom/hinge-2025-product-evolution)) answers the ban complaints ([Trustpilot](https://ie.trustpilot.com/review/hinge.co)).
