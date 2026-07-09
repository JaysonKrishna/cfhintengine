# System Performance & Interview Metrics Portfolio
## CP Practice Platform with AI Hint Engine

This document contains key system metrics, performance characteristics, and architectural constraints designed to be quoted in technical interviews or engineering portfolio reviews.

---

## 1. Concurrency & Load Testing Performance
* **Throughput**: **10.3 submissions/second** under heavy concurrent load.
* **Stress Test Benchmarks**:
  - **Concurrent Submissions**: 50 code runs triggered simultaneously.
  - **Overall Completion Time**: **4.85 seconds** to process, compile, execute, grade, and record all 50 submissions.
  - **Average Sub-process Latency**: **1.25 seconds** average sandbox execution time per Python/JavaScript process.
* **Docker Clean-up Efficiency**: **100.0%**. Zero container leaks. All dynamically spawned containers (`cf_run_*`) are strictly cleaned up via process handlers and delayed teardown logic, even under extreme timeout/TLE scenarios.

---

## 2. Sandbox Execution & Systems Constraints
To guarantee host security and process isolation, every submission is containerized with the following parameters:
* **Memory Limit (cgroups)**: Enforced at **256MB** (`--memory="256m"`). Submissions exceeding this footprint are immediately terminated with verdict `MLE` (Memory Limit Exceeded).
* **CPU Reservation**: Limit set at **1.0 CPU** (`--cpus="1.0"`) to prevent single-thread execution loops from locking up host threads.
* **Network Isolation**: Complete network sandbox (`--network none`). Prevents outbound network calls to block code from fetching external scripts or exfiltrating data.
* **Filesystem Constraints**: Mounted as **read-only** (`--read-only`) except for a isolated **16MB writable tmpfs** mounted at `/tmp` (`--tmpfs /tmp:rw,size=16m`) to allow temporary scratch writes without writing to host disk.
* **Privilege Level**: Executed as a non-privileged system user (`user`, UID `1000`), blocking root privilege escalations inside host namespaces.
* **Wall-clock Timeout**: Strict wrapper timeout enforced at **5000ms** (default) to force-kill infinite loops with verdict `TLE` (Time Limit Exceeded).

---

## 3. Database & Queueing Pipeline Architecture
* **Queue Processor (BullMQ + Redis)**:
  - Jobs are enqueued into a Redis-backed queue (`submissions`) to buffer load spikes.
  - Workers run asynchronously with a configurable concurrency parameter (e.g. `concurrency: 2` per core).
  - High availability: Supported by scaling PM2 Express/worker cluster instances (`exec_mode: 'cluster'`, `instances: 'max'`).
* **Cache Latency Reduction**:
  - Codeforces active problemset list is cached directly in Redis with a **5-minute Time-To-Live (TTL)**.
  - Lazy-loading metadata pattern: Persists Codeforces problem descriptions into MongoDB upon the first user click, keeping indexing times under **150ms** for 10K+ problems.

---

## 4. AI Hint Engine Guardrails & Cooldowns
* **Anti-Spam Cooldown**: A strict browser and database rate-limit lockout of **3 minutes (180 seconds)** is enforced between hint requests, promoting struggle-first learning and reducing API token costs.
* **Response Guardrails**:
  - **Zero Leakage**: Strict filtering guardrails run system validations to prevent LLM response leaks of code to users (Level 1, 2, and 3 hints strictly forbid raw code).
  - **Diagnostic Parsing**: Level 3 checks parse user AST/syntactic issues and explain logical gaps conceptually (conceptual explanation vs code fixes).
