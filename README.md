# Udhaar Tracker

> A MERN app for small shopkeepers and traders to record credit (udhaar), collect payments on time, and predict which customers are likely to pay late.

## 1. Problem and description

Small shop owners usually track udhaar in a notebook or in their head. Entries get lost, nobody knows exactly who owes what, follow-ups are forgotten, and there is no way to tell which customers tend to delay payment.

Udhaar Tracker keeps a ledger per customer and supplier, calculates balances automatically, reminds you what to collect or pay and by when, and uses a machine-learning model trained on the shop's own payment history to predict late payments and forecast the next 30 days of cash flow.

## 2. Features

**Core**
- Register and log in (JWT, bcrypt-hashed passwords, protected routes, automatic logout when a token expires)
- Customers and suppliers: add, search, filter (has dues / cleared), edit, delete
- Ledger per party: credit and payment entries with date, note, optional due date and reminder time
- Balances computed from the ledger, including partial payments and advances
- Every record is private to the logged-in user

**Reminders**
- Overdue, due today and upcoming payments, to collect and to pay
- Browser alerts at the reminder time you set (default 9:00 AM) while the app is open
- Priority view: amount multiplied by predicted chance of paying late
- One-click WhatsApp message (prefilled click-to-chat link) and call link

**AI insights**
- Late-payment risk per customer (low, medium, high) with plain-language reasons
- 30-day cash-flow forecast: money likely on time, likely late, and payables to suppliers
- Model report: AUC, accuracy against a baseline, precision, recall, F1, confusion matrix, feature importance

**Other**
- Dashboard with totals, monthly summary and forecast
- Customer statement: CSV export and print
- Light and dark mode, animated background, responsive layout
- Demo data seed script

## 3. Technologies

| Layer | Tools |
|---|---|
| Database | MongoDB, Mongoose 8 |
| Backend | Node.js, Express, JWT, bcryptjs, express-validator |
| Frontend | React 18, React Router, Vite, plain CSS |
| Machine learning | Logistic regression written from scratch in JavaScript (no ML library) |
| Testing | Jest, Supertest |
| AI assistant | Code0 (VS Code extension), see sections 8 and 9 |

## 4. Architecture

```
React (Vite)  ->  REST API (Express)  ->  Controllers  ->  Mongoose models  ->  MongoDB
  AuthContext        routes + middleware      utils / ml          User, Customer, Transaction
```
```text
udhaar-tracker/
  server/
    src/
      config/ database connection
      models/ User, Customer, Transaction
      controllers/ auth, customer, transaction, dashboard, reminder, insights
      routes/ route definitions and validation rules
      middleware/ auth (JWT), validate, errorHandler
      utils/ balance.js, reminders.js, insights.js
      ml/ settlement.js, features.js, logistic.js, risk.js
      seed.js demo data
    tests/ Jest + Supertest (API) and Jest (ML unit tests)
  client/
    src/
      pages/ Login, Register, Dashboard, Customers, CustomerDetail, Reminders, Insights
      components/ Navbar, Background, ThemeToggle, RiskChip, Avatar, Balance, ...
      hooks/ useTheme, useReminderAlerts
      services/ api.js (all API calls and token handling)
      utils/ format, whatsapp, statement
```

### Design decisions

- **Balances and reminders are computed, not stored.** They are derived from the transactions, so adding or deleting an entry can never leave a stale number.
- **Payments are matched to the oldest credit first (FIFO).** Each reminder and each model label therefore refers to one specific credit.
- **One model for customers and suppliers.** A `kind` field separates money to collect from money to pay instead of duplicating models and routes.
- **Every query filters by owner.** One user can never read or change another user's data. This is covered by tests.
- **Thin controllers, shared helpers.** Balance, reminder and insight logic live in `utils/` and `ml/` and are reused.
- **Central error handler.** Validation (400), auth (401), missing records (404) and duplicates (409) share one response shape.

### API overview

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | Create account / log in |
| GET | `/api/auth/me` | Current user |
| GET, POST | `/api/customers` | List (`?search=`, `?status=due\|clear`) / create |
| GET, PUT, DELETE | `/api/customers/:id` | Detail with history / edit / delete |
| POST | `/api/customers/:id/transactions` | Add credit or payment (optional `dueDate`, `dueTime`) |
| DELETE | `/api/transactions/:id` | Delete an entry |
| GET | `/api/dashboard` | Totals and top lists |
| GET | `/api/reminders?days=7` | Overdue, due today and upcoming |
| GET | `/api/insights/risk` | Risk score and reasons per customer |
| GET | `/api/insights/model` | Model metrics and feature importance |
| GET | `/api/insights/forecast?days=30` | Expected cash flow by week |

