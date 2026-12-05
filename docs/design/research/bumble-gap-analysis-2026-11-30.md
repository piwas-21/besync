# Competitor gap analysis — Bumble screens, 2026-11-30

Trigger: the owner shared 14 screenshots of the current Bumble Android app and asked us to find every detail where BeSync falls behind in design, features or promise, and to plan how BeSync goes further.

Method:
- Each screenshot was read screen by screen.
- Two read-only code audits checked every observed pattern against BeSync's code: discover, filters and the data model; then the editor, settings, help, chat and monetisation.
- Status per row: **have** (as good or better), **partial**, **missing**.
- Rows marked "BeSync goes further" describe the target. We copy no branding, wording or artwork: only the interaction pattern, and only where it serves the user.

Related: `ux-bug-audit-2026-11-30.md` (principles 1–10 still apply), `docs/tasks/T-204.md` (new profile editor).

## 1. What Bumble does well, and where BeSync stands

### 1.1 Profile card (People / Discover)

| # | Bumble pattern | BeSync today | Status |
|---|----------------|--------------|--------|
| P1 | Hero photo with name and age, then a "things in common" strip with up to three shared chips | One shared chip on the hero scrim (`features/discover/StoryHero.tsx:43-98`, `whyYouTwo.ts:185`); the full "Why you two" card sits lower | partial |
| P2 | "About me" as icon chips: height, exercise, education, drinking, smoking, gender, kids, star sign | Flat About-me list; no cannabis; languages and looking-for are word sections, not chips (`features/profileDetails/display/detailsModel.ts:40-65`) | partial |
| P3 | "I'm looking for" as one clear chip | Shown as a words section (`ProfileStory.tsx:180`); the intention badge is separate | partial |
| P4 | Interests as emoji chips plus one "favorite interest" | Emoji chips exist; no favorite interest | partial |
| P5 | Photos interleaved with prompts; every photo and prompt has a "Note" action | Interleaved; photo like and prompt reply with a 300-char note exist (`ProfileStory.tsx:166-170`) | **have** |
| P6 | Location card at the end of the profile | City lines at the top (`ProfileStory.tsx:159`); nothing at the end | partial |
| P7 | Block and Report as quiet text at the very end of the profile | Only in the top-bar overflow sheet | partial |
| P8 | Verified badge on the hero | `StoryHero.tsx:94-98` | **have** |
| P9 | Lifestyle group (exercise, drinking, smoking, cannabis, politics, religion) in a two-column grid | No grouping | partial |
| P10 | Five labelled tabs | Four labelled tabs with badges (`navigation/MainTabs.tsx`) | **have** (fewer tabs is simpler) |

### 1.2 Filters (Preferences)

| # | Bumble pattern | BeSync today | Status |
|---|----------------|--------------|--------|
| F1 | Basic / Advanced segmented control | One long sheet (`features/discover/filters/DiscoverFilterSheet.tsx:117-206`) | missing |
| F2 | Question headings ("How old are they?", "How far away are they?") | Field-name headings | missing |
| F3 | Dual-thumb range sliders for age, distance and height | Three single-thumb sliders standing in for min and max | partial |
| F4 | "Show me relevant people outside this range" toggle per filter (soft filters) | All filters are strict; only the Vault is a fallback | missing |
| F5 | Filters for interests, verified only, height, looking for, family plans, kids, religion, education, politics, exercise, smoking, drinking, cannabis, star sign | Server and app filter only age, distance, intentions, languages, family plans and smoking (`connection/dto/discovery-filters.dto.ts:51-57`) | missing (8+ filters) |
| F6 | "Verified only" with a "What's this?" link | missing | missing |
| F7 | "Add this filter" rows: an unset filter is one tap, a set filter shows its value with an X | missing | missing |

### 1.3 Profile editor and own profile

