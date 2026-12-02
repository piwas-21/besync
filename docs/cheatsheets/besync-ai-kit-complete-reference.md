════════════════════════════════════════════════════════════════════════════════
BESYNC AI KIT — COMPLETE REFERENCE
v1.1.0 | 33 Commands | 23 Skills | 10 Workflows
════════════════════════════════════════════════════════════════════════════════

PLANNING & MANAGEMENT (7)
─────────────────────────────────────────────────────────────────────────────────
/plan Create implementation plan
Example: /plan Add phone verification using MessageBird

/track:new Start formal feature track
Example: /track:new mobile-auth-flow

/track:status View current track progress and next task
Example: /track:status

/track:complete Archive completed track, update PROGRESS.md
Example: /track:complete

/track:pause Pause current track to switch context
Example: /track:pause

/track:resume Resume a paused track
Example: /track:resume user-profile-v2

/setup Configure project context (product, tech, workflow)
Example: /setup --verify

ONBOARDING (1)
─────────────────────────────────────────────────────────────────────────────────
/onboard 5-step structured team member introduction
Example: /onboard --quick
Example: /onboard --focus backend

DEVELOPMENT (3)
─────────────────────────────────────────────────────────────────────────────────
/tdd Test-driven development (write test first)
Example: /tdd Create VerificationService with sendOTP method

/implement Execute plan with automatic progress tracking
Example: /implement
Example: /implement --auto
Example: /implement --phase 2

/build-fix Analyze and fix build/compilation errors
Example: /build-fix

QUALITY (3)
─────────────────────────────────────────────────────────────────────────────────
/verify Full verification loop (build, lint, test, security)
Example: /verify

/code-review Quality and security code review
Example: /code-review
Example: /code-review services/core-api/src/domains/auth/

/security-scan OWASP Top 10 vulnerability scan
Example: /security-scan
Example: /security-scan Check authentication module

GIT & PULL REQUESTS (3)
─────────────────────────────────────────────────────────────────────────────────
/pr Create PR with auto-generated description
Example: /pr
Example: /pr --draft

/git Smart git with semantic commits
Example: /git commit "Add phone verification"
Example: /git push

/review-pr Review existing pull request
Example: /review-pr 42
Example: /review-pr --thorough

RESEARCH & EXPLORATION (3)
─────────────────────────────────────────────────────────────────────────────────
/research Structured web research with sources
Example: /research Best practices for phone verification UX
Example: /research Compare SMS providers for EU

/brainstorm Multi-perspective ideation from all agents
Example: /brainstorm How should we handle profile moderation?
Example: /brainstorm Alternative auth flows

/scout Codebase exploration and architecture discovery
Example: /scout How does auth flow work in this codebase?
Example: /scout Find all API endpoints

DATABASE & INTEGRATION (2)
─────────────────────────────────────────────────────────────────────────────────
/db Database schema design with Prisma
Example: /db Design schema for user preferences
Example: /db Add relation between User and Notification

/integrate Third-party service integration
Example: /integrate Set up MessageBird for SMS
Example: /integrate Add Stripe payment gateway

OPERATIONS & DEVOPS (5)
─────────────────────────────────────────────────────────────────────────────────
/deploy Deployment orchestration with pre-flight checks
Example: /deploy staging
Example: /deploy production --dry-run

/rollback Safe rollback with data migration verification
Example: /rollback to v2.3.1
Example: /rollback --steps 2

/notify Multi-platform notifications (Slack, email, etc.)
Example: /notify "Deployment complete" --slack
Example: /notify "Build failed" --email --urgent

/metrics Performance metrics dashboard
Example: /metrics
Example: /metrics --weekly

/insights AI pattern recognition and optimization suggestions
Example: /insights
Example: /insights --focus performance

SESSION MANAGEMENT (3)
─────────────────────────────────────────────────────────────────────────────────
/status Show current session, sprint, and task status
Example: /status

/learn Extract and save reusable patterns from session
Example: /learn

/compact Manage context window, summarize conversation
Example: /compact

KNOWLEDGE & ANALYSIS (5)
─────────────────────────────────────────────────────────────────────────────────
/knowledge Query knowledge base and past decisions
Example: /knowledge What SMS provider did we choose?
Example: /knowledge How does user syncing work?

/index Reindex codebase for RAG retrieval
Example: /index

/analyze-image Visual analysis of screenshots/mockups
Example: /analyze-image [attach screenshot] Check design system

/eval Run performance metrics and benchmarks
Example: /eval

/checkpoint Save session state for recovery
Example: /checkpoint

