# UX and bug audit — 2026-11-30

Trigger: the owner's first SDK 58 device run (Discover screenshot) and the request to find micro and macro bugs and to hold BeSync to a higher UI/UX bar than Bumble, Tinder, Hinge, Breeze, Badoo and Muzz.

Method: six read-only code audits (micro bugs per screen, flow-level bugs mobile + API, UX heuristics per screen, i18n parity) and one web research pass on the six competitor apps. The orchestrator re-checked the top findings in code; those are marked **verified**. Everything else is a code-level lead and gets confirmed inside its fix task. No device automation exists; layout findings need the owner's phone check.

## 1. Design principles for BeSync (the bar every screen is judged by)

1. **One primary action per screen.** Secondary actions look secondary; destructive actions are quiet text, never the loudest element.
2. **Actions live in the thumb zone.** Primary actions in the lower third; at most two icons in a header (filters, overflow).
3. **Never lose work, never surprise.** Destructive or costly actions confirm or offer a 5-second undo; forms warn before discarding changes; Save is sticky and says what it saves.
4. **Every tap answers within 100 ms.** Pressed state, haptic on commit actions (like, send, purchase, toggles), loading and disabled states with a reason.
5. **No jargon without a first-use line.** "Sync Signal", "today's set", "pauses", "Vault" each get one plain sentence the first time.
6. **Warm edge states.** Empty, loading (skeletons, not bare spinners), error, offline and limit-reached states say what happened and what to do next.
7. **Free basics, no dark patterns.** Undo, filters and safety stay free; no paywall interruptions in empty states, chats or headers (decisions D1–D5, 2026-11-29).
8. **Safety is visible.** Report and block are labelled, reachable in two taps, and explain their effect ("this also ends the chat").
9. **Every string through `t()`, EN and NL, sentence case.**
10. **Content is never hidden behind chrome.** Scroll padding follows the measured height of bars plus the safe-area inset.

## 2. What the best apps do (research summary)

- **Like a specific item, with an optional comment** (Hinge): every like becomes an opener; Hinge reports prompt likes lead to more dates than photo likes.
- **Openers built into the profile** (Bumble Opening Moves, Hinge Convo Starters): no blank first message.
- **Small daily set** (Hinge Most Compatible, Breeze): focus instead of swipe fatigue. Breeze's hard 24 h expiry is a complaint; keep unseen profiles reachable.
- **Reply-debt limits** (Hinge Your Turn Limits): BeSync already has this.
- **Checks before and after a message** (Hinge "Are You Sure?" / "Did This Bother You?"): BeSync has the kindness nudge.
- **Layered verification** (Tinder Face Check, Bumble and Muzz ID badges, filter by verified): BeSync's T-124.
- **Privacy controls** (Muzz photo blur, screenshot block): candidate for later.
- **Anti-patterns to avoid:** paid undo (Tinder, Bumble, Badoo), best profiles behind paid currency (Hinge Roses), swipe as the only way to act (NN/g), paid messages to strangers, cluttered headers with upsells, onboarding over about a minute, unexplained bans.

Sources: hinge.co newsroom and help centre, TechCrunch (Bumble 2024–2026, Tinder 2025), pymnts and Fortune (Bumble 2026), App Store listings (Breeze, Badoo, Muzz), muzz.com help, NN/g contextual swipe, MeasuringU 2024 benchmark. Third-party review stats are indicative only.

## 3. Findings

Severity: **B** blocker, **M** major, **m** minor. Paths are under `apps/mobile/src` unless they start with `services/`.

### 3.1 Discover (from the owner's screenshot)