## How the late-payment model works

**Label.** A credit is "late" if it is paid more than 2 days after its due date, or is still unpaid past that point. Payments are matched to credits with FIFO to find the day each credit was settled.

**Features (6).** Past on-time rate, average delay in days, length of payment history, credit amount, credit term, and number of other unpaid credits.

**No label leakage.** Each credit's features use only what was known on the day it was given. A past credit whose outcome was not yet known on that day is ignored. A unit test covers this.

**Training and evaluation.**
- Time-based split: the earliest 80% of credits train the model and the latest 20% test it, so no future data reaches training.
- Logistic regression implemented from scratch: standardised features, batch gradient descent, L2 regularisation, balanced class weights.
- After the held-out evaluation, the model used for scoring is refitted on all data.
- If there are fewer than 40 labelled credits, a rule-based score is used and clearly marked as such.

**Result on the demo data** (`npm run seed`: 332 labelled credits, 45% paid late):

| Metric (held-out test set) | Value |
|---|---|
| AUC | 0.767 |
| Accuracy | 0.776 |
| Baseline accuracy (always predict the majority class) | 0.597 |

The Insights page shows precision, recall, F1 and the confusion matrix too.

> The demo data is synthetic: customers are generated from "reliable", "average" and "chronic" payer profiles with a fixed random seed. These numbers show that the pipeline works end to end. They are not a claim about accuracy on real shops.

## 5. Setup

Requirements: Node.js 18+, MongoDB running locally (or an Atlas connection string).

```bash
git clone https://github.com/NamanLabs/udhaar-tracker.git
cd udhaar-tracker

cd server
npm install
cp .env.example .env      # Windows: copy .env.example .env
# edit .env and set a long random JWT_SECRET

cd ../client
npm install
```

`server/.env`:
```
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/udhaar-tracker
JWT_SECRET=change_me
CLIENT_URL=http://localhost:5173
```

## 6. Run

```bash
# terminal 1
cd server && npm run dev      # http://localhost:5000

# terminal 2
cd client && npm run dev      # http://localhost:5173
```

**Demo data.** `cd server && npm run seed` creates a demo account (`demo@test.com` / `demo1234`) with 22 customers, 3 suppliers and about 780 entries. Dates are relative to today, so there are always overdue, due-today and upcoming reminders. The seed refuses to run when `NODE_ENV=production`.

**Tests** (use a separate `udhaar-tracker-test` database that is dropped after the run):

```bash
cd server && npm test
```

## 7. Screenshots

| | |
|---|---|
| ![Login](docs/screenshots/login.png) | ![Dashboard](docs/screenshots/dashboard.png) |
| ![Dashboard, dark mode](docs/screenshots/dashboard-dark.png) | ![Customers with risk chips](docs/screenshots/Customers.png) |
| ![Ledger](docs/screenshots/Ledger.png) | ![Ledger](docs/screenshots/Ledger-2.png) | ![Reminders](docs/screenshots/Reminders.png) | ![Reminders](docs/screenshots/Reminders-2.png) |
| ![Insights](docs/screenshots/Insights.png) | ![Insights](docs/screenshots/Insights-2.png) | ![Model report](docs/screenshots/ModelReport.png) |


## 8. AI development experience

**Code0.** I installed the Code0 extension as required, but I could not use it. Every prompt in the Code0 chat returned "Not logged in - Please run /login", and the /login command is not available inside the chat ("/login isn't available in this environment"). A screenshot of the error is in docs/code0/login-error.png. Because of this I have no Code0 sessions to report, and I have not listed any below.

**What I used instead.** I used a general-purpose AI assistant throughout the project for planning, first drafts of code, reviews and debugging help. It produced first drafts of most of the code from my requirements. My own part was the product decisions, running everything, testing, debugging, and deciding what to keep. Section 9 lists the main tasks and, for each one, what I checked myself.

**What I decided.** I rejected my first idea (a generic issue tracker) because it did not solve a real problem, and chose a credit (udhaar) ledger for small shopkeepers. I then decided on reminders with due dates and times, supplier payables, a machine-learning layer for late-payment risk, WhatsApp reminders, statement export, dark mode and a responsive layout.

**Where the AI output was wrong.** Twice a problem only showed up when I ran the code. A set of patch commands silently did not apply (a helper function name clashed with a built-in PowerShell alias), and my test run exposed it. The latest Mongoose version also failed under Jest with a driver handshake error. Both are described in section 9.

## 9. Tasks where I used AI assistance