════════════════════════════════════════════════════════════════════════════════
SKILLS (23) 🆕 v1.1.0
════════════════════════════════════════════════════════════════════════════════

CORE SKILLS (6) — System Capabilities
─────────────────────────────────────────────────────────────────────────────────
verification-loop Continuous quality gates (build, lint, test, security)
Trigger: /verify command
Use: Before PR creation or deployment

continuous-learning PAAL pattern extraction from sessions
Trigger: /learn command, session end
Use: Save reusable patterns for future

strategic-compact Smart context window management
Trigger: /compact, auto at 70% context
Use: Long sessions, before major context shift

eval-harness Performance evaluation framework
Trigger: /eval command, weekly assessment
Use: Track agent performance metrics

knowledge-indexing RAG-based codebase indexing
Trigger: /index, after major refactoring
Use: Enable semantic code search

image-processing Visual analysis capabilities
Trigger: /analyze-image command
Use: Screenshot analysis, UI verification

DOMAIN SKILLS (9) — Technical Expertise
─────────────────────────────────────────────────────────────────────────────────
api-patterns RESTful API design patterns
When: Designing endpoints, DTOs, controllers
Includes: NestJS, validation, Swagger docs

architecture System design & patterns (DDD, Hexagonal, CQRS)
When: Planning system structure
Includes: Module boundaries, dependency injection

clean-code Code quality principles & refactoring
When: Writing/reviewing code
Includes: SOLID, naming, function size

database-design Schema design & query optimization
When: Prisma migrations, indexes
Includes: Relations, PostGIS, performance

frontend-design React/React Native component patterns
When: Building UI components
Includes: Atomic design, hooks, state

nodejs-best-practices Node.js & NestJS patterns
When: Backend development
Includes: Async/await, error handling, modules

systematic-debugging Structured debugging methodology
When: Investigating bugs
Includes: Reproduce → Isolate → Hypothesize → Fix

testing-patterns Test strategies (unit, integration, E2E)
When: Writing tests
Includes: Jest, Playwright, mocking

typescript-expert Advanced TypeScript patterns
When: Complex type definitions
Includes: Generics, conditionals, utility types

SPECIALIZED SKILLS (8) — Extended Capabilities
─────────────────────────────────────────────────────────────────────────────────
deployment-procedures CI/CD, Docker, GitHub Actions, Vercel
When: Setting up pipelines, deploying
Includes: Pre-deploy checks, rollback plans

vulnerability-scanner Security testing (OWASP Top 10)
When: Security audits, pen testing
Includes: Input validation, JWT, rate limiting

performance-profiling Node.js & React optimization
When: Performance issues, profiling
Includes: CPU, memory, bundle size

i18n-localization Multi-language support
When: Adding translations
Includes: react-i18next, RTL, pluralization

docker-expert Container best practices
When: Dockerizing apps
Includes: Multi-stage builds, compose, security

shell-scripting Bash & PowerShell automation
When: Build scripts, automation
Includes: Cross-platform patterns

documentation-templates README, API docs, ADR standards
When: Writing documentation
Includes: JSDoc, OpenAPI, changelogs

seo-fundamentals Technical SEO & optimization
When: Web projects
Includes: Meta tags, sitemap, structured data

════════════════════════════════════════════════════════════════════════════════
WORKFLOWS (10) 🆕 v1.1.0
════════════════════════════════════════════════════════════════════════════════

/besync-development Main development workflow
─────────────────────────────────────────────────────────────────────────────────
Session initialization, context loading, Operating Constraints
Use: Start every development session
Example: /besync-development

/debug Systematic debugging workflow
─────────────────────────────────────────────────────────────────────────────────
Reproduce → Isolate → Hypothesize → Test → Fix → Verify
Use: When investigating bugs
Example: /debug API returning 500 error

/deploy Deployment checklist & procedures
─────────────────────────────────────────────────────────────────────────────────
Pre-deploy checks, deployment steps, post-deploy verification
Use: Before deploying to staging/production
Example: /deploy staging
Example: /deploy production

/test Comprehensive testing workflow
─────────────────────────────────────────────────────────────────────────────────
Unit → Integration → E2E testing with coverage
Use: Full test suite execution
Example: /test
Example: /test --coverage

/create Wizard-style feature creation
─────────────────────────────────────────────────────────────────────────────────
Interactive guidance for new features/components
Use: Starting new feature development
Example: /create component UserProfile
Example: /create api /users/:id/preferences

/brainstorm Structured ideation workflow
─────────────────────────────────────────────────────────────────────────────────
Problem → Context → Ideas → Evaluate → Recommend
Use: Exploring solutions before implementation
Example: /brainstorm How to improve matching algorithm?

