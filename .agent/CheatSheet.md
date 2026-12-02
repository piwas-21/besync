# 🚀 BeSync AI Kit — CheatSheet

> **Version**: Antigravity AI Kit v2.0.0+ | **Capabilities**: 20 Agents · 38 Commands · 28 Skills · 13 Workflows
> Quick Start: Her oturum `/status` ile başlar, Session End Checklist ile biter.

---

## 📋 Session Lifecycle

### 🟢 Session Start

```
/status
```

Bu komut otomatik olarak:

1. `session-context.md` yükler (son oturum özeti, open items)
2. `session-state.json` okur (son commit, aktif branch)
3. Git durumu kontrol eder
4. Aktif task'ı gösterir

> 📌 Detay: `.agent/checklists/session-start.md`

---

### 🔴 Session End

1. **Testler/Build geçiyor mu?**
   ```bash
   pnpm test && pnpm build && pnpm lint
   ```
2. **Context güncelle**: `session-context.md` + `session-state.json`
3. **Commit ve push**:
   ```bash
   git add -A
   git commit -m "chore: end session #NNN"
   git push origin develop
   ```

> 📌 Detay: `.agent/checklists/session-end.md`

---

## ⚡ Komut Referansı — Tam Liste (38 Komut)

### 🔵 Çekirdek İş Akışı

| Komut        | Ne Yapar                                  | Örnek                         |
| :----------- | :---------------------------------------- | :---------------------------- |
| `/status`    | Oturum durumunu gösterir                  | `/status`                     |
| `/plan`      | Uygulama planı oluşturur                  | `/plan Add JWT refresh token` |
| `/implement` | Onaylanmış planı uygular                  | `/implement`                  |
| `/verify`    | Build + lint + test + security çalıştırır | `/verify --fix`               |

**Tipik akış:** `/plan` → onay → `/implement` → `/verify`

---

### 🟢 Geliştirme Komutları

| Komut        | Ne Yapar                                   | Örnek                             |
| :----------- | :----------------------------------------- | :-------------------------------- |
| `/build-fix` | Build/compilation hatalarını çözer         | `/build-fix`                      |
| `/fix`       | 🆕 Lint, type, genel kod kalitesi düzeltir | `/fix src/modules/auth/`          |
| `/refactor`  | 🆕 Kod kalitesini iyileştir (SOLID)        | `/refactor extract service layer` |
| `/tdd`       | Test-driven development akışı              | `/tdd user service`               |
| `/debug`     | Sistematik hata ayıklama                   | `/debug login fails on mobile`    |

---

### 📝 Dokümantasyon & Git

| Komut        | Ne Yapar                           | Örnek                               |
| :----------- | :--------------------------------- | :---------------------------------- |
| `/doc`       | 🆕 Dokümantasyon oluştur           | `/doc API reference for auth`       |
| `/adr`       | 🆕 Mimari Karar Kaydı (ADR)        | `/adr Switch to WebSocket for chat` |
| `/changelog` | 🆕 Commit'lerden changelog oluştur | `/changelog`                        |
| `/git`       | Git işlemleri (best practices)     | `/git merge feature/auth`           |
| `/pr`        | Pull request oluştur/yönet         | `/pr create for feature/vault`      |
| `/review-pr` | PR inceleme                        | `/review-pr #42`                    |

---

### 🔍 Keşif & Araştırma

| Komut         | Ne Yapar                          | Örnek                                         |
| :------------ | :-------------------------------- | :-------------------------------------------- |
| `/scout`      | Codebase yapısını analiz et       | `/scout src/modules`                          |
| `/research`   | Teknoloji/çözüm araştır           | `/research best WebSocket library for NestJS` |
| `/brainstorm` | Beyin fırtınası (Socratic method) | `/brainstorm Vault encryption approach`       |

---

### 🛡️ Kalite & Güvenlik

| Komut            | Ne Yapar                             | Örnek                            |
| :--------------- | :----------------------------------- | :------------------------------- |
| `/code-review`   | Kod incelemesi çalıştır              | `/code-review src/modules/auth/` |
| `/security-scan` | Güvenlik denetimi ve zafiyet tarama  | `/security-scan`                 |
| `/quality-gate`  | Zorunlu pre-task araştırma protokolü | `/quality-gate`                  |
| `/retrospective` | Tier-1 retrospektif kalite denetimi  | `/retrospective`                 |

