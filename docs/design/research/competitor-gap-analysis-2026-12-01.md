# Competitor gap analysis, round 3 (2026-12-01)

**Trigger.** On 2026-12-01 the owner shared 11 screenshots of the current Bumble Android app and asked for a careful analysis. They also asked for the same analysis of the other strong apps, based on current data, to find where BeSync is weak, and to close every gap with a design that goes beyond all of them.

**Inputs.**
- **The 11 Bumble screens.** They are kept outside the repo because they show real people.
  1. Looking-for picker
  2. Profile field list
  3. Star-sign picker
  4. Gender: three primary choices
  5–7. Gender: "Add more about your gender" sheets for man, woman and nonbinary
  8. Liked You
  9. Empty chat with the first-message card
  10. Chat menu
  11. Full profile
- **Market research.** [`competitor-ui-2026-12-01.md`](competitor-ui-2026-12-01.md) covers Hinge, Bumble, Tinder, The League, Coffee Meets Bagel, Hily, Raya, Feeld and Breeze. Every claim is sourced.
- **BeSync code inventory.** A read-only scan of develop at d569795.
- **BeSync screens.** Captured on Expo web at 390×844 on 2026-12-01 with the local demo data: Discover story, Likes, Chats, thread and menu, Profile tab, completeness, the editor, the goal and gender sheets, and Preview.
- **Earlier rounds.** [`bumble-gap-analysis-2026-11-30.md`](bumble-gap-analysis-2026-11-30.md) became T-206..T-213, and [`best-in-class-spec-2026-11-30.md`](../best-in-class-spec-2026-11-30.md) remains the visual bar. This round covers only what those rounds missed.

**Status** per row: **have** (as good as or better than Bumble), **partial** or **missing**.

## 1. What changed in the market (2025–2026)

- **Bumble.**
  - Bumble dropped "women message first" in August 2026. Anyone can now send the first message, and a new match has 72 hours to start.
  - Bumble plans to phase out swiping in some markets from Q4 2026 and replace it with an AI matchmaker ("Bee"). Public reaction to Bee was mostly negative.
  - Paying users fell 21% year on year.
- **The Dutch market.** Tinder users fell 14% and Bumble users 9%. Only Breeze (date-first, no chat) is growing.
  - Dutch users are sceptical of AI helpers.
  - BeSync's "calm, human, serious" position is the right one. AI may coach, but it never writes for the user or replaces their choices.
- **Hinge.** Hinge has the strongest "serious and kind" feature set:
  - Your Turn Limits
  - Match Note
  - We Met
  - Prompt Feedback, which labels a prompt answer and never writes the text
  - Moderation that removes only the item that broke the rules and gives the reason
- **Paywalled likes.** Every big app paywalls "who liked you", and it is the complaint users cite most often. BeSync shows likes free and unblurred (T-221), which is the most visible way it is different.
- **Privacy risk in NL.** GDPR article 9 is a live risk here: the Grindr fine, and the Dutch class action against Match Group. Identity, orientation, religion and politics need separate, explicit, optional consent.

## 2. Screen-by-screen: Bumble vs BeSync

### 2.1 Looking for (screen 1)
| Bumble | BeSync today | Status |
|---|---|---|
| Up to 2 choices ("You can choose 1 or 2 options"): long-term, open to seeing where it goes, marriage, something casual, life partner, ethical non-monogamy. Big rows with checkboxes, pinned "Save and close" | One value (`Profile.datingMode`, 6 options with a one-line description each). The sheet has clear rows and a check. Life partner and Figuring it out are better wording than Bumble's | partial |
| — | The sheet is taller than the screen with no scroll hint, so the 6th option is hidden. The sheet's top edge settles about 30 px higher after it opens, so a fast tap can hit the wrong row | partial |

**BeSync goes further.**
- Allow 1 or 2 goals. The first is the main one, shown on the hero; the second shows as a quiet chip.
- The intention filter matches on any of a person's goals and stays free, dealbreaker included (T-228 decision).
- Every 90 days, one calm "Still looking for a life partner?" card with Yes / Update. Tinder asks this every week, which is too often. Keeping intentions current is what makes a serious app work.
- No "Marriage" option: "Life partner" already covers it with fewer words, and Bumble's two overlap.
- "Ethical non-monogamy" is an owner decision. It is out of scope for a serious-monogamy positioning unless the owner wants it.