| # | Sev | Finding | Where |
|---|-----|---------|-------|
| D1 | M | **Verified.** Two hearts with the same meaning: a like on the first photo and a like in the action bar. With Not for me, Sync Signal and Undo the user faces five actions. | `features/discover/StoryHero.tsx:59,133`, `StoryActionBar.tsx:49-66` |
| D2 | M | **Verified.** Content hides under the action bar: bottom padding is a fixed 112, while the bar grows by the Undo row. "Why you two" is cut off. | `features/discover/ProfileStory.tsx:51,137` |
| D3 | M | **Verified.** "1 of 3 in today's set" counts the profiles loaded, not the daily allowance (10 free / 25 Premium). Users read it as "I only get 3 today". | `i18n/en/discover.ts:12`, `services/core-api/.../discovery.service.ts:74-75` |
| D4 | M | **Verified.** Filters and the "…" overflow (which hides Report/Block) are squeezed into the top-right pill. The overflow's a11y label is hardcoded English "More options". | `features/discover/StoryTopBar.tsx:41-53` |
| D5 | m | "Send a Sync Signal" is unexplained jargon on first use. | `i18n/en/discover.ts` |
| D6 | m | No haptic on Like; no offline state in Discover. | `StoryActionBar.tsx:49` |

### 3.2 Flow and server bugs

| # | Sev | Finding | Where |
|---|-----|---------|-------|
| F1 | M | **Verified.** The daily like allowance is not enforced on the server: the feed returns `remainingPicks`, but `likeProfile` never checks it. A client can like without limit. "Today" uses the server's local midnight, not the user's timezone. | `services/core-api/src/domains/connection/services/discovery.service.ts:107,167,184-240`, `like-exclusion.ts:8-11` |
| F2 | m | The completeness nudge's "dismissed" flag is one device-wide AsyncStorage key, not per user and not cleared on logout. | `features/completeness/dismissalStore.ts:9,31` |
| F3 | m | When someone closes a chat kindly, the other side only learns it over the socket; no push fallback while backgrounded (needs a device check). | `services/.../chat.controller.ts:155-160` |
| F4 | m | Premium likes: `count` is uncapped while the list is capped at `LIKES_LIST_LIMIT`, with no signal to the client. | `services/.../received-likes.service.ts:53-63,104` |
| F5 | — | Not yet traced: onboarding persistence after a kill, voice upload, chat search, optimistic send and retry, RevenueCat purchase/restore, unpause. These are checked in T-203. | — |

Checked and fine: mobile/API field contracts (likes, subscription, completeness, close-kindly keys), match push to both sides, block cascade, pause rules, read receipts enforced on the server, logout resets in-memory state, Sync Signal notes shown on a match by design.

### 3.3 Safety of actions and forms

| # | Sev | Finding | Where |
|---|-----|---------|-------|
| A1 | M | **Verified.** Profile tab signs out with one tap, no confirm (Settings has a confirm). | `features/profile/SignOutAction.tsx:16,30` |
| A2 | M | **Verified.** DetailsEdit has no unsaved-changes check; Save sits under about 12 sections and is not disabled while saving. | `screens/main/DetailsEditScreen.tsx:98-102,179-181` |
| A3 | M | Two different "pauses" with near-identical names: "Hide me from new people" (free profile pause) and "Pause my pass" (paid freeze). The paid one spends a limited freeze in one tap with no confirm, and is disabled without a reason. | `i18n/en/pause.ts:2`, `screens/main/PremiumScreen.tsx:231,243-246` |
| A4 | m | Voice recording discard has no undo. | `features/chat/VoiceRecorderBar.tsx:205-214` |
| A5 | m | Block is the loudest element in the safety sheet; Report silently also ends the chat. | `features/discover/SafetyOverflowSheet.tsx:35-48`, `useThreadSafety.ts:44-48` |
| A6 | m | "Passes" in the profile menu and Settings opens the Premium screen: jargon that leads to a paywall. | `features/profile/ProfileMenu.tsx:128-133`, `screens/main/SettingsScreen.tsx:48-53` |

### 3.4 Language and consistency

| # | Sev | Finding | Where |
|---|-----|---------|-------|
| L1 | M | **Verified.** Vault (a privacy screen) is hardcoded English: title, intro, "Save Changes", "Clear All Preferences", the loading text and alerts. | `screens/main/VaultScreen.tsx:54,70-78,115,122`, `features/vault/VaultUnlock.tsx:72,75`, `features/vault/useVaultDealbreakers.ts:73-91` |
| L2 | m | Other hardcoded strings: the Your-turn sheet, "Reply" on story prompts, "More options", "BeSync" in Settings. | `features/discover/YourTurnLimitSheet.tsx:23`, `features/discover/StoryPrompt.tsx:33`, `StoryTopBar.tsx:43`, `SettingsScreen.tsx:71` |
| L3 | m | Title case mixed with sentence case ("Delete Account", "Sign Out", "Edit Profile"). | `i18n/en/settings.ts:38`, `i18n/en/profile.ts:12,25` |
| L4 | — | EN/NL key parity: no missing keys found (line-based check; rerun with a TS-aware parser in T-200). | — |

