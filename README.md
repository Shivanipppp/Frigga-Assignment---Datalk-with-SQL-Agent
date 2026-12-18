# Datalk — Natural Language SQL Agent

**Datalk** is a full-stack MERN (MongoDB, Express.js, React.js, Node.js) analytical workbench that enables users to ask business questions or issue data modifications in plain English, translate them into SQL (`SELECT`, `INSERT`, `UPDATE`, `DELETE`, `CREATE TABLE`, `ALTER TABLE`, `DROP TABLE`), execute them against a relational dataset, visualize results as tables or interactive charts, and persist saved queries and execution history in MongoDB.

---

## 1. Problem & Solution

Non-technical teammates and analysts frequently depend on engineers to write SQL joins, manage database records, verify schema column names, and format summary reports. Datalk solves this bottleneck by pairing a live relational schema explorer with a server-side natural-language-to-SQL agent, full read-write SQL execution, automatic result charting, and CSV dataset importing.

---

## 2. Features & Functionality

- **Natural Language to SQL Agent**: Translates plain-English questions and data commands (e.g., *"Which industries generate the highest revenue from completed orders?"* or *"Insert a new Enterprise customer..."*) into formatted SQLite queries (`SELECT`, `INSERT`, `UPDATE`, `DELETE`, `CREATE TABLE`, `ALTER TABLE`, `DROP TABLE`) along with a concise explanation and suggested chart configuration.
- **Automatic Self-Repair**: If a generated query hits a schema or syntax mismatch during execution, the backend feeds the database error back to the agent once to auto-correct the SQL before returning results.
- **Full Read & Write SQL Support + System Guardrails**: Executes `SELECT`, `WITH`, `INSERT`, `UPDATE`, `DELETE`, `CREATE`, `ALTER`, and `DROP` statements while protecting SQLite system catalog tables and providing one-click seed-data reset (`POST /api/schema/reset`).
- **Interactive SQL Workbench**: Dark syntax-highlighted SQL editor (`Ctrl+Enter` / `Cmd+Enter` shortcut) with line numbers, SQL clause formatting, one-click identifier insertion from the schema sidebar, copy-to-clipboard, and real execution timing (`ms`) and row counts.
- **Results Grid, KPI Summary & Auto-Charting**:
  - **Split View (`Chart & Table`)**: View interactive charts and sortable data tables simultaneously alongside automatic numeric summary metrics (Sum, Average, Peak, Rows).
  - **Table View**: Sortable columns, live client-side row filtering, semantic status highlighting, tabular numeric alignment, and one-click CSV export.
  - **Chart View**: Interactive SVG Vertical Bar, Horizontal Bar, and gradient Area/Line charts with configurable X/Y axes and hover tooltips, plus metric cards for single-row aggregations.
- **Schema Explorer & CSV Import**: Inspect color-coded relational tables (`customers`, `subscriptions`, `orders`, `support_tickets`), active foreign-key relationships, and sample rows—or upload/paste a custom `.csv` file to materialize a new queryable SQL table.
- **Saved Queries & Query History (MongoDB)**: Persist execution logs (`/api/history`) and reusable named queries (`/api/saved`) in MongoDB via Mongoose (with automatic local JSON fallback in `data/store.json` when `MONGODB_URI` is not configured).
- **Light & Dark Theme Support**: Modern responsive UI with persistent Light and Dark color modes (`ThemeToggle`) across all views, charts, tables, and dialogs.

---

## 3. Technologies Used

- **MongoDB & Mongoose (`mongoose`)**: Persistent storage for `QueryHistory`, `SavedQuery`, and `CustomDataset` collections.
- **Express.js (`express`) & Node.js**: REST API backend, request validation, SQL safety guardrails, and production static serving.
- **React.js (`react` 19, `lucide-react`, Tailwind CSS v4)**: Modular single-page workbench with custom SVG charts and responsive layout.
- **TypeScript & Vite (`tsx`, `vite`)**: End-to-end static typing across client and server.
- **SQL Engine (`sql.js`)**: In-process WebAssembly SQLite 3 engine executing genuine relational joins, CTEs, and aggregations.
- **Gemini API (`@google/genai`)**: Server-side natural-language-to-SQL generation via the Interactions API.

---

## 4. Application Architecture

