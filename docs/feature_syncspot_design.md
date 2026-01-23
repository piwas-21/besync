# SyncSpot: Spontaneous Venue-Based Meetups

> **Status**: 📋 Design Complete  
> **Priority**: ⭐ KILLER FEATURE (3/3 Score)  
> **Inspiration**: CouchSurfing Hangouts + Enhanced for Dating/Social  
> **Date**: January 23, 2026

---

## 🎯 Core Concept

**"I'm here, I'm open to meeting someone, find me."**

SyncSpot allows users to broadcast their current location (venue) and availability for spontaneous real-world meetups.

---

## 🆚 Competitive Analysis

| Feature                         | CouchSurfing Hangouts | Bumble BFF    | Happn      | **BeSync SyncSpot**  |
| :------------------------------ | :-------------------- | :------------ | :--------- | :------------------- |
| Real-time location              | ✅                    | ❌            | ⚠️ Passive | ✅ **Active choice** |
| Venue-specific                  | ❌ General area       | ❌            | ❌         | ✅ **Exact venue**   |
| Dating-focused                  | ❌ Social only        | ❌ Friendship | ✅         | ✅ **All modes**     |
| Activity status message         | ✅                    | ❌            | ❌         | ✅ **Enhanced**      |
| Instant chat room               | ✅                    | ❌            | ❌         | ✅ **Premium**       |
| Profile preview before approach | ❌ Basic              | ❌            | ⚠️         | ✅ **Full profile**  |
| Safety features                 | ⚠️ Basic              | ❌            | ✅         | ✅ **Advanced**      |

**BeSync Advantage**: Only dating app with professional venue-based spontaneous meetups.

---

## 📱 User Experience Flow

### Flow 1: Setting a SyncSpot

```
┌─────────────────────────────────────────────────────────────┐
│                    📍 SET YOUR SYNCSPOT                      │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│   Where are you? (auto-detected or manual)                   │
│   ┌─────────────────────────────────────────────────────┐   │
│   │ ☕ Café Central - Herengracht 182, Amsterdam       │   │
│   │ 📍 You're here • Last verified: Just now           │   │
│   └─────────────────────────────────────────────────────┘   │
│                                                              │
│   What are you open to?                                      │
│   ┌───────────┐ ┌───────────┐ ┌───────────┐                │
│   │ ☕ Coffee │ │ 🍷 Drinks │ │ 💬 Chat   │                │
│   └───────────┘ └───────────┘ └───────────┘                │
│   ┌───────────┐ ┌───────────┐ ┌───────────┐                │
│   │ 🎮 Games  │ │ 📚 Study  │ │ 🎵 Music  │                │
│   └───────────┘ └───────────┘ └───────────┘                │
│                                                              │
│   Add a status message (optional):                           │
│   ┌─────────────────────────────────────────────────────┐   │
│   │ "Working on my laptop, happy to take a break for    │   │
│   │  coffee if interesting conversation awaits! 😊"      │   │
│   └─────────────────────────────────────────────────────┘   │
│                                                              │
│   How long are you staying?                                  │
│   ○ 30 min  ◉ 1 hour  ○ 2+ hours  ○ Until I leave          │
│                                                              │
│   Visibility:                                                │
│   ◉ All compatible users  ○ Matches only  ○ Verified only   │
│                                                              │
│   ┌─────────────────────────────────────────────────────┐   │
│   │             📍 GO LIVE AT SYNCSPOT                   │   │
│   └─────────────────────────────────────────────────────┘   │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### Flow 2: Discovering Nearby SyncSpots

```
┌─────────────────────────────────────────────────────────────┐
│               📍 PEOPLE OPEN TO MEETING NOW                  │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│   [🗺️ Map View]  [📋 List View]                             │
│                                                              │
│   Within 500m of you:                                        │
│                                                              │
│   ┌─────────────────────────────────────────────────────┐   │
│   │ [📷]  Emma, 27 ✅ • 150m away                       │   │
│   │ ☕ Café Central • Open for: Coffee, Chat            │   │
│   │ "Working remotely, open to interesting convo"       │   │
│   │ ⏱️ Here for ~1 hour • Active 5 min ago             │   │
│   │ [👤 View Profile] [💬 Send Request]                 │   │
│   └─────────────────────────────────────────────────────┘   │
│                                                              │
│   ┌─────────────────────────────────────────────────────┐   │
│   │ [📷]  Marcus, 31 ✅ • 300m away                     │   │
│   │ 🍺 The Whiskey Bar • Open for: Drinks, Chat         │   │
│   │ "Solo traveler, would love to meet locals!"         │   │
│   │ ⏱️ Here for ~2 hours • Active just now              │   │
│   │ [👤 View Profile] [💬 Send Request]                 │   │
│   └─────────────────────────────────────────────────────┘   │
│                                                              │
│   ┌─────────────────────────────────────────────────────┐   │
│   │ [📷]  Yuki, 25 ✅ • 450m away                       │   │
│   │ 📚 Central Library • Open for: Study, Coffee        │   │
│   │ "Studying for exams, coffee break buddy wanted"     │   │
│   │ ⏱️ Here for ~30 min • Active 12 min ago            │   │
│   │ [👤 View Profile] [💬 Send Request]                 │   │
│   └─────────────────────────────────────────────────────┘   │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### Flow 3: Sending a Join Request

