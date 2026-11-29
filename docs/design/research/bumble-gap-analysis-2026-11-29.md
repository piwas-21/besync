# BeSync vs Bumble — gap analysis (2026-11-29)

Input: five Bumble screenshots from the owner (Profile, Discover, profile view, Liked You, Chats; Android, Nov 2026) and a read-only inventory of the BeSync code on `develop` (93da04d). Principles only: no Bumble names, look, copy or assets are taken over. Scores use the criteria from `docs/design/UI-UX-DIRECTION-2026-11-28.md` §4 (C1 fit with serious-relationship positioning 25%, C2 quality/delight 20%, C3 usability 15%, C4 performance 15%, C5 cost/risk 15%, C6 future-proofing 10%).

## 1. What the screenshots show

| Screen | Bumble pattern |
|---|---|
| Profile tab | Avatar with a profile-completeness ring (75%) and a "Complete profile" button; help (?) and settings buttons; two paid boost cards; Premium card with a Free/Premium benefits table, each row with an (i) explanation. |
| Discover | Curated horizontal rails ("Similar interests", "Same dating goals", "Communities in common"); each card shows the shared item as a chip on the photo, verified tick and a like heart. When a needed field is empty, the rail becomes a nudge card ("Add your family plans … so we can recommend people on the same page"). |
| Profile view (People) | Undo and filter buttons on top. Photo, name/age, job, education. "We have things in common" block. "About me" chips (height, exercise, education, drinking, kids, star sign), "I'm looking for" chips (relationship goal + qualities), interests with emoji, prompts between photos, a "Note" button on every photo and prompt, languages, location with distance and "lives in". Floating pass / super / like buttons; Block and Report at the end. |
| Liked You | Own tab, filter button, one-line explanation; empty state sells a boost. |
| Chats | Search; "Your matches" row; sort ("Recent"); system announcement card; "Your move" label; voice-message preview; "Older chats (76)" collapsed. |

## 2. BeSync today (code evidence, summary)