```text
├── server.ts                       # Express + Vite dev middleware / production server entry
├── server/
│   ├── db/persistence.ts           # Mongoose schemas & local JSON fallback repository
│   ├── routes/api.ts               # REST endpoints (/api/agent/ask, /api/queries/execute, /api/schema, /api/saved, /api/history, /api/datasets/csv)
│   ├── services/sqlAgent.ts        # Server-side @google/genai Interactions API SQL generator
│   └── sql/
│       ├── seedData.ts             # Seeded B2B SaaS relational schema & sample records
│       └── sqlEngine.ts            # sql.js initialization, read/write SQL validator, schema introspection, CSV ingestion
└── src/
    ├── App.tsx                     # Main workbench shell, theme state, and navigation
    ├── types/datalk.ts             # Shared TypeScript interfaces
    └── components/
        ├── SchemaSidebar.tsx       # Collapsible table & column tree
        ├── SqlEditorPanel.tsx      # Dark syntax-highlighted SQL editor & follow-up chips
        ├── ThemeToggle.tsx         # Persistent Light / Dark theme segmented switch
        ├── ResultsTable.tsx        # Sortable, filterable data table + CSV export
        ├── ResultsChart.tsx        # Custom SVG Bar/Horizontal/Line chart & metric summary cards
        ├── SchemaExplorerView.tsx  # Full schema inspection, reset seed action, & sample row viewer
        ├── SavedQueriesView.tsx    # CRUD management for saved queries
        ├── HistoryView.tsx         # Execution audit log
        ├── ImportCsvModal.tsx      # CSV upload/paste & type inference modal
        └── SaveQueryModal.tsx      # Save query dialog
```

### Data Flow

1. **Ask Question**: The React client posts `{ prompt }` to `POST /api/agent/ask`.
2. **Schema-Aware Generation**: `sqlAgent.ts` injects live table definitions, foreign keys, and sample rows into the system prompt and requests structured JSON (`sql`, `explanation`, `suggestedChart`, `followUpQuestions`).
3. **Validation & Execution**: `sqlEngine.ts` validates that the query does not tamper with internal SQLite system tables (`sqlite_master` / `sqlite_schema`), executes read or write SQL (`SELECT`, `WITH`, `INSERT`, `UPDATE`, `DELETE`, `CREATE`, `ALTER`, `DROP`) against `sql.js`, and measures execution latency.
4. **Persistence**: `persistence.ts` records the query, row count, status, and execution time in MongoDB (`query_histories`). Users can bookmark queries into `saved_queries` or upload custom CSV tables into `custom_datasets`.

---

## 5. Setup & Installation Instructions

### Prerequisites

- **Node.js** v20+ (tested on Node v22)
- **MongoDB** (local `mongod` instance or a MongoDB Atlas connection string)
- **Gemini API Key** (for natural-language-to-SQL generation)

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/Shivanipppp/datalk-sql-agent.git
   cd datalk-sql-agent
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure environment variables by copying `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   Update `.env` with your credentials:
   ```env
   GEMINI_API_KEY="your_gemini_api_key"
   MONGODB_URI="mongodb+srv://<user>:<password>@cluster.mongodb.net/datalk"
   APP_URL="http://localhost:3000"
   ```
   > **Note**: If `MONGODB_URI` is left blank, Datalk automatically falls back to persisting data locally in `data/store.json` so the application runs immediately without external database setup.

---

## 6. Running the Application

### Development Mode

Starts Express with Vite middleware on port `3000`:

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

### Type Check & Production Build

```bash
npm run lint
npm run build
npm start
```

---

## 7. Demonstration & API Verification

- **Live Web App URL**: `https://ais-pre-nef6zr3sxfq26mxfloe6hy-89398671088.asia-east1.run.app`
- **GitHub Profile**: `https://github.com/Shivanipppp`

### Primary Workflows

1. **Natural Language Querying & Writes**: Enter *"Show the monthly revenue trend from completed orders in 2026"* or *"Insert a new Enterprise customer..."* in the Workbench prompt bar and click **Ask Datalk**. Inspect the generated SQL, explanation, and switch between **Chart & Table**, **Table**, and **Chart** (`Bar`, `Horizontal`, `Line`).
2. **Direct SQL Editing**: Edit the SQL in the syntax-highlighted query pane (e.g., filter by `country = 'United States'` or run `UPDATE` / `INSERT`) and press `Ctrl+Enter` or click **Run SQL**.
3. **CSV Dataset Ingestion & Theme Toggle**: Click **Import CSV** in the top bar to upload/create a new SQL table, and use the **Light | Dark** theme switch in any view header.
4. **Saved Queries & History**: Save an analysis via **Save Query**, edit or re-run it from **Saved Queries**, and inspect past successes/errors in **History**.

### API Endpoints

