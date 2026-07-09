# Agent Guidelines & Rules: CP Practice Platform with AI Hint Engine

This document defines the rules, behavior constraints, and project layout for AI agents working on the **Competitive Programming (CP) Practice Platform with AI Hint Engine**.

> [!IMPORTANT]
> **AUTO-UPDATE MODE ACTIVATED**: This document must be updated by coding agents whenever project scope, schemas, execution sandboxes, or file locations are modified, to keep all agents working in sync.

## Current Status
* **Active Phase**: Phase 5 (Analytics & Dashboard)
* **Current Task**: Define Mongoose schema for User Statistics and implement analytics reports controller.

---

## 1. Directory Structure Conventions
All code must be organized in the following project layout:
```text
cf_hint_engine/
├── client/                 # React frontend (Vite-based)
├── server/                 # Express backend (TypeScript/Node)
│   ├── src/
│   │   ├── config/          # db.js, env validation (Zod)
│   │   ├── models/          # Mongoose schemas (User, Problem, Submission, etc.)
│   │   ├── routes/          # API route definitions
│   │   ├── controllers/     # API controller logic
│   │   ├── services/        # judge.js, hintEngine.js
│   │   ├── middleware/       # auth, error handler, rate limiter
│   │   ├── queue/            # BullMQ producers/consumers
│   │   └── app.js           # App config (middlewares, CORS, routes)
│   └── server.js           # Express server entry point
├── judge/                  # Sandbox execution service
│   ├── docker/               # Dockerfiles per language
│   └── runner.js            # Container management script
├── docker-compose.yml       # Local Redis and MongoDB services
├── .env.example            # Environment variables template
└── README.md               # Project overview & running instructions
```

---

## 2. Core Principles & Philosophy
* **Struggle-First Learning**: The platform must never solve the problem for the user. The AI engine is a **hint engine**, not a solution generator.
* **Systems-Heavy Sandbox**: Submissions must be run inside secure, resource-constrained, isolated environments.
* **Data-Driven Progress**: Every hint request and solve rate must be tracked to evaluate the effectiveness of the hints.

---

## 3. Database Schema Blueprint
All database operations must adhere to the following schemas:

### Problems (`Problems` collection)
```typescript
{
  title: string,
  statement: string,
  difficulty: "Easy" | "Medium" | "Hard",
  tags: string[], // e.g., ["DP", "Graphs", "Greedy", "Math"]
  testCases: Array<{
    input: string,
    expectedOutput: string,
    isSample: boolean
  }>,
  constraints: {
    timeLimitMs: number,    // e.g., 2000 for 2s
    memoryLimitMb: number   // e.g., 256 for 256MB
  }
}
```

### Submissions (`Submissions` collection)
```typescript
{
  userId: ObjectId,
  problemId: ObjectId,
  code: string,
  language: "cpp" | "python" | "java" | "javascript",
  verdict: "AC" | "WA" | "TLE" | "MLE" | "RE" | "CE" | "PENDING",
  runtimeMs: number,
  memoryMb: number,
  timestamp: Date
}
```

### HintRequests (`HintRequests` collection)
```typescript
{
  userId: ObjectId,
  problemId: ObjectId,
  hintLevel: 1 | 2 | 3 | 4,
  hintText: string,
  userCodeSnapshot: string,
  timestamp: Date,
  solvedAfterHint: boolean // Updated post-solve
}
```

### UserStats (`UserStats` collection)
```typescript
{
  userId: ObjectId,
  solvedProblems: ObjectId[],
  hintDependency: Map<string, number>, // topic -> average hint level requested
  streak: number,
  lastActive: Date
}
```

---

## 4. The Hint Engine Taxonomy
The AI Hint Engine must generate hints strictly adhering to the 4 levels:

| Level | Name | Description & Constraint | Example |
| :--- | :--- | :--- | :--- |
| **Level 1** | Approach Nudge | Focuses on conceptual observation. No algorithms or data structures named. | *"Think about what changes when you fix one endpoint and vary the other."* |
| **Level 2** | Technique Nudge | Names the paradigm or data structure. No implementation details. | *"This is a two-pointer problem."* or *"Consider using a monotonic stack."* |
| **Level 3** | Structural Nudge | Evaluates user's code snapshot. Diagnoses the conceptual gap or bug without showing code. | *"Your loop terminates at N-1, missing the last element. Also, you are resetting the sum too early."* |
| **Level 4** | Pseudocode Skeleton | Step-by-step logic structure without syntactically valid code. | *"1. Sort inputs by X.<br>2. Maintain running max.<br>3. Binary search for matching..."* |

---

## 5. Execution Sandbox Rules
When implementing the code runner, ensure the following constraints:
1. **Isolation**: Containers must run with `--network none` and `--read-only` filesystems (except for a temporary `/tmp` or write-restricted output folder).
2. **Resource Limits**: Apply strict memory (`-m` / `--memory`) and CPU (`--cpus="1.0"`) allocations.
3. **User Privileges**: Always run commands inside the container as a non-root user (e.g., `user`).
4. **Queueing**: Never spawn unbounded Docker containers. Use BullMQ with Redis to process submissions sequentially or up to a fixed concurrency level.
5. **Cleanup**: Implement `finally` blocks and process exit handlers to clean up containers, temporary files, and Docker volumes even on timeouts or backend crashes.

---

## 6. Project Roadmap & Phase-by-Phase Checklist

### Phase 1: Auth + CRUD Skeleton
* **Backend Tasks**
  - [x] Create environmental validation helper: `server/src/config/env.js` (uses Zod to validate `PORT`, `MONGO_URI`, `JWT_SECRET`, `REDIS_URL`, `ANTHROPIC_API_KEY`, etc. at boot).
  - [x] Create Mongoose connection configurations: `server/src/config/db.js`.
  - [x] Define Mongoose model schema for Users: `server/src/models/User.js` (email, username, hashed password, pre-save encrypt, checkPassword comparison methods).
  - [x] Define Mongoose model schema for Problems: `server/src/models/Problem.js` (title, statement, difficulty tags, testCases array, time/memory limit constraints).
  - [x] Implement registration and login: `server/src/controllers/authController.js` (generates JWT token upon successful logins/registrations).
  - [x] Implement authorization extraction: `server/src/middleware/authMiddleware.js` (validates authorization headers and extracts `req.user`).
  - [x] Create CRUD endpoints: `server/src/controllers/problemController.js` (lists problems excluding hidden testcases/statements, shows problem details by ID).
  - [x] Set up routing handlers: `server/src/routes/authRoutes.js` and `server/src/routes/problemRoutes.js`.
  - [x] Set up app core wrapper: `server/src/app.js` (imports helmet, cors, parser, and registers routes).
  - [x] Set up entry file: `server/server.js` (calls config, DB init, and launches server listener).
  - [x] Write seeding script: `server/seed.js` (seeds 4 problems: Two Sum, Valid Parentheses, Min Stack, Edit Distance).
* **Frontend Tasks**
  - [x] Implement authentication store: `client/src/store/authStore.js` (manages active tokens, logins, registration requests using Zustand).
  - [x] Create page templates: `client/src/pages/Register.jsx` and `client/src/pages/Login.jsx` (validate input validation fields before dispatching state).
  - [x] Create listing page: `client/src/pages/ProblemList.jsx` (fetches problem objects, displays table grid, handles search/tag filtering).
  - [x] Create detailed workspace page layout: `client/src/pages/ProblemDetail.jsx` (shows descriptions, constraints, sample test cases).
  - [x] Create core navigators: `client/src/components/Navbar.jsx`.
* **Infra/Config Tasks**
  - [x] Establish MongoDB and Redis services configuration: `docker-compose.yml`.
  - [x] Document environment variables structure: `server/.env.example`.
