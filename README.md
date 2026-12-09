# Competitive Programming Practice Platform with AI Hint Engine

A comprehensive, production-grade practice platform for Competitive Programming (CP) and algorithmic problem solving. The platform features an isolated, resource-constrained Docker execution sandbox for grading user submissions and a progressive, code-aware **AI Hint Engine** that guides users through their learning struggle without leaking direct solutions.

---

## 1. System Architecture

```mermaid
flowchart TD
    User([User Browser]) -->|React UI / Monaco Editor| ReactFrontend[React Frontend]
    ReactFrontend -->|Submits Code / Requests Hints| ExpressBackend[Express API Gateway]
    
    ExpressBackend -->|Enqueues Submission| RedisQueue[Redis Queue / BullMQ]
    ExpressBackend -->|Updates solve records / Stats| MongoDB[(MongoDB Database)]
    ExpressBackend -->|Requests Progressive Hint| HintService[AI Hint Engine]
    
    RedisQueue -->|Processes Job| SandboxWorker[Queue Worker]
    SandboxWorker -->|Spawns Sandboxed Container| DockerSandbox[Docker Execution Sandbox]
    DockerSandbox -->|Verdict / Stats / Stdout| SandboxWorker
    SandboxWorker -->|Saves Verdict| MongoDB
    
    HintService -->|1. Editorial first| Editorial[Official CF Editorial<br/>via blogEntry.view API]
    HintService -->|2. Grounded / fallback generation| LLM[Google Gemini API]
    Editorial --> Guardrail[Leakage Guardrail]
    LLM --> Guardrail
    Guardrail -->|Delivers Clean Hint| ExpressBackend
```

---

## 2. Core Features

### 🌟 Struggle-First AI Coach
- **Leveled Hint Taxonomy**: Promotes conceptual growth using a 4-level coaching strategy (Approach, Paradigm, Code Diagnostics, Pseudocode Skeleton).
- **Editorial-First Hints**: When the official editorial exists, hints come from it (see below); the LLM generates hints on its own only when no editorial is available.
- **Leakage Guardrails**: Multi-pass validation (code regex, code-fence block, Level-1 technique-name scope check, Gemini-as-judge) blocks raw code in Levels 1–3; Level 4 pseudocode is still regex-checked for real code.
- **Anti-Spam Cooldown**: Enforces a strict 3-minute lockout between hints (atomic Redis `SET NX EX`).

### 📘 How a hint is chosen (editorial priority)
| Situation | Hint source | Badge in UI |
| :--- | :--- | :--- |
| Level 1/2 and the editorial has setter-written "Hint N" spoilers | The setter's own hint, verbatim | *From editorial* |
| Editorial tutorial available | Gemini, constrained to the editorial's intended approach and revealing only what the level allows | *Editorial-grounded AI* |
| Editorial available but Gemini is down / not configured | Hint derived directly from the editorial text | *From editorial* |
| No editorial (or it only contains code) | Gemini on its own | *AI-generated* |

Editorials are located through the official Codeforces API (`blogEntry.view`, `recentActions`) or the contest page when it is reachable; users can also paste an editorial link on the problem page (`POST /api/cf/problems/:contestId/:index/editorial`). The parser keeps only **this problem's** section and strips every `<pre>`/`<code>` block, so solution code never reaches the prompt, the database, or the user. The editorial text itself is never sent to the client. Local problems can carry an optional `editorial` / `editorialHints` field and follow the same rules.

### 🔒 Systems-Heavy Docker Sandbox
- **Isolation Constraints**: Spawns isolated Docker containers with blocked network access (`--network none`) and read-only filesystems.
- **Resource Control**: Limits process resources using cgroups (max 256MB RAM and 1.0 CPU).
- **Hardening**: non-root `--user 1000:1000`, `--cap-drop ALL`, `no-new-privileges`, `--pids-limit 64`, `--memory-swap` equal to the memory cap, output-size cap, 15 s compile timeout.
- **Teardown Cycle**: `finally`-block container/workspace removal per job, plus orphan sweeps on worker start and on SIGINT/SIGTERM.

### 📊 Performance & Analytics Dashboard
- Track solve rates, daily active streaks, and average hint dependency index across topics (e.g. Dynamic Programming, Graphs, Math).