### 1. Choosing and scoping the project
- **How AI helped:** suggested project options and their trade-offs.
- **What I did and checked:** dropped the generic issue tracker, picked the udhaar ledger, and later chose to add reminders, suppliers and the ML layer.
- **Outcome:** the feature set in section 2.

### 2. Backend API: authentication, customers, ledger, dashboard
- **How AI helped:** first drafts of the models, routes, controllers and middleware.
- **What I did and checked:** ran the server against a local MongoDB, called the endpoints from PowerShell (registered a user, added a credit of 1500 and a payment of 500, confirmed the dashboard showed 1000 outstanding), and ran the Jest and Supertest suite.
- **Outcome:** 18 passing API tests at that stage, including validation, data isolation between users and deletion rules.

### 3. Reminders and FIFO payment matching
- **How AI helped:** drafted the reminder logic and the scripts that applied the changes.
- **What I did and checked:** my first test run after applying the changes showed 8 failing tests (404 on /api/reminders). I traced it to patch commands that had not been applied because of the PowerShell alias clash, re-applied them, and got 26 passing tests.
- **Outcome:** working reminders with overdue, due-today and upcoming groups, and suppliers separated from customers.

### 4. Late-payment risk model and cash-flow forecast
- **How AI helped:** drafted the feature engineering, the logistic regression and the evaluation code.
- **What I did and checked:** ran the 11 ML unit tests (FIFO settlement, leakage, metrics, risk scoring), seeded demo data and read the held-out results: AUC 0.767 and accuracy 0.776 against a 0.597 majority-class baseline. I documented that the demo data is synthetic and listed the modelling assumptions and weaknesses under Known limitations.
- **Outcome:** the Insights page with risk per customer, forecast and model report.

### 5. Debugging Mongoose 9 under Jest
- **How AI helped:** suggested a way to isolate the problem.
- **What I did and checked:** all 18 API tests failed with a hook timeout. A plain Node connection to the same database worked, so the database was fine. Printing the error showed "Missing required sub-document 'driver' in the client metadata document", and npm ls showed Mongoose 9.13.4. I pinned Mongoose to version 8 and all tests passed.
- **Outcome:** a stable test setup, and a note in Known limitations.

### 6. Interface: layout, dark mode, responsive fixes
- **How AI helped:** generated the components and stylesheets.
- **What I did and checked:** reviewed every page in the browser, asked for the dark mode and animated background, and reported layout problems I saw (a wrapping Log out button, amounts overflowing their cards), which were then fixed.
- **Outcome:** the interface shown in the screenshots.
## Testing

45 automated tests in 4 files: authentication and validation, balances, search and filters, deletion rules, data isolation between users, dashboard totals, reminder logic (FIFO, overdue, due today, windows, reminder time), ML unit tests (settlement, leakage, logistic regression, metrics, risk scoring) and insights API tests (model report, risk ranking, forecast). The React UI was tested manually:

- [ ] Register, log in, log out; opening a protected page while logged out redirects to login
- [ ] Add, edit and delete a customer; search and filter
- [ ] Add credit and payment; balance updates; partial payment and advance
- [ ] Add a credit with a due date and reminder time; it appears on Reminders
- [ ] Priority sort, WhatsApp link, call link
- [ ] Insights: forecast, risk list, model report
- [ ] CSV export and print statement
- [ ] Dark and light mode, phone-width layout
- [ ] Wrong password, negative amount and empty name show clear errors

## Known limitations

- The demo data is synthetic. The model needs real history (at least 40 settled or overdue credits with due dates) to be meaningful; below that it falls back to a simple rule-based score.
- Credits without a due date are modelled with a 30-day term (an assumption).
- Reminders are in-app and browser notifications that work only while the app is open. SMS, WhatsApp API or email would need a background scheduler and a provider. The WhatsApp button only opens a prefilled chat.
- The risk model is trained per request from the user's own ledger; there is no caching, so very large ledgers would need a stored model.
- Payments are matched to the oldest credit automatically. There is no manual allocation per entry.
- "Today" is the server's local date, so a server in another timezone can shift a reminder by a day.
- No roles, shared access between users, pagination or data import.
- JWT is stored in localStorage and has no refresh token (7-day lifetime).
- API tests share state inside a file and must run in order (`--runInBand`).
- Because payments are matched to the oldest credit first, one old unpaid credit can make later credits look late in the training labels (label noise).
- Credits that are unpaid and not yet due have no label and are left out of training, so the held-out test set contains fewer recent credits.
- Day boundaries use UTC, so an entry saved between midnight and 5:30 AM IST without an explicit date can fall on the previous day.
- Mongoose 9 failed under Jest with a driver handshake error, so the project is pinned to Mongoose 8.

## Live demo

TODO add a link if deployed.