### 2.2 Profile field list (screens 2, 3)
| Bumble | BeSync today | Status |
|---|---|---|
| Grouped rows, line icon, label, value on the right or "Add", chevron. A "How we use this information" link above the sensitive group | Same pattern (T-219): grouped cards, icons, value or "Add", a Hidden chip on hidden fields. "How we use this" exists for religion and politics | **have** |
| Single-question full screens (star sign) with a centred icon, big rows and Skip | Bottom sheets with descriptions; fields save one at a time with rollback | **have** (sheets are faster) |
| Long values fit ("Something casual") | "Long-term r…" is cut off in the row | partial |

### 2.3 Gender and identity (screens 4–7)
| Bumble | BeSync today | Status |
|---|---|---|
| Woman / Man / Nonbinary, then an optional "Add more about your gender" sheet: 5 identities for man, 5 for woman and 10+ for nonbinary, plus "Tell us if we're missing something" | 4 options (man, woman, non-binary, prefer not to say). Free text in the DB (max 50). No more specific identity | partial |
| "Shown on your profile" toggle with a "Shown as: Man" preview | No toggle; gender is never shown on the card anyway | partial |
| Pronouns (Hinge: up to 4), orientation (optional, tap-to-define on Feeld) | None | missing |
| **Who you want to see** (gender preference): every app asks this at sign-up | **Not found anywhere.** Discovery never filters by gender preference (checked in `connection/`: no `interestedIn` or similar). Anyone can be shown anyone | **missing (P0)** |

**BeSync goes further.**
- Bumble's three-step flow: primary choice, then an optional more specific identity, then a show-on-profile toggle with a live "Shown as" preview.
- Optional pronouns, up to 4.
- "Tell us if we're missing something" sends a short note to support. It is not stored on the profile.
- Every identity term can be tapped for a one-line definition, as on Feeld.
- Orientation is optional and needs its own explicit consent (art. 9). It is hidden by default and never used for ads or analytics.
- **"Show me"** is required at onboarding (Women / Men / Nonbinary people / Everyone, more than one allowed) and can be changed in Settings. It is mutual: you see someone only if each of you fits what the other wants to see.

### 2.4 Liked You (screen 8)
| Bumble | BeSync today | Status |
|---|---|---|
| Category chips with counts: "Really into you", Notes, All, Nearby, Recent | No categories. Free users get one like at a time, unblurred; Premium gets the full list | partial |
| A one-line context banner ("They're selective…") | Each like says what was liked ("Liked your photo") and shows the note | partial |
| Full-width photo cards with name, age, verified badge and up to 2 interest chips | Stream card, one at a time | **have** (calmer) |
| Paywalled for free users | Free and unblurred | **have**, and better |
| — | Sync Signals people received never show in Likes; they are only under Profile → Sync Signals (T-225 follow-up) | missing |

**BeSync goes further.**
- Chips: All · With a note · Sync Signals · Nearby · New, with counts that hide when zero.
- Received Sync Signals and notes come first, because they show effort.
- A context line on the card: "Liked your prompt about Sundays".
- Free users keep seeing every like. Premium adds the whole list at once and sorting, never the right to see who liked you.

### 2.5 Match to first message (screen 9)
| Bumble | BeSync today | Status |
|---|---|---|
| Empty chat with a big avatar, name, verified badge and "72 hours left to message" | An opening-context card: the Sync Signal or note they sent, quoted with the photo. "Say hi to Noor". The time limit is not shown | partial |
| A card saying "You get one message to start", with 3 topic chips (Background, Favorite restaurant, Ideal first date) | One starter chip, built from what was liked. On a 390 px screen the chip runs past the right edge and is cut off | partial |
| Camera, GIF, video call, voice | Voice only | partial (GIFs and video later) |

**BeSync goes further.**
- Keep the opening-context card; it is better than Bumble's empty avatar.
- Add a quiet line under the name: "2 days to say hi · then the match closes kindly". Plain time, no ticking countdown.
- Show 3 starter chips built from *their* profile (a prompt, a shared interest, a "You two" item). They wrap onto more lines and never cut off. Tapping a chip puts editable text in the composer and never sends it.
- Match Note (Hinge): an optional private note the other person reads before the first message, for example "I don't drink" or "I'm a single parent".