* **Testing & Verification Tasks**
  - [x] Perform dry run compiling validation checking code syntax correctness.
  - [x] Run seed script and check MongoDB collection counts.
  - [x] Verify JWT registration/login authentication loops via cURL or Postman.
  - [x] Verify problem details API route blocks access to hidden testcase structures.

---

### Phase 2: Submission Pipeline (Unsandboxed)
* **Backend Tasks**
  - [x] Define Mongoose schema for Submissions: `server/src/models/Submission.js` (userId, problemId, code string, language, verdict enum, runtimeMs, memoryMb, timestamp).
  - [x] Implement local unsandboxed executor: `server/src/services/localRunner.js` (writes submission to local disk, compiles C++ using `g++` or executes Python directly using `child_process.exec`, checks stdout differences, returns verdict `AC` | `WA` | `RE` | `TLE`).
  - [x] Create submission routing controller: `server/src/controllers/submissionController.js` (handles endpoint `/api/problems/:id/submit`, triggers local execution, saves submission record in MongoDB, returns verdict details).
  - [x] Hook routing paths: `server/src/routes/submissionRoutes.js` under global routes list.
* **Frontend Tasks**
  - [x] Integrate workspace code editor: `client/src/pages/ProblemDetail.jsx` (implements `@monaco-editor/react`, language selectors, editor styling themes, and execution results dashboard panel).
  - [x] Develop submit dashboard console: `client/src/pages/ProblemDetail.jsx` (collects user editor state, posts payload, manages loading states, renders runner metrics).
* **Infra/Config Tasks**
  - [x] Configure local execution parameters: update compiler dependencies and runtime timeout flags in `server/.env`.
* **Testing & Verification Tasks**
  - [x] Submit correct solution to "Two Sum" and check if MongoDB record saves with verdict `AC`.
  - [x] Submit incorrect solution (wrong stdout) and check if record saves with verdict `WA`.
  - [x] Submit infinite loop code and check if execution terminates within timeout limits with verdict `TLE`.

---

### Phase 3: Real Sandboxed Execution (Docker/Isolation)
* **Backend Tasks**
  - [x] Configure task producer queue: `server/src/queue/submissionQueue.js` (uses BullMQ client to push submission jobs to Redis).
  - [x] Create queue execution worker listener: `server/src/queue/submissionWorker.js` (uses BullMQ worker instance to process job queues concurrently).
  - [x] Implement isolated Docker executor module: `judge/runner.js` (receives code snapshot, spins up unique isolated container, compiles, runs test cases, enforces timeout limits, outputs results).
  - [x] Enforce CPU/Memory limits: run containers with `--memory="256m"` (mapped to cgroups) and `--cpus="1.0"`.
  - [x] Enforce network isolation: run containers with `--network none`.
  - [x] Enforce permission isolation: run execution as non-root user (`user` or `node`) on a read-only filesystem inside container.
  - [x] Implement cleanup lifecycle hooks: wrap runner in a strict `finally` block ensuring container teardown and removal of temporary files even on execution crashes or timeouts.
* **Frontend Tasks**
  - [x] Update execution panel polling: modify `client/src/components/SubmissionPanel.jsx` to support async updates. Posts code, gets a submission ID, polls `/api/submissions/:id/status` endpoint until verdict is resolved.
* **Infra/Config Tasks**
  - [x] Build isolated C++ runner runtime environment: `judge/docker/cpp/Dockerfile` (sets up g++, creates non-root user, limits write permissions).
  - [x] Build isolated Python runner runtime environment: `judge/docker/python/Dockerfile` (sets up python-slim, creates non-root user).
  - [x] Build isolated JavaScript runner runtime environment: `judge/docker/javascript/Dockerfile` (sets up node-slim, uses default user `node`). Note: added to fully support JavaScript submissions in sandboxed mode.
* **Testing & Verification Tasks**
  - [x] Verify environment limits: submit memory-hog code (allocates 500MB) and verify it gets killed returning verdict `MLE`.
  - [x] Verify network blocking: submit code attempting to curl external APIs, ensure network is unreachable and returns `RE` or `WA` (resolving as host resolution fail).
  - [x] Verify zombie cleanup: run `docker ps -a` during several concurrent submissions and confirm all exited containers are pruned.