```
┌─────────────────────────────────────────────────────────────┐
│              💬 REQUEST TO JOIN EMMA'S TABLE                 │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│   You want to join Emma at Café Central                      │
│                                                              │
│   Why should Emma accept? (required)                         │
│   ┌─────────────────────────────────────────────────────┐   │
│   │ "Hey! I'm also a remote worker, 2 tables away.      │   │
│   │  Would love to chat about UX design over coffee!"   │   │
│   └─────────────────────────────────────────────────────┘   │
│                                                              │
│   Quick info Emma will see:                                  │
│   ├── Your name, photo, verification status                 │
│   ├── Karma score: 8.2 ⭐                                    │
│   ├── Shared interests: UX Design, Coffee, Travel           │
│   └── Alignment: 78% compatible                              │
│                                                              │
│   ┌─────────────────────────────────────────────────────┐   │
│   │              📨 SEND JOIN REQUEST                    │   │
│   └─────────────────────────────────────────────────────┘   │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### Flow 4: Receiving a Join Request

```
┌─────────────────────────────────────────────────────────────┐
│        🔔 SOMEONE WANTS TO JOIN YOUR TABLE!                  │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│   ┌─────────────────────────────────────────────────────┐   │
│   │                                                     │   │
│   │      [📷 Alex's Photo]                             │   │
│   │                                                     │   │
│   │      Alex, 29 ✅ Verified                          │   │
│   │      ⭐ Karma: 8.5 • 📍 2 tables away              │   │
│   │                                                     │   │
│   │      Alignment: 82% 💚 Strong Match                │   │
│   │                                                     │   │
│   │      Shared: UX Design, Coffee, Remote Work        │   │
│   │                                                     │   │
│   └─────────────────────────────────────────────────────┘   │
│                                                              │
│   Alex's message:                                            │
│   "Hey! I'm also a remote worker, 2 tables away.             │
│    Would love to chat about UX design over coffee!"          │
│                                                              │
│   ┌────────────┐ ┌────────────┐ ┌────────────┐             │
│   │  ❌ Decline │ │ 👤 Profile │ │ ✅ Accept  │             │
│   └────────────┘ └────────────┘ └────────────┘             │
│                                                              │
│   💡 Accepting opens a private chat to coordinate           │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

---

## 🛡️ Safety Features

### Core Safety Mechanisms

| Feature                       | Description                                |
| :---------------------------- | :----------------------------------------- |
| **Verified Only Mode**        | Only show to / see verified users          |
| **Karma Gate**                | Minimum karma score to use SyncSpot        |
| **Request Limit**             | Max 3 outgoing requests per hour           |
| **Time-Limited**              | SyncSpot auto-expires (max 4 hours)        |
| **Public Venues Only**        | GPS must match known public place          |
| **Quick Exit**                | "I left" button removes SyncSpot instantly |
| **Guardian Mode Integration** | Trusted contacts notified                  |
| **Post-Meetup Check**         | "Are you safe?" notification               |

### Anti-Harassment

| Protection              | Implementation                                 |
| :---------------------- | :--------------------------------------------- |
| **Block & Report**      | One-tap from request screen                    |
| **No Precise Location** | Venue name only, not exact GPS                 |
| **Cooling Period**      | Can't re-request same person for 24h           |
| **Decline = Invisible** | Declined users can't see your SyncSpot anymore |

---

## 💎 Premium vs Free Access (Hybrid Model)

> **Updated**: January 23, 2026 - Hybrid Model with LGBT+ Inclusive Filtering

### Core Features

| Feature                 |  Free   |   Premium    | Premium Advantage |
| :---------------------- | :-----: | :----------: | :---------------- |
| **SyncSpot açma**       | 3/hafta | ♾️ Unlimited | Sınırsız yayın    |
| **Max süre**            | 1 saat  |    4 saat    | 4x uzun           |
| **Request gönderme**    |  1/gün  |    10/gün    | 10x fazla         |
| **Görünen profil**      |    5    | ♾️ Unlimited | Herkesi gör       |
| **Yarıçap**             |  500m   |     5km      | 10x geniş         |
| **Alignment %**         |   ❌    |      ✅      | Uyumluluk görme   |
| **Priority visibility** |   ❌    |      ✅      | Listede üstte     |

### 🎯 Comprehensive Filtering System

> **Updated**: January 23, 2026 - Professional 4-Tier Filtering Architecture

---

#### Tier 1: Kritik Filtreler (Core)

| Filtre          | Açıklama                      |       Free       |     Premium      |
| :-------------- | :---------------------------- | :--------------: | :--------------: |
| **Cinsiyet**    | Dating'in temeli              | ❌ Herkesi görür | ✅ Tam özgürlük  |
| **Yaş Aralığı** | Uyumluluk için şart           |        ❌        | ✅ (18-99 arası) |
| **Mesafe**      | Pratiklik - ne kadar yürürüm? |    500m sabit    |    500m - 5km    |
| **Purpose**     | Beklenti uyumu                |     1 seçim      |   Multi-select   |

**Purpose Seçenekleri:**

- 💍 **Marriage** - Ciddi ilişki arıyorum
- ❤️ **Dating** - Flört, tanışma
- 🤝 **Socializing** - Arkadaşlık, networking

---

#### Tier 2: Mekan & Aktivite Filtreleri

| Filtre         |  Free   |     Premium     |
| :------------- | :-----: | :-------------: |
| **Venue Türü** | 2 seçim | 8 seçim (hepsi) |
| **Aktivite**   | 2 seçim | 8 seçim (hepsi) |

**Venue Türleri:**
| Venue | Emoji | Açıklama |
|:------|:-----:|:---------|
| Cafe | ☕ | Kahve, çay, light sohbet |
| Bar | 🍺 | Akşam drinks, sosyal |
| Restaurant | 🍽️ | Yemek, uzun sohbet |
| Park/Outdoor | 🌳 | Doğa, yürüyüş |
| Quiet Space | 📚 | Kütüphane, sessiz mekan |

**Aktiviteler:**
| Aktivite | Emoji | Açıklama |
|:---------|:-----:|:---------|
| Kahve/Çay | ☕ | Quick coffee |
| Drinks | 🍻 | Akşam içeceği |
| Yemek | 🍽️ | Lunch/Dinner |
| Yürüyüş | 🚶 | Walk & talk |
| Sohbet | 💬 | Sadece konuşma |

---

#### Tier 3: Trust & Quality Filtreleri

| Filtre            | Açıklama                        | Free |        Premium        |
| :---------------- | :------------------------------ | :--: | :-------------------: |
| **Verified Only** | Sadece doğrulanmış kullanıcılar |  ❌  |          ✅           |
| **Min Karma**     | Minimum topluluk puanı          |  ❌  | ✅ (50+, 100+, 200+)  |
| **Min Alignment** | Minimum uyumluluk skoru         |  ❌  | ✅ (50%+, 70%+, 90%+) |

---

#### Tier 4: Bonus Filtreler

| Filtre  | Açıklama              | Free | Premium |
| :------ | :-------------------- | :--: | :-----: |
| **Dil** | Konuşulan dil tercihi |  ❌  |   ✅    |

**Dil Seçenekleri:** Türkçe, English, Nederlands, Deutsch, Français, Español, العربية

> **Use Case**: Amsterdam, Berlin gibi uluslararası şehirlerde kritik önem taşır.

---

### 📊 Filter Summary Matrix

| Kategori  | Filtre        | Free | Premium |
| :-------- | :------------ | :--: | :-----: |
| **Core**  | Cinsiyet      |  ❌  |   ✅    |
| **Core**  | Yaş           |  ❌  |   ✅    |
| **Core**  | Mesafe        | 500m |   5km   |
| **Core**  | Purpose       |  1   |  Multi  |
| **Mekan** | Venue türü    |  2   |    8    |
| **Mekan** | Aktivite      |  2   |    8    |
| **Trust** | Verified only |  ❌  |   ✅    |
| **Trust** | Min Karma     |  ❌  |   ✅    |
| **Trust** | Min Alignment |  ❌  |   ✅    |
| **Bonus** | Dil           |  ❌  |   ✅    |

---

### ❌ Bilinçli Olarak Eklenmeyenler

| Filtre       | Neden Eklenmedi                    |
| :----------- | :--------------------------------- |
| Boy/Kilo     | Yüzeysel, SyncSpot ruhuyla uyumsuz |
| Eğitim       | Spontan buluşma için gereksiz      |
| Gelir        | Uygunsuz, discrimination riski     |
| Etnisite     | Büyük discrimination riski         |
| Din          | SyncSpot context'i için çok ağır   |
| Politika     | Tartışmalı, gereksiz               |
| Sigara/Alkol | Detay fazlası, profilde zaten var  |

---

### Timing Rules

| Kural                 |       Free       |     Premium      |
| :-------------------- | :--------------: | :--------------: |
| Max tek oturum        |      1 saat      |      4 saat      |
| "Ayrılana kadar" modu |        ❌        |        ✅        |
| Inactivity timeout    |      30 dk       |      30 dk       |
| GPS drift (200m+)     | Otomatik kapanır | Otomatik kapanır |

### Conversion Triggers

```
Free kullanıcıya gösterilen mesajlar:
├── 5. profilden sonra: "3 kişi daha yakında! Premium ile gör"
├── 1 saat dolduğunda: "Daha uzun kal! Premium ile 4 saat"
├── Haftalık 3. SyncSpot: "Limitin doldu. Premium ile sınırsız"
├── Request gönderirken: "Günlük hakkın bitti. Premium ile 10/gün"
├── Cinsiyet filtresi: "İlgilendiğin kişileri filtrele! Premium ile"
└── Yaş filtresi: "Yaş aralığı belirle! Premium ile"
```

---

## 📊 Technical Architecture

### Data Model (Conceptual)

```typescript
interface SyncSpot {
  id: string;
  userId: string;
  venue: {
    name: string;
    placeId: string; // Google Places ID
    category: VenueCategory;
    coordinates: { lat: number; lng: number };
    address: string;
  };
  status: {
    message: string; // Max 100 chars
    openFor: Activity[]; // ['coffee', 'drinks', 'chat']
    duration: '30min' | '1h' | '2h' | 'until_leave';
    visibility: 'all' | 'matches' | 'verified';
  };
  timing: {
    createdAt: Date;
    expiresAt: Date;
    lastActiveAt: Date;
  };
  isActive: boolean;
}

interface SyncSpotRequest {
  id: string;
  syncSpotId: string;
  senderId: string;
  message: string;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  sentAt: Date;
  respondedAt?: Date;
}

type VenueCategory =
  | 'cafe'
  | 'bar'
  | 'restaurant'
  | 'coworking'
  | 'library'
  | 'park'
  | 'museum'
  | 'other';

type Activity = 'coffee' | 'drinks' | 'food' | 'chat' | 'games' | 'study' | 'music' | 'walk';
```

### API Endpoints

```
POST   /syncspot              # Create SyncSpot
GET    /syncspot/nearby       # Get nearby SyncSpots
GET    /syncspot/:id          # Get specific SyncSpot
PATCH  /syncspot/:id          # Update (message, duration)
DELETE /syncspot/:id          # Deactivate (leave)

POST   /syncspot/:id/request  # Send join request
GET    /syncspot/requests     # My pending requests
PATCH  /syncspot/request/:id  # Accept/decline
```

---

## 🎯 Venue Categories & Icons

| Category   | Icon | Examples                       |
| :--------- | :--: | :----------------------------- |
| Café       |  ☕  | Starbucks, local coffee shops  |
| Bar        |  🍺  | Pubs, wine bars, cocktail bars |
| Restaurant |  🍽️  | Any dining venue               |
| Coworking  |  💼  | WeWork, local spaces           |
| Library    |  📚  | Public/university libraries    |
| Park       |  🌳  | Urban parks, gardens           |
| Museum     |  🏛️  | Art galleries, exhibitions     |
| Transport  |  🚢  | Ferry, train stations          |
| Other      |  📍  | User-specified                 |

---

## 📢 Marketing Taglines

| Slogan                                    | Use Case        |
| :---------------------------------------- | :-------------- |
| **"Be There. Be Open. BeSync."**          | Hero tagline    |
| **"Turn Any Venue Into a Meeting Point"** | Feature page    |
| **"The Smartest Way to Meet IRL"**        | App Store       |
| **"Your Table. Your Terms."**             | Privacy-focused |
| **"Spontaneous, But Safe"**               | Trust angle     |

---

## 🏆 BeSync Competitive Advantage

### vs CouchSurfing Hangouts

- **Dating-focused** (not just friendship)
- **Venue-specific** (exact place, not general area)
- **Full profile preview** before request
- **Alignment score** for compatibility
- **Karma integration** for trust

### vs Happn

- **Active choice** (not passive crossing)
- **Real-time** (not historical)
- **Status message** (intention-based)
- **Request system** (consensual approach)

### vs All Competitors

- **Only dating app** with venue-based spontaneous meetups
- **Professional UX** for safe, intentional connections
- **Integrated with BeSync ecosystem** (Karma, Trust Ladder, Digital Entropy)

---

## 📅 Sprint Assignment

**Recommended Sprint**: S6-S7 (after core features stable)

**Phases**:

1. **S6**: Basic SyncSpot (set/view/request)
2. **S7**: Premium features, Guardian integration
3. **S8**: Analytics, venue recommendations