### 3.5 Onboarding, auth, chat, profile, help

| # | Sev | Finding | Where |
|---|-----|---------|-------|
| O1 | M | Onboarding is 11 steps: 5 required, 5 optional, and a done screen. The first profile appears only after all of them. | `screens/onboarding/OnboardingFlow.tsx:52-62` |
| O2 | m | Welcome: the "Create account" button has a mail icon; the legal line has no Terms or Privacy links. | `screens/auth/WelcomeScreen.tsx:74,97-99` |
| O3 | m | Login and Register: submit sits mid-form; raw server error text is shown; password rules appear only as a placeholder. | `screens/auth/LoginScreen.tsx:161,217-223`, `RegisterScreen.tsx:93,119-124` |
| C1 | m | Every quiet chat row shows a "Close kindly" button next to Reply. | `features/chat/ConversationRow.tsx:233-240`, `QuietActions.tsx:97-103` |
| C2 | m | Chat list: a bare spinner while loading, no offline banner; the composer is disabled with no reason; no haptics on record or send. | `screens/main/ChatScreen.tsx:196-204`, `features/chat/ThreadComposer.tsx:124-161` |
| P1 | m | The profile menu is 10 flat rows; there is no "see how others see you" preview. | `features/profile/ProfileMenu.tsx:99-152`, `ProfileHeader.tsx:32` |
| H1 | m | Help: six sections all expanded with no search; "date check-in" is undefined; four stacked secondary buttons. | `screens/main/HelpSafetyScreen.tsx:45-88`, `features/help/HelpSection.tsx:12-22` |

Strengths to keep: ethical Premium (one-time passes, store prices, nothing preselected), typed DELETE for account deletion, close-kindly confirm sheet, a kindness nudge that never blocks, emergency info first in Help, 44pt touch-target token, text-scale caps and reduce-motion support, a warm "that's today's set" end state.

## 4. Target Discover design (decision for T-196)

- **Header:** left: a segmented counter "Today · 1 of 3", with a one-time tooltip "Your picks for today. New people tomorrow.", and the counter tells the truth about the allowance. Right: one Filters button with an active count ("Filters · 2"), and a labelled overflow, "Report or block".
- **Profile body:** hero, then name and intention badge, then **Why you two directly under the name**, then photos and prompts. Each photo and prompt has a small like/comment affordance (Hinge-style item likes, already supported through `onLikeTarget`). Remove the separate photo-hero heart.
- **Bottom bar** (measured with `onLayout`, plus the safe-area inset, with a top fade): `Not for me` (secondary, left), `Like` (outlined, 52pt), `Sync Signal` (primary, right) with a first-use line "A Sync Signal is a like with a note — you have 1 a day." Undo becomes a 5-second toast inside the bar after a pass, not a permanent extra row.
- **Haptics:** selection on Pass and Like, commit on Sync Signal.

## 5. Fix plan (ledger T-196..T-203)

| Task | Scope | Priority |
|------|-------|----------|
| T-196 | Discover action model and layout (D1–D6, section 4) | P1 |
| T-197 | Server: enforce daily like allowance, user-timezone "today", likes count/list cap signal (F1, F4) | P1 |
| T-198 | Safe actions and forms (A1–A6) | P1 |
| T-199 | i18n and wording sweep (L1–L3) plus Vault sticky Save | P1 |
| T-200 | Account-scoped local state, close-kindly push fallback, TS-aware key-parity script (F2, F3, L4) | P2 |
| T-201 | Shorter onboarding and auth polish (O1–O3) | P2 |
| T-202 | Chat, profile and help polish (C1, C2, P1, H1) | P2 |
| T-203 | Audit round 2: trace F5 flows, contrast and Dynamic Type at 200%, device checklist for the owner | P2 |