- `GET /api/health` — Server health, storage mode (`mongodb` or `local-file`), and active table count
- `GET /api/schema` — Full table, column, and foreign-key metadata
- `GET /api/schema/:tableName/preview` — Preview up to 25 rows of a table
- `POST /api/schema/reset` — Restore core seeded tables back to initial sample state
- `POST /api/agent/ask` — Generate SQL from natural language and execute it
- `POST /api/queries/execute` — Execute read or write SQL statements directly
- `POST /api/datasets/csv` — Parse and materialize a CSV upload as a SQL table
- `DELETE /api/datasets/:tableName` — Drop a custom CSV table
- `GET /api/saved`, `POST /api/saved`, `PATCH /api/saved/:id`, `DELETE /api/saved/:id` — Manage saved queries
- `GET /api/history`, `DELETE /api/history` — Read and clear execution history

---

## 8. AI Development Experience (Code0 VS Code Extension)

During development, the **Code0** VS Code extension (`frigga.code0`) was used as an inline coding and debugging partner alongside manual verification and testing. Code0 was most effective when used for targeted structural scaffolding, edge-case review, and refactoring repetitive TypeScript/Express boilerplate, while business logic, security boundaries, and UI behavior were independently verified in the running application.

---

## 9. Specific Tasks Using Code0

### Task 1: SQL Validator & Read/Write Execution Engine (`server/sql/sqlEngine.ts`)
- **How Code0 helped**: Assisted in drafting `validateSqlStatement` and `executeSqlQuery` to support `SELECT`, `WITH`, `INSERT`, `UPDATE`, `DELETE`, `CREATE`, `ALTER`, and `DROP` while protecting internal `sqlite_master` catalog tables and returning `rows_affected` for mutations.
- **What was independently verified**: Tested `INSERT ... RETURNING *`, `UPDATE`, `DELETE`, and `CREATE TABLE` statements alongside `SELECT` aggregations, confirming live table row-count updates and clean error handling on invalid SQL.
- **Final outcome**: Delivered a full read-write SQL execution layer with `POST /api/schema/reset` so the seeded sample database can be restored anytime.

### Task 2: Mongoose Persistence Layer with Local Fallback (`server/db/persistence.ts`)
- **How Code0 helped**: Generated the initial Mongoose schemas (`QueryHistorySchema`, `SavedQuerySchema`, `CustomDatasetSchema`) and repository helper signatures.
- **What was independently verified**: Verified CRUD behavior against `/api/saved` and `/api/history`, checked that `_id` and `__v` fields were omitted from API responses, and tested startup behavior when `MONGODB_URI` is unset or unreachable.
- **Final outcome**: Implemented a dual-mode persistence layer that uses MongoDB via Mongoose when `MONGODB_URI` is configured and gracefully falls back to `data/store.json` without crashing.

### Task 3: CSV Parser & Type Inference (`server/routes/api.ts`)
- **How Code0 helped**: Helped write the RFC-style CSV line tokenizer (`parseCsvLine`) handling quoted commas and escaped double quotes, plus column type inference (`INTEGER`, `REAL`, `TEXT`).
- **What was independently verified**: Tested CSV payloads with quoted strings containing commas, empty cells, duplicate column headers, and numeric columns, confirming SQLite table creation and subsequent `SELECT` queries against imported data.
- **Final outcome**: Added unique column-name deduplication and a 1,000-row upload cap with clear validation error messages.

### Task 4: Custom SVG Chart & Axis Formatting (`src/components/ResultsChart.tsx`)
- **How Code0 helped**: Assisted in computing SVG coordinate scaling for both Bar and Line charts, including negative-value baseline handling and responsive viewBox sizing.
- **What was independently verified**: Tested single-row aggregation queries, 12-month time-series queries, and non-numeric result sets to ensure clean fallback states and accurate hover tooltip values.
- **Final outcome**: Delivered an interactive SVG chart component supporting dynamic X/Y column switching, Bar/Line toggling, and metric cards for single-row results.

---

## 10. Testing, Debugging & Known Limitations

### Verification Performed
- Ran `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) with zero TypeScript or bundle errors.
- Verified API routes (`/api/health`, `/api/schema`, `/api/schema/reset`, `/api/agent/ask`, `/api/queries/execute`, `/api/saved`, `/api/history`, `/api/datasets/csv`) against live requests and validated error responses for malformed SQL and protected system-table guards.

### Known Limitations
- **In-Memory SQL Engine**: Core seeded tables (`customers`, `subscriptions`, `orders`, `support_tickets`) live in `sql.js` in memory and reset on server restart, while custom CSV datasets, saved queries, and query history persist in MongoDB (or `data/store.json`).
- **Single-User Workspace**: No authentication/multi-tenant user isolation is implemented yet; all saved queries and history belong to the shared workspace.
- **CSV Upload Size**: Custom CSV imports are capped at 1,000 rows per table to keep in-browser previews and in-memory SQL execution fast.