| # | Bumble pattern | BeSync today | Status |
|---|----------------|--------------|--------|
| E1 | 3×2 photo grid, "Main" badge, numbers, remove X, "Hold and drag to reorder" | T-204 grid (react-native-sortables) | **have** |
| E2 | Coaching card under the grid ("Complete your profile with 4 photos") with helpful / not helpful | missing | missing |
| E3 | "Best photo": the app orders photos by what works | missing | missing |
| E4 | Verification row inside the editor with its status | Only in Settings and badges | missing |
| E5 | Quality hint on every prompt and the bio ("Great answer — this sparks conversation") | missing | missing |
| E6 | "How we use this information" link next to the sensitive block | Consent exists for religion and politics (`identity/constants/profile-options.ts:59-69`); no link | missing |
| E7 | Favorite interest, causes and communities (up to 3), qualities I value (up to 3) | None of the three | missing |
| E8 | Profile strength screen: ring plus category cards ("Basic info 2 of 5", "Photos 2 of 4") | Ring and checklist (`screens/main/ProfileCompletenessScreen.tsx`); no category cards | partial |
| E9 | Own preview with sticky "Edit profile" | T-204 Preview tab | **have** |
| E10 | Connected music (Spotify) | Schema fields only, no UI | missing (later) |
| E11 | Video on the profile | none | missing (later) |

### 1.4 Profile tab, settings and help

| # | Bumble pattern | BeSync today | Status |
|---|----------------|--------------|--------|
| S1 | Profile tab header: name, ring with percent, "Complete profile" chip, help and settings icons | Ring on the avatar; settings and help are menu rows | partial |
| S2 | Counters for limited actions ("SuperSwipe 5 left") | Not shown on the profile tab (Discover shows likes left) | partial |
| S3 | Every toggle has a sentence under it saying what happens ("You won't lose any connections") | Some rows have it | partial |
| S4 | Incognito: only people you liked see you | missing | missing |
| S5 | Current location row and Travel mode | missing | missing (Travel later: single-city launch) |
| S6 | Log out as an outlined button, Delete account as quiet text, version footer | Rows exist; style not consistent | partial |
| H1 | Help hub: search, topics with subtitles, popular articles, "Still have a question? Start chat" | Static sections, mailto (`screens/main/HelpSafetyScreen.tsx`) | partial |
| H2 | "Notifications" tab with the status of your own reports and support requests | missing | missing |

### 1.5 Empty states, chat, payments

| # | Bumble pattern | BeSync today | Status |
|---|----------------|--------------|--------|
| Z1 | Illustrated empty states with a title, one sentence and one CTA ("Find your person") | Title and body only; `EmptyState` has an illustration slot nobody uses; no illustrations in `assets/` | partial |
| Z2 | Upsell card inside empty Chats and Liked You | BeSync does not do this (principle 7) | **have** (by design) |
| C1 | Chat with opening moves, voice, read receipts | Starters, voice, receipts, date check-in exist | **have** |
| C2 | GIFs, video call | missing | missing (later) |
| M1 | Price per unit, "one-time payment", Terms link on the buy sheet | One-time passes, nothing preselected, Terms link (`screens/main/PremiumScreen.tsx`) | **have**; per-unit price partial |

## 2. Where Bumble falls short, and BeSync must not copy it

- An upsell inside empty states, the chat list and the likes tab ("Try a Spotlight"): BeSync keeps empty states free of sales.
- Paid visibility (Spotlight) and paid super-likes bought in bundles of 30, with "Save 59%" framing: BeSync's Sync Signal is free once a day and does not come in bundles.
- Advanced filters are a Premium feature at Bumble: every BeSync filter stays free (decision T-118).
- The profile card shows five actions at the bottom: BeSync keeps three (decision T-196).
- "Show more" hides About-me facts in their own preview: BeSync shows the facts that matter for a serious relationship by default.

## 3. Target: how BeSync goes further