### 🌐 Codeforces Integration
- Paginated search over 10K+ Codeforces problems (in-process memo → Redis with 5-minute TTL → CF API, single-flight on cache misses, stale copy if Codeforces is down).
- Split-pane workspace linking out to the Codeforces statement (CF forbids iframing).
- Editorial-first progressive hints for the live Codeforces problem set.

---

## 3. Directory Layout

```text
cf_hint_engine/
├── client/                 # React frontend (Vite-based)
│   ├── src/
│   │   ├── services/       # Centralized api service (Axios relative routing)
│   │   ├── store/          # Zustand authentication store
│   │   ├── components/     # Monaco Workspace, HintPanel, SubmissionPanel
│   │   └── pages/          # Catalog, ProblemDetail, Dashboard, Login/Register
│   └── Dockerfile          # Nginx reverse proxy static build configuration
├── server/                 # Express backend (Node/TypeScript)
│   ├── src/
│   │   ├── config/         # Zod validated configuration
│   │   ├── controllers/    # API handlers (Authentication, Problems, Analytics)
│   │   ├── services/       # Hint engine, Codeforces synchronization
│   │   ├── queue/          # BullMQ queue producers and consumers
│   │   └── server.js       # Entry point
│   ├── load_test.js        # Stress testing script
│   └── Dockerfile          # Node app server configuration
├── judge/                  # Sandbox execution service
│   ├── docker/             # Docker images per compiler language (C++, Python, JS)
│   └── runner.js           # Container lifecycle manager
├── docker-compose.prod.yml # Complete multi-container production stack
└── ecosystem.config.js     # PM2 cluster configuration file
```

---

## 4. Setup & Running Instructions

### Prerequisites
- Docker & Docker Compose
- Node.js (v20+)
- Redis & MongoDB (running locally or via docker services)

### Quick Start (Local Development)

1. **Clone & Install Dependencies**:
   ```bash
   # Install server dependencies
   cd server && npm install
   
   # Install client dependencies
   cd ../client && npm install
   ```

2. **Configure Environment Variables**:
   Create a `.env` file in the `server` directory (reference [server/.env.example](server/.env.example)):
   ```env
   PORT=5050
   MONGO_URI=mongodb://localhost:27017/cf_hint_engine
   REDIS_URL=redis://localhost:6379
   JWT_SECRET=your_super_secret_jwt_key
   GEMINI_API_KEY=your_gemini_api_token   # or mock_api_key_for_development to run offline
   ```

3. **Build the Sandbox Images**:
   Build the runner runtimes required by the sandbox:
   ```bash
   docker build -t cf-sandbox-cpp ./judge/docker/cpp
   docker build -t cf-sandbox-python ./judge/docker/python
   docker build -t cf-sandbox-javascript ./judge/docker/javascript
   ```

4. **Seed Database & Run Development Servers**:
   ```bash
   # Inside server directory: Seed mock data
   node seed.js
   
   # Start backend
   npm run dev
   
   # In a new terminal (inside client directory): Start frontend
   npm run dev
   ```
   Open `http://localhost:5173` to access the application.

---

## 5. Production & Process Clustering (PM2)

`ecosystem.config.js` runs two apps:
- **`cf-hint-api`** — the stateless Express API in cluster mode (one instance per core, `RUN_WORKER_IN_PROCESS=false`).
- **`cf-judge-worker`** — a single BullMQ consumer (`worker.js`) with `JUDGE_CONCURRENCY` sandbox slots, so the number of concurrent containers stays fixed no matter how many API instances run.

In development, `npm run dev` runs the worker inside the API process.

```bash
# Start backend in cluster mode
cd server
npm run pm2:start

# Monitor status and logs
npm run pm2:status
npm run pm2:logs

# Stop cluster instances
npm run pm2:stop
```

---

## 6. Dockerized Production Stack

To spin up the entire application stack (Nginx frontend, Express backend, MongoDB, Redis) inside Docker:
```bash
# Start production stack
docker compose -f docker-compose.prod.yml up --build -d

# Stop production stack
docker compose -f docker-compose.prod.yml down
```

---

## 7. Load Testing & Sandbox Verification

Unit tests (editorial parser, guardrail, editorial-first hint selection; run offline):
```bash
cd server
npm test
```

To run stress tests simulating concurrent users (needs the API + worker running and the DB seeded):
```bash
cd server
node load_test.js            # LOAD_TEST_URL / LOAD_TEST_N override the target and count
```
The test fires 50 concurrent submissions, grades them asynchronously, polls every 250 ms, audits container leakage, and outputs aggregate stats.
