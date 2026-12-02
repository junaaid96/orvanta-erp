# Orvanta ERP

[![Java](https://img.shields.io/badge/Java-25-orange?logo=openjdk)](https://openjdk.org/projects/jdk/25/)
[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-4.2-6DB33F?logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![Spring AI](https://img.shields.io/badge/Spring%20AI-2.1-6DB33F?logo=spring&logoColor=white)](https://spring.io/projects/spring-ai)
[![Angular](https://img.shields.io/badge/Angular-22.3-DD0031?logo=angular&logoColor=white)](https://angular.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-4.3-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Playwright](https://img.shields.io/badge/E2E-Playwright-2EAD33?logo=playwright&logoColor=white)](https://playwright.dev)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**Orvanta** is a modern, AI-assisted ERP for small and mid-sized trading businesses: inventory, sales, a full
**point of sale**, purchasing with approvals, double-entry accounting, HR & payroll, projects, and
insight tools — in one monorepo with a **Spring Boot 4.2 / Java 25** API and an **Angular 22** (zoneless, signals) SPA.

AI runs locally through **Ollama by default — no API key, no cost**. A free-tier cloud model (Groq or Gemini) can be
switched on with one environment variable.

---

## Contents
- [Features](#features)
- [Unique features](#unique-features)
- [Screenshots](#screenshots)
- [Architecture & design principles](#architecture--design-principles)
- [Tech stack & versions](#tech-stack--versions)
- [Run locally](#run-locally)
- [Demo logins](#demo-logins)
- [AI setup & API keys](#ai-setup--api-keys)
- [Testing](#testing)
- [Project layout](#project-layout)
- [Limitations](#limitations)
- [License](#license)

## Features

| Area | What you get |
|---|---|
| **Dashboard** | Revenue, profit, receivables, payables, stock value, sales trend, top products and customers, live activity |
| **Inventory** | Products & categories, multi-warehouse stock levels, transfers, adjustments, a stock-movement ledger with moving-average cost, low-stock alerts, barcode/QR labels, scan & lookup |
| **Sales** | Customers with credit limits, sales orders → confirm → delivery (stock issue) → invoice → payments, order timeline, PDF invoices, CSV export |
| **Point of sale** | Fast touch/keyboard till, barcode scanning, outlets & registers tied to warehouses, cash sessions with X/Z reports, split tenders, loyalty, park/resume, 80 mm receipts with QR, returns, offline queue, POS analytics ([details](#point-of-sale)) |
| **Purchasing** | Suppliers, purchase orders with **manager approval above a configurable threshold** (approve/reject), partial or full goods receipt (stock in at cost, AP posted), supplier payments |
| **Accounting** | Chart of accounts, automatic double-entry journals from every business event, manual journals, expenses, trial balance, P&L, balance sheet, CSV export |
| **Multi-currency** | Base currency BDT (৳) with an FX-rate table in Settings; switch the display currency anywhere |
| **HR & payroll** | Employees, departments, leave requests & approvals, monthly payroll runs that post salary journals |
| **Projects** | Projects with tasks, Kanban board, budgets and timesheets |
| **Insights** | Smart reorder, cash-flow forecast, anomaly radar |
| **AI** | Copilot chat that answers from live ERP data via tool calling; natural-language report builder |
| **Admin** | Users & roles (RBAC), company settings, **tamper-evident audit trail**, live notifications |
| **UX** | Command palette (⌘K / Ctrl K), dark mode, responsive layout, view transitions, toasts, empty states, keyboard-friendly |

### Point of sale
- **Terminal** — product grid with categories and instant search; **keyboard-wedge barcode scanners** work anywhere on the screen (and in the search box); quantity, price and per-line % discount edits; cart discount (amount or %); per-line VAT; live "N left" stock on every tile.
- **Customers & loyalty** — look up by name/phone/email/code or quick-add at the till; 1 point per ৳100 spent, redeem points as a discount.
- **Park / resume** — hold a basket under a label and resume it later from any till in the outlet.
- **Split payments** — cash (quick-tender buttons and change calculation), card and mobile wallet (bKash/Nagad, simulated) in any combination.
- **Registers & sessions** — multiple outlets, each selling from its own warehouse; open with a float, cash in/out, **X report** mid-shift and **Z report** on close with counted cash and **over/short** posted to the ledger.
- **Receipts** — 80 mm thermal-style printable receipt with QR + barcode; receipt lookup by number or QR scan; reprint.
- **Returns** — refund any quantity of any line against a receipt (cash/card/wallet), restocking at original cost and reversing loyalty.
- **Integration** — every sale issues stock in real time and posts an automatic journal (cash/bank, sales, VAT, COGS/inventory); refunds post the reverse; sales are idempotent.
- **Offline-tolerant** — the cart lives in localStorage; if the network drops, completed sales are queued and replayed automatically when it returns.
- **Cashier role** — a dedicated `CASHIER` role that only sees the till and receipts.
- **Shortcuts** — F2 pay · F3 or / search · F4 customer · F7 discount · F8 park · F9 parked sales · +/− quantity · Del remove line.
- **POS reports** — takings by cashier, register, hour of day, payment method, day and top products.

## Unique features

1. **AI Copilot on live data** — Spring AI tool calling over read-only ERP tools (stock, sales, receivables, payroll…), answered in a side panel. Works fully **offline with Ollama**.
2. **Natural-language report builder** — "top 5 customers by revenue this quarter" → a validated report spec → table + chart + CSV. Falls back to a built-in rule parser when no AI is available.
3. **Anomaly radar** — z-score outliers per expense category, probable duplicate payments, weekend/after-hours manual postings and unusually large manual journal entries.
4. **Cash-flow forecast** — rolling weekly projection (8 weeks by default, up to 26) from open invoices adjusted by your historical collection rate, supplier payables by terms and the operating-expense run-rate.
5. **Smart reorder** — reorder point = daily demand × supplier lead time + safety stock, net of incoming POs, with suggested order quantities and days of cover.
6. **Tamper-evident audit chain** — every change is appended to a SHA-256 hash chain; one click verifies the whole chain.
7. **Live notifications (SSE)** — PO approvals, low stock, overdue invoices, leave requests/decisions, payroll postings and large POS sales pushed instantly to the right roles.
8. **Command palette** — jump to any page, record or action from the keyboard.
9. **Multi-currency display** — read every screen, chart and report in another currency (e.g. USD) while the books stay in BDT.
10. **Document timelines** — every order/PO/invoice shows its full life-cycle from the audit log.
11. **Barcode & QR everywhere** — product labels, scan lookup, receipt QR that reopens the sale.
12. **Offline-tolerant POS** with automatic sale replay and register over/short accounting.

## Screenshots

All captured by Playwright (`npm run screenshots` in `e2e/`) against the seeded demo data.

### Main screens
| | |
|---|---|
| ![Login](docs/screenshots/01-login.png) Login with demo buttons | ![Dashboard](docs/screenshots/02-dashboard.png) Dashboard |
| ![Dark mode](docs/screenshots/03-dashboard-dark.png) Dark mode | ![Products](docs/screenshots/04-products.png) Products |
| ![Product QR](docs/screenshots/05-product-detail-qr.png) Product detail with QR/barcode | ![Sales orders](docs/screenshots/06-sales-orders.png) Sales orders |
| ![Invoice](docs/screenshots/07-invoice-detail.png) Invoice | ![PO approval](docs/screenshots/08-purchase-order-approval.png) Purchase-order approval |
| ![Financial reports](docs/screenshots/09-financial-reports.png) Financial reports | ![Employees](docs/screenshots/10-employees.png) Employees |
| ![Leave](docs/screenshots/11-leave.png) Leave | ![Payroll](docs/screenshots/12-payroll-run.png) Payroll run |
| ![Projects](docs/screenshots/13-projects.png) Projects | ![Kanban](docs/screenshots/14-project-kanban.png) Project Kanban |
| ![Settings](docs/screenshots/15-settings.png) Settings | |

### Unique features
| | |
|---|---|
| ![Copilot](docs/screenshots/20-ai-copilot.png) AI Copilot | ![Report builder](docs/screenshots/21-ai-report-builder.png) AI report builder |
| ![Anomalies](docs/screenshots/22-anomaly-radar.png) Anomaly radar | ![Cash flow](docs/screenshots/23-cash-flow-forecast.png) Cash-flow forecast |
| ![Reorder](docs/screenshots/24-smart-reorder.png) Smart reorder | ![Command palette](docs/screenshots/25-command-palette.png) Command palette |
| ![Notifications](docs/screenshots/26-live-notifications.png) Live notifications | ![Audit chain](docs/screenshots/27-audit-chain.png) Audit chain |
| ![USD](docs/screenshots/28-multi-currency-usd.png) Multi-currency (USD) | ![Timeline](docs/screenshots/29-order-timeline.png) Order timeline |
| ![Scan](docs/screenshots/30-barcode-scan.png) Barcode scan | |

### Point of sale
| | |
|---|---|
| ![Registers](docs/screenshots/40-pos-registers.png) Choose a register | ![Terminal](docs/screenshots/41-pos-terminal.png) Terminal with cart & loyalty customer |
| ![Split payment](docs/screenshots/42-pos-split-payment.png) Split payment with change | ![Receipt](docs/screenshots/43-pos-receipt.png) 80 mm receipt with QR |
| ![X report](docs/screenshots/44-pos-x-report.png) X report | ![POS reports](docs/screenshots/45-pos-reports.png) POS reports |
| ![Receipts](docs/screenshots/46-pos-receipts.png) Receipts & returns | ![Return](docs/screenshots/47-pos-return.png) Return against a receipt |
| ![Refunded](docs/screenshots/48-pos-refunded-receipt.png) Partially refunded receipt | ![Sessions](docs/screenshots/49-pos-sessions.png) Register sessions |

## Architecture & design principles

```mermaid
flowchart LR
  subgraph Browser["Angular 22 SPA (zoneless, signals)"]
    UI[Feature pages<br/>standalone components] --> Stores[Signal stores / httpResource]
    Stores --> Api[core/api clients]
    Api --> Int[Auth + error interceptors]
  end

  Int -- "REST /api (JWT)" --> Sec
  SSE["SSE /api/notifications/stream"] -.-> Stores

  subgraph Backend["Spring Boot 4.2 · Java 25"]
    Sec[Spring Security 7<br/>JWT + RBAC] --> Ctl[Controllers<br/>DTO records + ProblemDetail]
    Ctl --> Svc[Feature services<br/>inventory · sales · pos · purchasing<br/>accounting · hr · projects · insights]
    Svc -- "domain events" --> Ev[Event listeners<br/>notifications · alerts]
    Svc --> Repo[Spring Data JPA<br/>entity graphs, no N+1]
    Svc --> AI[AiGateway]
    AI --> Strat{{AiProvider strategy}}
    Strat --> Oll[Ollama · local, no key]
    Strat --> OAI[OpenAI-compatible<br/>Groq / Gemini free tier]
    Strat --> Rules[Rule-based fallback]
    Ev --> SSE
  end

  Repo --> PG[(PostgreSQL 18<br/>Flyway migrations)]
```

**Backend**
- **Package-by-feature** (`inventory`, `sales`, `pos`, `accounting`, …) with package-private repositories; features talk through services and **domain events**, never through each other's tables.
- **Domain events** (`PurchaseOrderApproved`, `LowStockDetected`, `PayrollPosted`, `PosSaleCompleted`, …) drive cross-cutting work such as SSE notifications — keeping services small (**SRP**) and decoupled (**OCP**).
- **Strategy pattern for AI** — `AiProvider` implementations (Ollama, OpenAI-compatible, rules) selected by configuration; callers depend on the `AiGateway` abstraction (**DIP**).
- **DTOs are Java records**; entities never leave the service layer. Errors are RFC 9457 **`ProblemDetail`** responses from one global handler.
- **No N+1** — `@EntityGraph`/fetch joins on list queries, aggregate reports in SQL `GROUP BY`.
- **Money** is `BigDecimal` with explicit rounding; pure calculators (`PosCalculator`, payroll) are unit-tested without Spring.
- Flyway owns the schema (`ddl-auto=validate`); integration tests run against embedded PostgreSQL (no Docker needed).

**Frontend**
- `core/` (API clients, auth, layout, global state) vs `shared/` (dumb UI components, pipes, utils) vs `features/` (lazy routes).
- **Zoneless + signals** everywhere: `signal`, `computed`, `linkedSignal`, `httpResource`, `input()/output()`; `OnPush` components.
- **No logic in templates** — views bind to computed signals and pipes; maths such as POS pricing lives in pure, unit-tested functions mirroring the backend.
- Functional guards/interceptors, role-aware navigation, a global error handler, accessible markup (labels, keyboard support).

**Principles** — SOLID, KISS, DRY, YAGNI; one source of truth per concern; fail fast with clear messages; idempotent writes where retries are possible (POS checkout `clientRef`).

## Tech stack & versions

| Layer | Technology |
|---|---|
| API | Java 25, Spring Boot 4.2.0, Spring Security 7, Spring Data JPA / Hibernate 7, Flyway, Spring AI 2.1.0, OpenPDF, Commons CSV, Lombok |
| Database | PostgreSQL 18 |
| Web | Angular 22.3 (zoneless, signals, standalone), TypeScript 6.0, Tailwind CSS 4.3, Chart.js 4.6, qrcode / JsBarcode |
| AI | Ollama (`qwen2.5:3b`) by default, or any OpenAI-compatible endpoint (Groq, Gemini) |
| Tests | JUnit 5 + embedded PostgreSQL (zonky), Vitest 5, Playwright 1.65 |
| Tooling | Maven wrapper, Node 22 LTS, ESLint (angular-eslint), Prettier |

## Run with Docker (one command)

**Prerequisite:** Docker with Compose v2 (Docker Desktop, or Colima + the `docker` / `docker-compose` CLI on macOS).

```bash
git clone https://github.com/junaaid96/orvanta-erp.git
cd orvanta-erp
docker compose up -d --build        # PostgreSQL 18 + Spring Boot API + Angular app (first build takes a few minutes)
```

Then open **http://localhost:4200** and click a demo-login button (e.g. `admin` / `Orvanta@123`).
The API is on http://localhost:8080 (health: `/actuator/health`, docs: `/swagger-ui.html`).

| Service | What it is | Port |
|---|---|---|
| `frontend` | Angular build served by unprivileged nginx; proxies `/api` to the API (same origin, no CORS) | 4200 |
| `backend` | Spring Boot 4 / Java 25 JRE, non-root, waits for a healthy database | 8080 |
| `postgres` | PostgreSQL 18 with a named volume (`pgdata`) | 5434 (host) |
| `ollama` | Optional local AI, only with `--profile ai` | 11434 |

```bash
docker compose --profile ai up -d                       # add Ollama (no API key needed)
docker compose exec ollama ollama pull qwen2.5:3b       # one-time model download
docker compose ps                                       # services report (healthy) when ready
docker compose logs -f backend                          # follow the API log
docker compose down                                     # stop, keep data   (add -v to wipe the database)
```

Notes: set `TZ=Asia/Dhaka` (or your zone) when running `up` so "today" in business rules such as time logging and payroll matches your
browser (default is UTC). Ports can be changed with `FRONTEND_PORT`, `BACKEND_PORT` and `POSTGRES_PORT`. To use an Ollama already running on the host,
set `DOCKER_OLLAMA_URL=http://host.docker.internal:11434`.

## Run locally (without Docker for the app)

**Prerequisites:** JDK 25, Node 22+, PostgreSQL 18 (or Docker), optionally [Ollama](https://ollama.com).

```bash
git clone https://github.com/junaaid96/orvanta-erp.git
cd orvanta-erp

# 1) Database — either Docker…
POSTGRES_PORT=5432 docker compose up -d postgres   # PostgreSQL 18 on :5432 (orvanta/orvanta)
#    …or a local PostgreSQL:
#    createuser -P orvanta && createdb -O orvanta orvanta

# 2) Optional local AI (no key needed)
ollama pull qwen2.5:3b                    # or: docker compose --profile ai up -d ollama

# 3) API  → http://localhost:8080  (migrates + seeds demo data on first start)
cd backend && ./mvnw spring-boot:run

# 4) Web  → http://localhost:4200  (proxies /api to :8080)
cd ../frontend && npm install && npm start
```

Configuration lives in the committed [`.env`](.env) (non-secret defaults, empty key placeholders), which the API
imports automatically. Override anything with real environment variables or a git-ignored `.env.local`
(e.g. `DB_URL=jdbc:postgresql://localhost:5434/orvanta`). Set `SEED_DEMO_DATA=false` for an empty company.

## Demo logins

The login page has **one-click demo buttons for every role**. All passwords: `Orvanta@123`.

| Username | Role | Name | Sees |
|---|---|---|---|
| `admin` | Admin | Junaid Islam | Everything, users, settings, audit |
| `manager` | Manager | Nadia Chowdhury | Operations, approvals, POS supervision & reports |
| `accountant` | Accountant | Farhan Ahmed | Ledger, invoices, payments, payroll, POS reports |
| `sales` | Sales | Tasnim Hossain | Customers, orders, invoices, POS till |
| `warehouse` | Warehouse | Rakib Hasan | Products, stock, receipts, scanning |
| `cashier` | Cashier | Mitu Akter | POS terminal, receipts & returns only |

Demo data: six months of trading history, 2 warehouses, 24 products, customers, suppliers, POs in every approval state,
employees and payroll, projects, and two weeks of POS shifts across 2 outlets / 3 registers.

## AI setup & API keys

**You do not need any API key.** Out of the box `AI_PROVIDER=ollama` talks to a local Ollama at
`http://localhost:11434` with `qwen2.5:3b` (≈2 GB, runs on a laptop). If Ollama isn't running, the app still works:
the Copilot shows a friendly notice and the report builder uses its built-in rule parser.

To use a free-tier cloud model instead, set in `.env.local` (never commit real keys):

```properties
AI_PROVIDER=openai
AI_API_KEY=your-key
# Groq (free tier: https://console.groq.com/keys)
AI_BASE_URL=https://api.groq.com/openai/v1
AI_MODEL=llama-3.3-70b-versatile
# — or Google Gemini (free tier: https://aistudio.google.com/apikey)
# AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
# AI_MODEL=gemini-2.5-flash
```

## Testing

```bash
cd backend  && ./mvnw verify                 # unit + integration tests (embedded PostgreSQL, no Docker)
cd frontend && npm run lint && npm test && npm run build
cd e2e      && npm install && npx playwright install chromium
            npx playwright test              # browser E2E against a running API + `ng serve`
            npm run screenshots              # regenerate docs/screenshots
```

The E2E suite drives every page and core flow (order-to-cash, procure-to-pay with approvals, payroll, leave,
projects, AI, command palette, notifications, audit chain, and a full POS shift: open → scan → split pay → receipt →
park/resume → offline queue → refund → cash out → Z report) and **fails on any console error or unexpected API error**.

## Project layout

```
orvanta-erp/
├── backend/            Spring Boot API (package-by-feature under com.orvanta.erp)
│   └── src/main/resources/db/migration   Flyway SQL
├── frontend/           Angular SPA (src/app/{core,shared,features})
├── e2e/                Playwright tests + screenshot capture
├── docs/screenshots/   README gallery
├── docker-compose.yml  Full stack: PostgreSQL 18 + API + web (+ Ollama profile)
│                       (backend/Dockerfile, frontend/Dockerfile, frontend/nginx.conf)
└── .env / .env.example Non-secret defaults
```

## Limitations
- Single company per installation (multi-company / multi-tenant is not implemented).
- Card and mobile-wallet payments at the POS are simulated (no payment gateway).
- The Docker Compose stack was built and smoke-tested end to end (health checks, demo logins, the Playwright suite against `http://localhost:4200`).

## License

[MIT](LICENSE) © 2026 Md. Junaidul Islam