---

### 🔧 Entegrasyon & Altyapı

| Komut        | Ne Yapar                          | Örnek                         |
| :----------- | :-------------------------------- | :---------------------------- |
| `/integrate` | 3. parti servis entegrasyonu      | `/integrate Brevo email`      |
| `/db`        | Veritabanı şema ve migration'ları | `/db add vault_entries table` |
| `/deploy`    | Hedef ortama deploy et            | `/deploy staging`             |
| `/setup`     | Proje yapılandırması              | `/setup`                      |
| `/rollback`  | Deployment geri alma              | `/rollback v1.2.1`            |

---

### 📊 Analytics & İçgörüler

| Komut       | Ne Yapar                    | Örnek       |
| :---------- | :-------------------------- | :---------- |
| `/metrics`  | Proje metriklerini göster   | `/metrics`  |
| `/insights` | Kod ve mimari içgörüler     | `/insights` |
| `/eval`     | Performance değerlendirmesi | `/eval`     |

---

### 🧠 Bağlam Yönetimi

| Komut         | Ne Yapar                           | Örnek                         |
| :------------ | :--------------------------------- | :---------------------------- |
| `/checkpoint` | İlerleme kaydet (save point)       | `/checkpoint before-refactor` |
| `/compact`    | Context sıkıştır (bellek yönetimi) | `/compact`                    |
| `/learn`      | Oturumdan pattern çıkar            | `/learn`                      |
| `/help`       | 🆕 Komut listesi ve yardım         | `/help plan`                  |

---

### 🖼️ Özel Komutlar

| Komut            | Ne Yapar              | Örnek                           |
| :--------------- | :-------------------- | :------------------------------ |
| `/analyze-image` | Görsel analiz         | `/analyze-image screenshot.png` |
| `/knowledge`     | Bilgi tabanı yönetimi | `/knowledge`                    |
| `/index`         | Codebase indeksleme   | `/index`                        |
| `/notify`        | Bildirim gönder       | `/notify task complete`         |
| `/onboard`       | Proje tanıtımı        | `/onboard`                      |
| `/track`         | İlerleme takibi       | `/track sprint-4`               |

---

## 🤖 Agent'lar (20 Uzman)

Agent'lar komutlar tarafından otomatik çağrılır:

| Agent                  | Uzmanlık Alanı                           |
| :--------------------- | :--------------------------------------- |
| `planner`              | Uygulama planlaması                      |
| `architect`            | Sistem mimarisi, ADR'ler                 |
| `database-architect`   | 🆕 PostgreSQL/Prisma/PostGIS             |
| `devops-engineer`      | 🆕 CI/CD, Docker, deployment             |
| `mobile-developer`     | 🆕 React Native / Expo                   |
| `ux-agent`             | UI/UX tasarım, bioluminescent design     |
| `security-reviewer`    | Güvenlik denetimi                        |
| `code-reviewer`        | Kod kalitesi                             |
| `tdd-guide`            | Test-driven development                  |
| `build-error-resolver` | Build hata çözümü                        |
| `refactor-cleaner`     | Refactoring                              |
| `doc-updater`          | Dokümantasyon güncelleme                 |
| `knowledge-agent`      | Bilgi yönetimi                           |
| `e2e-runner`           | End-to-end testler                       |
| `safety-agent`         | İçerik güvenliği                         |
| `matchmaking-agent`    | Eşleştirme, alignment algoritması        |
| `persona-agent`        | Kullanıcı personası                      |
| `growth-agent`         | Büyüme stratejisi                        |
| `vision-agent`         | Ürün vizyonu                             |
| `alignment-engine`     | Senkronizasyon motoru (BeSync çekirdeği) |

---

## 🛠️ Skill'ler (28 Kabiliyet)