/enhance Feature enhancement workflow
─────────────────────────────────────────────────────────────────────────────────
Analyze → Plan → Implement → Verify
Use: Improving existing features
Example: /enhance Add caching to user profile

/orchestrate Multi-agent task coordination
─────────────────────────────────────────────────────────────────────────────────
Route complex tasks to appropriate agents
Use: Complex cross-domain tasks
Example: /orchestrate Full security audit

/preview Preview deployment workflow
─────────────────────────────────────────────────────────────────────────────────
Deploy to preview environment for testing
Use: Testing changes before merge
Example: /preview

/ui-ux-pro-max Premium UI/UX design workflow
─────────────────────────────────────────────────────────────────────────────────
Design system compliance, accessibility, aesthetics
Use: Building polished user interfaces
Example: /ui-ux-pro-max Design settings page

════════════════════════════════════════════════════════════════════════════════
COMMON WORKFLOWS
════════════════════════════════════════════════════════════════════════════════

NEW FEATURE (Full Track):
/track:new feature-name → /implement → /verify → /code-review → /pr → /track:complete

QUICK FIX:
/status → /tdd Fix description → /verify → /checkpoint

NEW SESSION:
/besync-development → /status → [continue work]

END SESSION:
/checkpoint → /learn → /git push

NEW TEAM MEMBER:
/onboard → /setup --verify → /track:status

RESEARCH WORKFLOW:
/research topic → /brainstorm solutions → /plan implementation → /implement

DATABASE CHANGES:
/db Design schema → /plan migration → /implement → /verify

DEPLOYMENT:
/verify → /pr → [merge] → /deploy staging → /deploy production

INTEGRATION:
/research provider → /integrate service → /tdd tests → /verify

UI DEVELOPMENT:
/ui-ux-pro-max → /create component → /test → /verify

DEBUGGING SESSION:
/debug issue → /tdd fix → /verify → /checkpoint

════════════════════════════════════════════════════════════════════════════════
SUMMARY TABLE
════════════════════════════════════════════════════════════════════════════════

│ Category │ Count │ Items │
├────────────────────────┼───────┼─────────────────────────────────────────────┤
│ Commands │ 33 │ See command sections above │
├────────────────────────┼───────┼─────────────────────────────────────────────┤
│ Skills: Core │ 6 │ verification-loop, continuous-learning, │
│ │ │ strategic-compact, eval-harness, │
│ │ │ knowledge-indexing, image-processing │
├────────────────────────┼───────┼─────────────────────────────────────────────┤
│ Skills: Domain │ 9 │ api-patterns, architecture, clean-code, │
│ │ │ database-design, frontend-design, │
│ │ │ nodejs-best-practices, systematic-debugging,│
│ │ │ testing-patterns, typescript-expert │
├────────────────────────┼───────┼─────────────────────────────────────────────┤
│ Skills: Specialized │ 8 │ deployment-procedures, vulnerability-scanner│
│ │ │ performance-profiling, i18n-localization, │
│ │ │ docker-expert, shell-scripting, │
│ │ │ documentation-templates, seo-fundamentals │
├────────────────────────┼───────┼─────────────────────────────────────────────┤
│ Workflows │ 10 │ besync-development, debug, deploy, test, │
│ │ │ create, brainstorm, enhance, orchestrate, │
│ │ │ preview, ui-ux-pro-max │
├────────────────────────┼───────┼─────────────────────────────────────────────┤
│ TOTAL CAPABILITIES │ 66 │ 33 + 23 + 10 │
════════════════════════════════════════════════════════════════════════════════

                         📁 FILE LOCATIONS

════════════════════════════════════════════════════════════════════════════════

│ What You Need │ Where to Find It │
├─────────────────────────┼───────────────────────────────────────────────┤
│ Core rules & constraints│ .agent/rules.md │
│ Agent specifications │ .agent/agents/ │
│ Command documentation │ .agent/commands/ │
│ Skill definitions │ .agent/skills/{skill-name}/SKILL.md │
│ Workflow definitions │ .agent/workflows/{workflow-name}.md │
│ Session state │ .agent/session-state.json │
│ Session context │ .agent/session-context.md │
│ Past decisions │ .agent/decisions/ │
│ Validation scripts │ .agent/scripts/validate-\*.mjs │
│ Kit manifest │ .agent/manifest.json │
════════════════════════════════════════════════════════════════════════════════

                    Generated: February 5, 2026 | Antigravity AI Kit v1.1.0

════════════════════════════════════════════════════════════════════════════════