---

### Phase 4: AI Hint Engine (Leveled Hints + Guardrails)
* **Backend Tasks**
  - [x] Define Mongoose schema for Hint Requests: `server/src/models/HintRequest.js` (userId, problemId, hintLevel, hintText, userCodeSnapshot, timestamp, solvedAfterHint).
  - [x] Implement AI Hint orchestrator: `server/src/services/hintEngine.js` (connects to Anthropic API, feeds system prompts mapping taxonomy levels 1-4, parses returned strings).
  - [x] Implement code-aware diagnostic nudge (Level 3): design prompt feeding user's current code snapshot + problem context, requesting LLM to locate and explain syntax or logic errors without sharing correct code.
  - [x] Implement solution leakage guardrails: `server/src/services/guardrail.js` (checks LLM output against regex scanning for code snippets and runs a secondary LLM-as-a-judge validation check to ensure no copy-pasteable programs are returned).
  - [x] Implement request rate-limiter: `server/src/middleware/rateLimiter.js` (uses Redis connection to limit hint requests per user/problem to 1 request every 3 minutes).
  - [x] Create hint endpoints controller: `server/src/controllers/hintController.js` (validates active rate-limits, increments unlocked level counter, generates hint, executes guardrail validation, saves record, returns hint).
  - [x] Mount hint routing path: `server/src/routes/hintRoutes.js`.
* **Frontend Tasks**
  - [x] Implement progressive hint drawer: `client/src/components/HintPanel.jsx` (displays list of unlocked hints, displays locks, runs lockout countdown timer, displays warning on score deduction).
* **Infra/Config Tasks**
  - [x] Add Anthropic access credentials to configuration: update `server/.env`.
* **Testing & Verification Tasks**
  - [x] Verify Level 1/2 prompts: check that hints never mention algorithmic labels (Level 1) or specific programming steps (Level 2).
  - [x] Verify Level 3 diagnostics: submit code with index logic issues, verify LLM output identifies the index bounds error without generating replacement code.
  - [x] Verify guardrail block: mock LLM to return valid C++ code snippet, verify guardrail successfully flags leakage, rejects the block, and triggers regeneration.

---

### Phase 5: Analytics & Dashboard
* **Backend Tasks**
  - [ ] Define Mongoose schema for User Statistics: `server/src/models/UserStats.js` (userId, solvedProblems array, hintDependency map of topic -> average unlocked hint level, streak counter, lastActive date).
  - [ ] Create analytics reports controller: `server/src/controllers/analyticsController.js` (aggregates hint levels by topic, calculates solve rate with vs without hints, tracks guardrail false-positive block rates).
  - [ ] Mount analytics routes: `server/src/routes/analyticsRoutes.js`.
* **Frontend Tasks**
  - [ ] Implement visual metrics graphs: `client/src/pages/Dashboard.jsx` (integrates Chart.js or Recharts to visualize solve distributions, hint dependency levels, and streaks).
* **Testing & Verification Tasks**
  - [ ] Seed database with mock submission histories and hint requests, query analytics endpoint, and confirm calculated averages.

---

### Phase 6: Deployment & Polish
* **Deployment Tasks**
  - [ ] Perform environment variable audit to guarantee no development credentials leak.
  - [ ] PM2 / Dockerize Express server: write server execution configurations.
  - [ ] Deploy client bundle: configure build parameters for static hosting.
  - [ ] Setup production Docker environment: configure isolated networks and host volumes for container runner.
* **Polish Tasks**
  - [ ] Write documentation details: `README.md` (detailed architecture descriptions, CLI commands, environmental setups).
  - [ ] Write metrics portfolio: document numbers to quote in interview environments (solve rates, false-positive guardrail metrics, and sandbox isolation constraints).
  - [ ] Perform sandbox load test: execute 50 concurrent code submissions, verifying queue scheduling, timeouts, and resource pruning.