| Kategori          | Skill'ler                                                                                     |
| :---------------- | :-------------------------------------------------------------------------------------------- |
| **Geliştirme**    | `clean-code`, `typescript-expert`, `nodejs-best-practices`, `frontend-design`, `api-patterns` |
| **Mimari**        | `architecture`, `database-design`, `docker-expert`                                            |
| **Mobil**         | `mobile-design` 🆕                                                                            |
| **Kalite**        | `testing-patterns`, `verification-loop`, `vulnerability-scanner`, `performance-profiling`     |
| **Hata Ayıklama** | `debugging-strategies` 🆕, `systematic-debugging`                                             |
| **Operasyonel**   | `deployment-procedures`, `shell-scripting`, `seo-fundamentals`                                |
| **Planlama**      | `strategic-compact`, `eval-harness`                                                           |
| **Orkestrasyon**  | `intelligent-routing`, `parallel-agents`, `behavioral-modes`, `continuous-learning`           |
| **Lokalizasyon**  | `i18n-localization`                                                                           |
| **Medya**         | `image-processing`, `knowledge-indexing`                                                      |
| **Dokümantasyon** | `documentation-templates`                                                                     |

---

## 📐 Workflow'lar (13 İş Akışı)

| Workflow              | Açıklama                     |
| :-------------------- | :--------------------------- |
| `/besync-development` | Ana geliştirme iş akışı      |
| `/create`             | Sıfırdan özellik oluşturma   |
| `/debug`              | Sistematik hata ayıklama     |
| `/deploy`             | Deployment pipeline          |
| `/enhance`            | Mevcut kodu iyileştirme      |
| `/orchestrate`        | Multi-agent orkestrasyon     |
| `/preview`            | Görsel önizleme              |
| `/test`               | Test iş akışı                |
| `/brainstorm`         | Beyin fırtınası              |
| `/status`             | Durum raporu                 |
| `/ui-ux-pro-max`      | Gelişmiş UI/UX tasarım akışı |
| `/quality-gate`       | Zorunlu araştırma protokolü  |
| `/retrospective`      | Retrospektif kalite denetimi |

---

## 📋 Checklist'ler

| Checklist         | Ne Zaman           | Dosya                         |
| :---------------- | :----------------- | :---------------------------- |
| **Session Start** | Her oturum başında | `checklists/session-start.md` |
| **Pre-Commit**    | Her commit öncesi  | `checklists/pre-commit.md`    |
| **Session End**   | Her oturum sonunda | `checklists/session-end.md`   |

### Pre-Commit (Kısa Özet)

```
✅ Debug kodu yok (console.log, debugger)
✅ Testler geçiyor (pnpm test)
✅ Build başarılı (pnpm build)
✅ Lint temiz (pnpm lint)
✅ Secret yok (API key, password)
✅ Conventional commit mesajı
```

---

## ⚖️ Trust-Grade Kısıtları

```
Trust > Optimization    → Kullanıcı güveni hiçbir zaman feda edilmez
Safety > Growth         → Güvenlik iş hedeflerinin önünde gelir
Completion > Suggestion → Yeni iş önermeden önce mevcut işi bitir
```

---

## 🎯 Sık Kullanılan Senaryolar

### Senaryo 1: Yeni Özellik

```
/status
/plan Add Focus Pulse real-time indicators
  → Plan onayla
/implement
/verify
/code-review
git commit -m "feat(pulse): add real-time focus indicators"
```

### Senaryo 2: Bug Fix

```
/status
/debug login fails after token expiry
/fix
/verify
git commit -m "fix(auth): handle expired JWT refresh"
```

### Senaryo 3: Refactoring

```
/checkpoint before-refactor
/refactor extract repository pattern
/verify
/code-review
```

### Senaryo 4: Documentation

```
/doc src/modules/vault/
/adr Choose AES-256-GCM for Vault encryption
/changelog
```

---

## 📁 Dizin Yapısı

```
.agent/
├── README.md              # Genel bakış
├── CheatSheet.md          # ← Bu dosya
├── rules.md               # Ana governance kuralları
├── product.md             # Ürün kimliği
├── session-context.md     # El ile güncellenen oturum bağlamı
├── session-state.json     # Makine tarafından okunan durum
│
├── agents/          (20)  # Uzman agent tanımları
├── commands/        (38)  # Slash komut tanımları
├── skills/          (28)  # Kabiliyet modülleri
├── workflows/       (13)  # İş akışı zincirleri
├── checklists/      (4)   # Kalite kapıları
├── decisions/       (8)   # Mimari Karar Kayıtları (ADR)
└── rules/           (5)   # Modüler governance kuralları
```

---

> **Origin**: [besync-labs/antigravity-ai-kit](https://github.com/besync-labs/antigravity-ai-kit) v2.0.0+
> **Güncelleme**: 2026-02-10
