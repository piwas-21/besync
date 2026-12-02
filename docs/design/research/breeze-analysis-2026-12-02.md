# Breeze analysis: partner page, product and borrowable patterns (2026-12-02)

Breeze is a Dutch "date-first" dating app: a match turns straight into a date at a partner bar, with no open-ended chat. The owner pointed at [breeze.social/become-partner](https://breeze.social/become-partner). This note records what was observed on 2026-12-02, what users and the press say, and which patterns BeSync can use. BeSync copies patterns only, never Breeze's brand, wording or artwork.

**Method.** The site is Nuxt with server-side rendering (sitemap footer: "@nuxtjs/sitemap" in [sitemap_index.xml](https://breeze.social/sitemap_index.xml)), so the raw HTML held the full copy. Colours and fonts come from the inline `<style>` blocks and `/_nuxt/*.css` files of the partner page. The headline animation and testimonial data come from the page's JS chunks. Anything marked **observed in CSS** or **observed in JS** was read from those files, not guessed. App UI details come from press and store pages, because no app was installed.

Pages read: [become-partner](https://breeze.social/become-partner), [Dutch partner page /nl/word-partner](https://breeze.social/nl/word-partner), [homepage](https://breeze.social/), [about](https://breeze.social/about), [safety](https://breeze.social/safety), [FAQ](https://breeze.social/faq), [recommender explanation](https://breeze.social/recommender-explanation), [user guidelines](https://breeze.social/user-guidelines), [profile-unfinish-money](https://breeze.social/profile-unfinish-money), the [EN sitemap](https://breeze.social/en-sitemap.xml) and [robots.txt](https://breeze.social/robots.txt). Breeze has no separate how-it-works, press or careers page. "How it works" is a homepage section, the press kit is a [Google Drive folder](https://drive.google.com/drive/folders/1cIYIaiPcHD9PkhWoythEMHZT8GMYE6Tp?usp=sharing) linked in the footer, and careers is on [Homerun](https://breeze.homerun.co/).

---

## 1. The "become partner" page

### 1.1 Section order (desktop and mobile share one order)

| # | Section | Background | Content |
|---|---|---|---|
| 0 | Header | transparent, then fixed | Logo, links "faq / host breeze dates / about us", one "Download" button ([page](https://breeze.social/become-partner)). The nav is all lowercase. |
| 1 | Hero | lavender, full viewport height on large screens (`lg:h-screen bg-lavender`, observed in JS) | H1 with a typewriter word, a one-line subtitle, the CTA "Host Breeze dates" (anchors to `#register`) and a large photo `img/partners/landing.png` anchored to the bottom (`object-bottom`). |
| 2 | Proof counter | paper (peach) | A two-column split. Left: a big title with the date count in orange. Right: the explanation that Breeze decides where matches meet. |
| 3 | How does it work? | — | A short reassurance ("no monthly fee", start and stop straight away), a bartender photo, and three numbered steps. |
| 4 | What's in it for you? | — | Three benefit cards, each with a number: dates per week, return rate, word of mouth. |
| 5 | Request more information (`#register`) | — | A 7-field lead form, a consent line linking two sets of partner terms (EEA/UK and US) and the privacy policy, and a "Send request" button. |
| 6 | Testimonials | — | An image-led carousel of venue and dater stories with a progress bar. |
| 7 | Closing CTA | — | Repeats the invitation, button "Request more information". |
| 8 | Footer | wine (dark) | Orange wordmark, language switcher (FR/NL/DE/EN), nav, "share your success story" ([Typeform](https://form.typeform.com/to/gHla85Ug)), legal links, Instagram/TikTok, cookie settings, newsletter field. |

### 1.2 Headlines and tone of voice

- **Hero H1:** "More customers at your ___?" The blank types and deletes "cafe", "restaurant" and "bar" in turn (`barTypes`, observed in JS; [page](https://breeze.social/become-partner)). The Dutch version asks for more guests ("Meer gasten in jouw ___?") instead of customers ([NL page](https://breeze.social/nl/word-partner)). That is a deliberate change to hospitality wording, not a literal translation.
- **Subtitle:** "We organize dates everyday and are looking for partners throughout the country."
- **Counter title:** "Our partners have hosted 975114 dates". The number sits in a `<span>` that CSS colours orange (`.custom-style span{color:#ff5f3f}`, observed in CSS).
- **The model in one breath:** "Once people have a match, they skip the chat and we immediately arrange their date." It ends "This could be your bar, cafe or restaurant too!"
- **Risk reversal:** "There is no monthly fee, and you can start and stop straight away."
- **Benefits:** "More customers / Loyal customers / Brand awareness", each backed by a number: up to 20 dates per week, 68% inclined to come back, more than 75% tell people where they date.
- **Response promise:** "We'll get back to you within 2 days with more information."
- **Closing:** "cool, fun or romantic places where we can send our users on their first date."

**Tone.** Short and informal, using "we" and "you", with exclamation marks used sparingly. Each claim has a number next to it. The copy speaks to the business owner's self-interest (customers, loyalty, awareness) and never mentions "love" on the B2B page. Love stories appear only inside the testimonials.

### 1.3 Visual design: colours (observed in CSS)

The tokens are Tailwind custom colours compiled into the inline `<style>` of [the page](https://breeze.social/become-partner):

| Token | Hex | Use |
|---|---|---|
| `wine` | `#29061b` | Primary text, dark buttons (`.btn-wine`), footer and cookie-bar background, button "shade" offset |
| `paper` | `#fde4d6` | Warm peach section background, text on wine, cookie floating button |
| `paper-light` | `#fef0e9` | Lighter cream, modal card background, text on wine buttons |
| `orange` | `#ff5f3f` | Accent: the counter number, switch "on", focus outline, hover fill |
| `lavender` | `#ccc9e6` | Partner hero background, testimonial progress bar |
| `pink` | `#fdd2dc` (`rgb(253 210 220)`) | Secondary section background |
| misc | `#5b404c`, `#7a6e74`, `#cfc5ca` | Muted wine-greys (a badge background, an "off" switch, a disabled switch) |

Opacity steps of wine are used for hierarchy instead of separate greys: `text-wine/60`, `/80`, `/30` and `bg-wine/10`, `/70` (observed in CSS). The palette is **warm near-black plus peach plus one hot accent**. There is no pure black and no pure white as page background.

### 1.4 Typography (observed in CSS)

- **Display:** `Apris Black` (weight 800, self-hosted woff2/woff, `font-display:swap`) via `.font-title`, with `letter-spacing:.02em`.
- **Text:** `DM Sans` variable font (opsz + wght), plus `DM Sans Italic` loaded as a separate family.
- **Scale:** `.header-title` 98/106px on desktop, 40/40px under 768px. `.medium-title` 52/56px, 36/40px on small screens. Body text steps to `lg:text-xl`. The type is huge and heavy and set tight. Page side padding (`.p-page`) is 81 → 48 → 24px across breakpoints.

### 1.5 Imagery, iconography, shapes

- **Photography, not illustration.** Real venue and dater photos: a bartender with hands behind his back ("A bartender with his hands on his back", alt text), a ship-venue, a cosy café, a couple at a bar, a table with fries and a cocktail ([page](https://breeze.social/become-partner)). Testimonial images exist in three crops each (`-desktop`, `-mobile`, `-preview`, served through Nuxt's image proxy `/_ipx/` as WebP).
- **Alt text is descriptive and human**, for example "Vessel 11 located in a red ship in Rotterdam". That counts as an accessibility detail.
- **Icons:** minimal. Inline SVG chevrons (`ChevronIcon` component), with `fill-paper`/`fill-wine` and `stroke-orange` variants. Steps use large numerals instead of icons.
- **Shapes:** rounded but not pill-only. Buttons use `border-radius:20px`, cards `rounded-xl`/`rounded-2xl` (12–16px), modals `2rem`, toggles and the floating button `9999px` (observed in CSS).

### 1.6 Motion and scroll effects (observed in CSS/JS)

- **Typewriter hero word.** A `TypeWriter` Vue component types one character per tick, waits, deletes at double speed, then moves to the next word (observed in JS). The H1 keeps a `min-h` so the layout does not jump.
- **"Tactile" buttons.** On hover the button rises 6px (`translateY(-6px)`) and a hard, unblurred offset shadow appears under it (`box-shadow:0 6px 0 0 #fff`, or a wine/paper/lavender/orange variant). On press the transition shortens to 0.1s ([observed in CSS](https://breeze.social/become-partner)). The result is a flat, sticker-like press feel rather than a material shadow.
- **Smart header.** The header starts inside the hero (`margin-top:-134px; padding-top:160px`). It becomes fixed once you scroll, hides while you scroll down, and slides back in (`margin-top:16px`, `.4s ease-in-out`) when you scroll up (`header.scrolled.scroll-up`, observed in CSS).
- **Story-style testimonial carousel.** Each slide has a thin progress bar (`.progress{transition:width .1s linear}`) and a dark overlay (`bg-wine/70`, `.overlay{transition:opacity .3s}`) for legible text on the photo (observed in CSS/JS).
- **Homepage counters** render as "0 dates organised" in the HTML and count up on the client ([homepage](https://breeze.social/)). The hero also has an autoplaying, muted, looping, inline `<video>`.
- **Cookie bar** slides up from the bottom (`translateY(100%)` → 0, 0.3s). The preferences modal fades in. Switches animate their knob (observed in CSS). No `@keyframes` were found, so all motion is transitions.

### 1.7 CTAs and form

- **One CTA, repeated three times** (hero, after the form intro, closing), always anchoring to `#register`. The CTA copy changes from action ("Host Breeze dates") to low-commitment ("Request more information").
- **Form fields** (`/become-partner#register`): full name*, email*, venue/company name*, city*, "How did you hear about us?"* (a combobox, "Start typing or select the most relevant option"), venue website/social (optional), extra context (optional). Above the form a qualifier reads "This registration is for venue owners and hospitality businesses only." That filters out daters who land on the page ([page](https://breeze.social/become-partner)).
- **Consent is inline text**, not a checkbox: submitting the form counts as agreeing to the partner terms, split by region ([EEA & UK](https://breeze.social/terms-conditions/partners), [US](https://breeze.social/terms-conditions/partners/us)).
- **Inputs:** tall (`h-12 md:h-14`), with a wine border that thickens to 2px on focus (`focus:border-2 border-wine`, observed in CSS). There is no placeholder-as-label: every field has a visible `<label>`.

### 1.8 Trust signals

- **Live-looking cumulative counter**: 975,114 dates hosted ([page](https://breeze.social/become-partner)). The homepage shows the same figure as "975,114 dates organised" ([homepage](https://breeze.social/)). In March 2025 the figure was "over 300,000" ([Business Wire](https://www.businesswire.com/news/home/20250325708326/en/Taking-Online-Dates-Offline-Dating-App-Breeze-Launches-in-the-U.S.-Starting-with-NYC)), which suggests fast growth or a different counting basis. **Unverified.**
- **Benefit numbers** (20 dates/week, 68%, 75%+) come with no source or method on the page. **Unverified** as independent data.
- **Named venue testimonials with city**: Vessel 11 (Rotterdam), Cafe de Jeugd (Amsterdam), Gastro bar Luzt (Eindhoven), Restaurant Gys (Utrecht). They are mixed with dater stories ("Kevin, 28", "Sophie, 31", and a couple signed with initials plus baby and cat) (observed in JS). The lead testimonial is a venue reporting a request to hold a Breeze wedding there.
- **No partner logo wall.** Social proof is photos plus names, not logos.
- **Homepage stats band:** dates organised, a "4,5" average date rating, "75,4%" exchange phone numbers after the date, and "25 babies (that we know of)" ([homepage](https://breeze.social/)). The joke in brackets lightens a hard number.

### 1.9 How the partner model is explained

Breeze compresses the model into three moves ([page](https://breeze.social/become-partner)):

1. **Why venues get traffic**: the app, not the users, picks the location. "This means we decide where they meet each other."
2. **Zero operational burden**: three steps. You choose when to receive dates, Breeze reserves in your reservation system, and the daters arrive "just like any other guests".
3. **Zero financial risk**: no monthly fee, start and stop any time.

Daters pay a date token (about €10–15) that covers matchmaking, logistics and "a deal on your first drink" ([FAQ](https://breeze.social/faq)). A US reviewer describes the deal as 50% off the first drink, though staff did not always honour it ([Imperfect Idealist](https://imperfectidealist.com/breeze-dating-app-review-nyc/)). The partner page does not say whether the venue pays Breeze or Breeze pays the venue. The commercial terms sit in the partner T&Cs. **Unverified**: these were not read in depth.

### 1.10 Clever micro-details

- The hero blank is a question the owner answers in their head ("…at your *bar*?").
- In Dutch the copy says "gasten" (guests), the hospitality word, instead of "klanten" (customers) ([NL page](https://breeze.social/nl/word-partner)).
- "This registration is for venue owners…" stops daters from filling in the B2B form.
- A promised response time ("within 2 days").
- "share your success story" in the footer feeds the testimonial pipeline ([page](https://breeze.social/become-partner)).
- The privacy-friendly cookie UI is a bottom bar with outline buttons, a preferences modal with real toggle switches, and a persistent round "cookie settings" button bottom-right (observed in CSS).
- Each testimonial image has separate desktop, mobile and thumbnail crops, so no face is cropped badly on phones.

---

## 2. The wider product

### 2.1 Concept and flow (from Breeze's own pages)

- **Positioning:** "Love is worth the leap". Meet in real life in "a simple and safe way" ([homepage](https://breeze.social/)). The App Store title is "No Chat Dating App", tagline "Match. Plan. Date." ([App Store NL](https://apps.apple.com/nl/app/breeze-app-voor-%C3%A9chte-dates/id1478108023)).
- **Daily drop:** "Every day at 7PM" a handful of profiles ([homepage](https://breeze.social/)). A US reviewer counted about 5–10 profiles and had to act on the batch before new ones arrived ([Imperfect Idealist](https://imperfectidealist.com/breeze-dating-app-review-nyc/)). A 2022 App Store review complained of 1 profile per day ([App Store NL](https://apps.apple.com/nl/app/breeze-app-voor-%C3%A9chte-dates/id1478108023)). A 15-second undo on likes ([FAQ](https://breeze.social/faq)).
- **Match = date:** each person has 3 days (FAQ: "48 hours" in the expiry rule) to pay a token and give availability. Breeze reserves a partner bar, reveals the location a few days ahead, and asks for a final confirmation 30 hours before (deadline 4 hours before). One "fair" replan is allowed ([FAQ](https://breeze.social/faq)).
- **"No chat" is softened in practice:** a pre-date chat opens 4 hours before and stays open 5 hours "in case you're late" ([FAQ](https://breeze.social/faq)). The US reviewer saw 2 hours ([Imperfect Idealist](https://imperfectidealist.com/breeze-dating-app-review-nyc/)). The safety page also mentions a "pre-date chat" ([safety](https://breeze.social/safety)).
- **Payment:** a pay-per-date token of roughly €10–15, sold singly or in discounted packages. "No subscriptions, no ads, no selling your data" ([FAQ](https://breeze.social/faq)). The payment is framed as commitment: "the payment also acts as a commitment that you'll both show up" ([FAQ](https://breeze.social/faq)).
- **Accountability:** a "Breeze Freeze" of 3 days to 1 month for cancellations, during which you cannot respond to new profiles but can still attend dates. The expected freeze length is shown *before* you cancel. A warning appears before a cancel that would mean a ban ([FAQ](https://breeze.social/faq)). The homepage claims under 1% no-shows ([homepage](https://breeze.social/)). **Unverified**.
- **Badges:** a blue check for live-selfie verification, a "Breeze Culture" badge for never cancelling (it also raises match chance), and an orange "positive experience" badge given by a date in post-date feedback ([FAQ](https://breeze.social/faq)).
- **Date-day safety:** a unique **date ID** to share with a friend, venue staff "aware that it's a first date", and "Let's exchange numbers via the app" ([safety](https://breeze.social/safety)).
- **Post-date feedback:** you can decline the number exchange, and Breeze can pass a **thank-you message** with no way to reply ([safety](https://breeze.social/safety)). The number exchange is mutual opt-in, and 75.4% exchange numbers ([homepage](https://breeze.social/)).
- **Transparency:** a long, plain-language [recommender explanation](https://breeze.social/recommender-explanation) (last updated 18 Nov 2026). It covers hard filters, one optional "dealbreaker", reciprocal match probability, a guarantee that a profile you like will see yours, and community features with the topic removed to avoid bias. It also explains labels such as "worth a closer look" and how a declined profile can return once.
- **Newer formats:** Communities (replacing matching pools in v5.60, [App Store NL](https://apps.apple.com/nl/app/breeze-app-voor-%C3%A9chte-dates/id1478108023)), and Group Dates with mixed, women-only or themed tables in London and Rotterdam ([FAQ](https://breeze.social/faq), [recommender](https://breeze.social/recommender-explanation)).
- **Churn interception:** the sitemap lists `profile-unfinish-help/-looking/-money/-scary/-time/-other` pages. These are one-tap answers to "why didn't you finish your profile?" that land on a thank-you page ([sitemap](https://breeze.social/en-sitemap.xml), [example](https://breeze.social/profile-unfinish-money)). The "scary" option shows that Breeze treats fear as a reason for drop-off.
- **Scale:** "live in 7 countries and 102 cities" ([about](https://breeze.social/about)) and "1.500+ partnered bars" ([homepage](https://breeze.social/)). Founded in the Netherlands by TU Delft students ([Techleap](https://techleap.nl/blog/breeze-world-s-first-dating-app-to-organise-offline-dates-at-scale)). Funding includes a €1.3M round from FJ Labs and Hype Ventures ([Silicon Canals](https://siliconcanals.com/dutch-dating-app-breeze-bags-1-3m/)). NYC launch in March 2025 ([Business Wire](https://www.businesswire.com/news/home/20250325708326/en/Taking-Online-Dates-Offline-Dating-App-Breeze-Launches-in-the-U.S.-Starting-with-NYC)), then London ([Global Dating Insights](https://www.globaldatinginsights.com/featured/breeze-sees-growing-but-gradual-success-after-london-expansion/)).

### 2.2 What users praise

- **Skipping the chat, the "penpal phase".** "One of the few genuinely different dating apps" (Trustpilot, Nov 2026, [Trustpilot](https://www.trustpilot.com/review/breeze.social)).
- **Reliability.** Penalties made matches show up ([Imperfect Idealist](https://imperfectidealist.com/breeze-dating-app-review-nyc/)).
- **A safe, pre-chosen public venue** ([Trustpilot](https://www.trustpilot.com/review/breeze.social)). A dater testimonial mentions meeting in a bar "selected and reserved for you" (observed in JS on the partner page).
- **A limited daily batch instead of endless swiping** ([Dazed](https://www.dazeddigital.com/life-culture/article/66723/1/problem-with-the-offline-dating-renaissance-breeze-left-field-apps)).
- **No subscription, pay only for dates** ([Imperfect Idealist](https://imperfectidealist.com/breeze-dating-app-review-nyc/)).

### 2.3 What users complain about

- **Refunds, tokens and support.** Trustpilot gives 2.3/5 from 298 reviews, 64% of them one-star. Recurring themes are refunds, frozen accounts and rigid support ([Trustpilot](https://www.trustpilot.com/review/breeze.social)). A secondary aggregator estimates that about 20% of feedback mentions refund trouble ([OnClarity](https://www.onclarity.com/leaderboard/insight/breeze)). **Unverified** method. The FAQ's own token rules (14-day refund window, tokens lost after "planned", 0.5 tokens, a date that "counts as delivered" once a chat opens) are hard to follow ([FAQ](https://breeze.social/faq)).
- **Venue quality and distance**: "The date locations are horrendous" (Oct 2026, [Trustpilot](https://www.trustpilot.com/review/breeze.social)). Venues were repeated and far away ([Imperfect Idealist](https://imperfectidealist.com/breeze-dating-app-review-nyc/)).
- **Low match volume and few filters** ([App Store NL](https://apps.apple.com/nl/app/breeze-app-voor-%C3%A9chte-dates/id1478108023), [Imperfect Idealist](https://imperfectidealist.com/breeze-dating-app-review-nyc/)).
- **No pre-date sense of safety or compatibility**: a 2024 App Store reviewer wanted some communication first ([App Store NL](https://apps.apple.com/nl/app/breeze-app-voor-%C3%A9chte-dates/id1478108023)).
- **Opaque profile moderation**: a profile closed as "not attractive enough", according to a 2023 App Store review ([App Store NL](https://apps.apple.com/nl/app/breeze-app-voor-%C3%A9chte-dates/id1478108023)).
- **Ratings:** App Store NL 4.5 (about 9.9K ratings, [App Store NL](https://apps.apple.com/nl/app/breeze-app-voor-%C3%A9chte-dates/id1478108023)) against Trustpilot 2.3. Happy users rate in the store, and people with payment disputes go to Trustpilot.

### 2.4 Press

- Dutch trade press: 10,000 dates in Amsterdam, a Delft startup ([Emerce](https://www.emerce.nl/wire/dating-zonder-chatten-hype-amsterdam)). Belgian launch covered by [Elle](https://www.elle.be/nl/?p=369377) and [Brussels Times](https://brusselstimes.com/815234/love-at-first-swipe-new-chat-free-dating-app-breeze-launched-in-brussels). Dutch app round-ups in [iCulture](https://www.iculture.nl/gids/beste-dating-apps-iphone-ipad/), [ID.nl](https://id.nl/gezond-leven/lifestyle/erotiek/5-nederlandse-dating-apps-en-wat-ze-anders-maakt-dan-tinder) and [MT/Sprout](https://mtsprout.nl/startups-scaleups/klaar-met-tinder-deze-5-startups-dagen-de-amerikaanse-datingreus-uit).
- International: [Vice](https://www.vice.com/en/article/this-dating-app-swaps-endless-chats-with-in-person-dates), [Dazed (first-person test)](https://www.dazeddigital.com/life-culture/article/65865/1/i-tried-breeze-the-dating-app-that-takes-online-dating-offline). A [Dazed critique](https://www.dazeddigital.com/life-culture/article/66723/1/problem-with-the-offline-dating-renaissance-breeze-left-field-apps) calls offline-first apps sticking plasters on a structural problem.
- **Not found:** NU.nl, Volkskrant and NL Times coverage did not surface in this search. Absence is **unverified**, because a search miss is not proof.

### 2.5 App UI (secondhand)

The store screenshots had no captions or alt text in the fetched listing ([App Store NL](https://apps.apple.com/nl/app/breeze-app-voor-%C3%A9chte-dates/id1478108023)). From reviews and the FAQ, the app has profile tiles with an undo button, prompts and lifestyle tags, and community chips shown on profiles. It also has a date planner/availability picker with days greyed out when bars are unavailable, a match screen with a pencil/edit menu (replan, cancel, reactivate), a wallet showing tokens (including 0.5), and a post-date feedback flow ([FAQ](https://breeze.social/faq), [Imperfect Idealist](https://imperfectidealist.com/breeze-dating-app-review-nyc/)). Visual styling of the app itself is **unverified**. The homepage mock and video suggest it carries the same wine, peach and orange palette, but no screenshots were inspected.

---

## 3. What BeSync can borrow, and what not

### 3.1 Details worth borrowing (patterns only)

1. **One cumulative, real counter as the hero of social proof.** A single large number with only the number in the accent colour, counting up on scroll. For BeSync, honest metrics such as "conversations started" or "verified members in the Netherlands", and only once the real numbers are credible. Never seed fake numbers.
2. **A stats band with one human aside.** A hard metric next to a warm one, with a short wry note in brackets. For example, a "dates that turned into a second date" stat next to a light-hearted one, in BeSync's own calm voice.
3. **Visible risk reversal next to every ask.** "No monthly fee, start and stop any time" maps to BeSync Premium and pause copy: "Pause any time, your matches wait for you" placed *at* the paywall CTA. Every commitment screen answers "what if I change my mind?" inline.
4. **Show the consequence before the action.** Breeze shows the expected freeze length *before* you cancel. For BeSync: before unmatching, leaving a Vault or pausing, show what happens and for how long, in one line, before the confirm button.
5. **Post-date or post-chat feedback with a one-way "thank you" message.** A kind closure note that the other person receives but cannot reply to. This fits BeSync's serious-relationship, low-ghosting ethos as a gentle alternative to silent unmatch, and pairs with a private "was this person respectful?" signal for reputation. It must be private and must not create a public score.
6. **A positive-conduct badge earned from the other person's feedback**, not only verification. It maps to the BeSync `reputation` domain as a quiet trust chip on profiles. The selfie check stays a separate chip, as in Breeze, so the meaning of each is clear.
7. **A shareable safety code (date ID) for "I'm meeting someone".** When BeSync users plan to meet, a short code plus a "share with a friend" sheet that support can use to act fast. Pair it with Breeze's three-part safety page structure: before, during, after the date.
8. **A plain-language "how recommendations work" page** with a "last updated" date, listing hard filters, one optional dealbreaker and why sensitive community topics are excluded. This is a trust and DSA-transparency device that suits a calm, premium brand. Link it from the discovery screen's info icon.
9. **One-tap "why did you stop?" exit survey with an honest "it felt scary" option**, on unfinished onboarding (email or push deep link), landing on a warm thank-you page. It gives cheap churn insight and signals empathy.
10. **Story-style testimonial carousel with a progress bar and per-breakpoint image crops.** Real couple stories, each with first name, age and city, and art-directed crops for phone, desktop and thumbnail. Pair it with a "share your story" link in the footer to keep the pipeline full.
11. **Sticky header that hides on scroll down and returns on scroll up** for the BeSync landing page. One persistent primary CTA, repeated about three times down the page, with commitment stepping down from "Download" to "Learn more".
12. **Inline form qualifiers and promised response times.** For any BeSync B2B page or support form: who the form is for and when they will hear back ("within 2 days"). Visible labels on every field, never placeholder-only, with a thicker focus border.
13. **Locale-native wording, not literal translation.** Breeze changes "customers" to "gasten" in Dutch. BeSync's NL copy should be written in Dutch idiom, not translated.
14. **Opacity steps of one dark ink instead of many greys** (`ink/80`, `/60`, `/30`, `/10`). This gives a calm hierarchy and a single tint system, which suits Design System 2.0 tokens.
15. **Privacy-first cookie UI** with a bottom bar, a preferences modal with real toggles and a persistent small settings button, defaulting to decline. It fits the NL/EU audience and a premium, trustworthy feel.

### 3.2 What not to copy

- **Breeze's identity:** the wine/peach/orange/lavender palette, Apris Black display type, the typewriter blank-word hero, the wordmark, any phrasing ("Love is worth the leap", "skip the chat", "Breeze Freeze", "Breeze Culture"), photos or testimonials. BeSync builds its own calm, premium palette and voice.
- **The tactile, bouncy hard-shadow buttons.** The 6px jump with a solid offset shadow is playful and Gen-Z. It goes against BeSync's calm, premium bar, so a subtle opacity or scale press state is the right analogue.
- **The core mechanic: no chat, the app picks the venue, pay per date.** BeSync is chat-based (alignment, Vault). Forcing a date undermines the depth-first promise, and the venue network is an operations business BeSync does not run.
- **Punitive accountability (freezes, losing tokens, bans for cancelling).** It drives Breeze's worst reviews (refunds, frozen accounts, "rigid fine print" on [Trustpilot](https://www.trustpilot.com/review/breeze.social)). BeSync should reward follow-through, not fine flakiness.
- **Complex money rules** (half tokens, 14-day refund windows, "delivered once chat opens"). If BeSync monetises, keep it to one sentence a user can repeat.
- **Unsourced percentages** (68%, 75%+). BeSync should publish only numbers it can back, with a footnote on method.
- **Opaque attractiveness-based profile rejection.** BeSync's moderation should explain reasons and offer a fix path.
- **The daily-drop scarcity at a fixed hour** is not to be copied as-is. It suits Breeze's "every match is a date" economy, but BeSync's discovery model is its own and has to be judged on its own data.

---

*Sources were collected on 2026-12-02. Site figures (date counter, cities, bars) change daily. Review scores are snapshots.*