- 3 tabs: Discover, Chat, Profile (`navigation/MainTabs.tsx`). Likes received is a screen behind the Profile menu and is fully locked for free users (no count, `features/likes/LikesLocked.tsx`).
- Profile tab: header, verification badges, menu list. No completeness score, no help entry, Premium shown as an "Always free" list.
- Discover: one profile at a time as a scrolling story (photos + prompts + voice), Pass / Like / Sync Signal, finite daily set (10 free, 25 Premium), "Why you two" card. No filters (API has no filter params), no undo.
- Profile data: name, age, gender, bio, intention (6 dating modes), photos, 3 prompts (+ voice), lat/long. **No** height, job, education, lifestyle, family plans, languages, religion/politics, interests, home city or distance shown.
- Like/comment on one photo, prompt or voice clip with a note: present (same as Bumble's Note).
- Chats: new-matches row, Your turn / their turn + cap, typing indicator, starters, kindness nudge, close kindly, date planner card. **No** search, no older-chat grouping, no voice-message composer (DB flag only), no read receipts in UI, no photo sharing.
- Safety: email, phone, selfie vs lead photo, block/report (from Discover overflow and chat), date check-in. ID flag exists without a flow; no help/safety centre; no video call.

## 3. Where BeSync is already ahead (keep and show off)

Sync Signal with a required "why"; Vault (encrypted private dealbreakers); intention badge with 6 modes; date planner with availability overlap and check-in; Your-turn cap and close-kindly; on-device coach and kindness nudge; pause profile; passes that never auto-renew; likes with a private note; EN/NL UI. Bumble just retired its Opening Moves (screenshot 5), so a "first move" helper is no longer a gap.

## 4. Gaps, scored

Score = weighted 1–5 on C1…C6. Effort: S < 3 days, M ≈ 1 week, L > 1 week.

| # | Gap | C1 | C2 | C3 | C4 | C5 | C6 | Score | Effort | Priority |
|---|---|---|---|---|---|---|---|---|---|---|
| G1 | Rich profile details: height, job, education, exercise, drinking, smoking, **kids / family plans**, **languages**, religion & politics (optional, "prefer not to say"), star sign (optional), home city + distance | 5 | 4 | 4 | 4 | 3 | 5 | **4.25** | L (API + mobile) | P1 |
| G2 | Interests taxonomy (~40 curated, emoji chips) + "Looking for" qualities | 4 | 5 | 4 | 4 | 3 | 4 | **4.05** | M | P1 |
| G3 | Discover filters: age range, max distance, intention, languages, family plans, smoking — **all free** (see decision D2) | 5 | 3 | 5 | 4 | 3 | 4 | **4.05** | M | P1 |
| G4 | Profile completeness ring + "Complete profile" checklist + in-feed nudge card for missing key fields | 5 | 4 | 5 | 5 | 4 | 4 | **4.55** | S–M | P1 (after G1) |
| G5 | "Things in common" v2 from the new fields (extend `whyYouTwo`) and shared item shown on the card | 5 | 5 | 4 | 5 | 4 | 4 | **4.60** | S | P1 (after G1/G2) |
| G6 | Likes as its own tab with a count; free users see how many and what was liked, identity stays Premium | 4 | 4 | 5 | 5 | 4 | 4 | **4.30** | M | P2 |
| G7 | Undo the last pass (one step, free) | 4 | 4 | 5 | 5 | 5 | 3 | **4.35** | S | P2 |
| G8 | Chats: search, "older chats" group (no activity 14+ days), voice-message composer, read receipts with an opt-out | 4 | 4 | 5 | 4 | 3 | 4 | **4.00** | M | P2 |
| G9 | Help & safety centre (+ help button on Profile): tips, how verification works, how reports are handled, contact | 5 | 3 | 5 | 5 | 5 | 4 | **4.45** | S | P2 |
| G10 | Premium screen as an honest Free vs Premium table with (i) explanations | 3 | 4 | 5 | 5 | 5 | 3 | **4.05** | S | P2 |
| G11 | ID verification flow (vendor) + verified-only filter | 5 | 3 | 4 | 4 | 2 | 5 | 3.85 | M + vendor account (owner) | P3 |
| G12 | In-app video call before meeting | 4 | 4 | 3 | 3 | 1 | 4 | 3.20 | L | P3 |
| G13 | Photo sharing in chat (only after both replied; blur by default) | 3 | 4 | 4 | 4 | 2 | 3 | 3.35 | M | P3 |
| G14 | Curated Discover rails instead of / next to the daily story | 2 | 4 | 3 | 3 | 2 | 3 | 2.80 | L | Not now |
| G15 | Incognito / travel mode | 2 | 2 | 3 | 5 | 3 | 2 | 2.70 | M | Not now (single-city launch) |

## 5. Deliberately not copied

- **Paid boosts (Spotlight/SuperSwipe) and upsells in empty states or chats.** Conflicts with decision 2026-11-28 (7) "no upsells inside chats" and with the anti-dopamine positioning; users name in-app purchase pressure as a top dislike (research file, "Patterns users hate").
- **Five tabs.** Bumble splits the deck (People) from Discover rails. BeSync keeps one daily story; with G6 it becomes 4 tabs: Discover, Likes, Chats, Profile.
- **Unlimited likes / backtrack as Premium.** Undo stays free (G7); likes are already free and bounded by the daily set.

## 6. Decisions (orchestrator, under the owner's delegation of 2026-11-28)

- D1 — Build order: G1+G2 backend → G1+G2 mobile → G4 + G5 → G3. G9, G10 and G7 run in parallel (disjoint files). G6 and G8 after that. G11–G13 wait for staging and vendor/account choices.
- D2 — All filters are free. Matching on family plans, smoking or language is the core of serious dating; Premium keeps its current value (more picks, more Sync Signals, seeing who liked you). Filters reuse Vault dealbreakers where the user already set them.
- D3 — Sensitive fields (religion, politics) are optional, default hidden, with "prefer not to say", and are special-category data under GDPR art. 9: explicit consent at entry, included in the export, deletable.
- D4 — Distance is shown rounded (whole km, min "< 1 km"); exact coordinates never leave the server.
- D5 — Free users see the number of likes and what was liked (photo/prompt), not who; this replaces the fully locked screen.

## 7. Not verified

Bumble behaviour beyond these five screenshots; any usage numbers for Bumble filters or completeness rings (not found in the earlier research); whether `Message.expiresAt` fading is enforced; screens on a real device.