### 2.6 Chat menu (screen 10)
| Bumble | BeSync today | Status |
|---|---|---|
| Open Share Date · Did you meet? · Unmatch · Report (red) | Close kindly · Report · Block (red). A date planner with a safety check-in sits behind the calendar icon | partial |
| Share Date: send date details to a friend | Check-in exists; no shareable link | partial |
| Did you meet? | Not found (only "I met someone" in Close kindly) | missing |
| Unmatch | Only as Close kindly (with a message) or Block | partial |

**BeSync goes further.**
- One safety sheet, in an order that escalates:
  1. Share my date: a link for a friend that needs no account, can be edited and expires after the date.
  2. Did you meet?: private. It feeds matching and is a quiet route to report.
  3. Close kindly.
  4. Unmatch: quiet, no message.
  5. Report.
  6. Block (danger).
- You can still report after unmatching.
- An "Are you sure?" nudge before sending (exists).
- A user-owned Hidden words list that filters notes on likes and first messages.

### 2.7 Full profile (screen 11)
| Bumble | BeSync today | Status |
|---|---|---|
| Hero badges "New here" and "Photo verified" | A verified badge exists; no "New here" | partial |
| Bio, About me (3 facts and Show more), a 2-column Lifestyle grid, interests, prompts, photos in between | Same order and groups (T-207): Basics and Lifestyle groups, favourite interest, values, causes, "You two" card | **have** |
| A location card at the end: "75 miles away, Groningen · Lives in Groningen" | City in the vitals row near the top; nothing at the end | partial |
| Block and Report as centred text at the end | A quiet Report and Block row with a sentence each (T-227 is redesigning this) | **have** (T-227 makes it better) |

## 3. Defects found in BeSync during this pass
1. **SegmentedControl** (Edit | Preview): the selected pill runs about 15 px past the right edge of the track.
2. **Bottom sheets**: the dimmed overlay does not cover the header (the editor header stays bright). The sheet's top edge settles about 30 px higher after it opens.
3. **Chat starter chip**: on a 390 px screen it is cut off at the right edge.
4. **Editor rows**: long values are cut off ("Long-term r…"). The value should wrap to a second line, or the label should shrink.
5. **Discover**: the "You can like 10 people a day" tip sits on top of the hero photo and the header.
6. **Chats**: with only new matches, the area below them is a large blank space with no line explaining what comes next.
7. **Relationship-goal sheet**: the 6th option is below the fold with no sign that the list scrolls.

## 4. Where BeSync is already ahead (keep it and show it)
- Likes are free and unblurred. Every competitor paywalls them.
- The opening-context card quotes what started the match.
- The live result count in Filters, and a fair, enforced free/Premium split (T-228).
- Close kindly, the kindness nudge and Your Turn caps.
- Grouped editor rows with saving one field at a time, Preview, and a completeness ring with free daily counters on the Profile tab. T-213's scope is already visible on develop, so it needs a check, not a build.

## 5. Plan (new ledger tasks T-229..T-236)
| Task | Scope | Size | Priority |
|---|---|---|---|
| T-229 | **Show me (gender preference), mutual.** Onboarding step, Settings row, discovery/feed/count/likes filter, migration, specs | L | **P0, before the closed beta** |
| T-230 | **Identity v2.** Primary + specific identity sheet, "missing something" note to support, show-on-profile toggle with "Shown as", up to 4 optional pronouns, optional orientation with its own art. 9 consent (hidden by default), tap-to-define | L | P1 |
| T-231 | **Intentions v2.** 1 or 2 goals (array + migration), main goal on the hero, filter matches any, mutual dealbreaker, 90-day "still true?" card | L | P1 |
| T-232 | **First message v2.** Calm time-left line, 3 profile-based starter chips that wrap, optional Match Note | M | P1 |
| T-233 | **Chat safety sheet v2.** Share-my-date link, Did you meet?, Unmatch, report after unmatch, Hidden words | L | P1 |
| T-234 | **Likes v2.** Category chips with counts, Sync Signals and notes first, a context line on each card (closes the T-225 follow-up) | M | P2 |
| T-235 | **Profile story finish.** "New here" badge, end-of-profile location card ("Lives in Amsterdam · 4 km away") | S | P2 |
| T-236 | **Visual defect sweep.** Items 1–7 in §3 | S | **P0, quick win** |

Out of scope for now (recorded):
- AI matchmaker / "Bee": NL users are sceptical.
- GIFs and video calls.
- Travel mode.
- Ethical non-monogamy as an intention (owner decision).
- A date-first "Suggest a date" step (the Breeze lesson). It builds on the existing date planner and is a candidate for after the beta.