1. **Profile card v2 (P1–P4, P6, P7, P9).**
   - Hero, then a "You both…" strip with up to three shared items. It uses the same safe fields as `whyYouTwo`, and never religion or politics (decision T-117).
   - Then an icon-chip grid in two groups, **Basics** (height, education, work, languages, looking for) and **Lifestyle** (exercise, drinking, smoking, cannabis, kids, family plans).
   - The favorite interest is highlighted.
   - At the end: a location card ("Lives in Amsterdam · 4 km away"), then quiet Report and Block text. Bumble shows two lines; BeSync adds one sentence on what happens.
2. **Filters v2 (F1–F7), all free.**
   - Basic / Advanced tabs with question headings, and dual-thumb sliders.
   - "Add this filter" rows.
   - Per-filter **flexible** toggle: strict excludes; flexible keeps out-of-range people but ranks them lower.
   - "Verified only" with an explanation.
   - New filters: interests (any of), height, education, exercise, drinking, cannabis, kids, looking for, star sign.
   - Religion and politics are filters only against values the other person chose to show, and the filter is saved only in the Vault (art. 9).
3. **Richer profile data (E6, E7).**
   - Cannabis, favorite interest, values ("qualities I value", up to 3) and causes (up to 3).
   - "How we use this" next to the sensitive block, opening a plain-language sheet.
4. **Coaching that respects people (E2, E4, E5, E8).**
   - Category cards on the strength screen.
   - One coaching card at a time, with helpful / not helpful.
   - A gentle on-device quality hint for prompts and bio, based on length and specificity. It never scores the person and never sends the text anywhere new.
   - Verification row in the editor.
5. **Safety you can see (H1, H2).**
   - A Help hub with on-device search, topics with subtitles and popular articles.
   - A **Support updates** inbox: every report the user filed shows its status ("Received", "Reviewed", "Action taken") without naming the outcome for the other person. Bumble has the tab; BeSync makes it the default trust signal.
6. **Privacy controls (S4, S3, S6).**
   - Incognito (free): only people you liked can see you.
   - A consequence sentence under every toggle.
   - Log out as an outlined button and Delete as quiet text.
7. **Warm, sale-free empty states (Z1).**
   - An original BeSync line-illustration set: react-native-svg, two-tone, from the design tokens, light and dark.
   - Used in Chats, Likes, Discover end, Help updates and offline. Each state has one CTA that moves the user forward, never to a paywall.
8. **Profile tab v2 (S1, S2).**
   - Help and settings icons in the header, the ring with its percent, and a "Complete profile" chip.
   - Today's counters: likes left and Sync Signals left. These are free allowances, not things to buy.

Later, not planned now: Best photo (needs per-photo like data at volume), video on the profile, Spotify, GIFs, video calls and Travel mode (single-city launch).

## 4. Fix plan (ledger T-206..T-213)

| Task | Scope | Depends on |
|------|-------|------------|
| T-206 | Profile data v2 (API + editor rows): cannabis, favorite interest, values, causes, "How we use this" sheet | — |
| T-207 | Profile card v2 (Discover story + Preview): shared strip, Basics/Lifestyle chip grid, favorite interest, end location card, quiet Report/Block | T-206 |
| T-208 | Filters v2 (API + sheet): Basic/Advanced, question headings, dual sliders, flexible toggles, new filters, verified only | T-206 for cannabis |
| T-209 | Coaching and strength (mobile): category cards, coaching card with feedback, prompt/bio hint, verification row in the editor | — |
| T-210 | Settings v2 and Incognito (API + mobile): consequence sentences, Incognito, location row, button styles | — |
| T-211 | Help hub v2 and Support updates (API + mobile): search, topics, popular articles, report status inbox; takes over audit H1 from T-202 | — |
| T-212 | Illustration set and empty states (mobile): original SVG set, Chats/Likes/Discover end/Help/offline | — |
| T-213 | Profile tab v2 (mobile): header icons, ring + chip, today's counters | T-209 |
