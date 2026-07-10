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
    
    HintService -->|Fetches Prompt & Context| LLM[Google Gemini API]
    LLM -->|Validates output guardrails| Guardrail[Leakage Guardrail]
    Guardrail -->|Delivers Clean Hint| ExpressBackend
```

---

## 2. Core Features

### 🌟 Struggle-First AI Coach
- **Leveled Hint Taxonomy**: Promotes conceptual growth using a 4-level coaching strategy (Approach, Paradigm, Code Diagnostics, Pseudocode Skeleton).
- **Leakage Guardrails**: Runs validation passes on LLM responses to block raw code leaks.
- **Anti-Spam Cooldown**: Enforces a strict 3-minute lockout between hints.

### 🔒 Systems-Heavy Docker Sandbox
- **Isolation Constraints**: Spawns isolated Docker containers with blocked network access (`--network none`) and read-only filesystems.
- **Resource Control**: Limits process resources using cgroups (max 256MB RAM and 1.0 CPU).
- **Teardown Cycle**: Employs delayed process hooks to guarantee 100% container cleanup.

### 📊 Performance & Analytics Dashboard
- Track solve rates, daily active streaks, and average hint dependency index across topics (e.g. Dynamic Programming, Graphs, Math).

### 🌐 Codeforces Integration
- Paginated search over 10K+ Codeforces problems.
- Embedded split-pane Monaco workspace with Codeforces problem statement iframe.
- AI progressive hints available for live Codeforces problem set.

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
   Create a `.env` file in the `server` directory (reference [server/.env.example](file:///Users/jaysonkrishna/cf_hint_engine/server/.env.example)):
   ```env
   PORT=5050
   MONGO_URI=mongodb://localhost:27017/cf_hint_engine
   REDIS_URL=redis://localhost:6379
   JWT_SECRET=your_super_secret_jwt_key
   GEMINI_API_KEY=your_gemini_api_token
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

To deploy the backend under PM2 with multi-core clustering:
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

To run stress tests simulating concurrent users:
```bash
cd server
node load_test.js
```
The test fires 50 concurrent submissions, grades them asynchronously, audits container leakage, and outputs aggregate stats.
