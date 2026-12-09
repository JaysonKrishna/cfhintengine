# System Performance & Interview Metrics Portfolio
## CP Practice Platform with AI Hint Engine

Measured numbers you can quote, how each was measured, and the mechanism behind it.
Measurements: Apple Silicon laptop, Docker via Colima, local MongoDB 7 + Redis 7, December 2026.

---

## 1. Concurrency & Load Testing
* **Benchmark**: `server/load_test.js` fires **50 concurrent** Python "Two Sum" submissions through the API → BullMQ → Docker sandbox, then polls statuses every 250 ms.
* **Wall time for all 50 (submit → graded → recorded)**: **2.66 s – 3.38 s** over three runs with `JUDGE_CONCURRENCY=4` (≈15–19 submissions/s).
  - The earlier **4.85 s** figure came from a version of the script that polled only every 1.5 s, so it was rounded up to the polling grid. It is a valid upper bound; the 250 ms-poll number is the precise one.
* **Verdicts**: 50/50 `AC`, 0 stuck in `PENDING`.
* **Container cleanup**: **100%**. 0 leftover `cf_*` containers after every run (audited with `docker ps -a`), plus 0 leftover workspace directories.

---

## 2. Sandbox Execution & Isolation (every compile and run container)
| Control | Flag |
| :--- | :--- |
| RAM cap | `--memory 256m` **and** `--memory-swap 256m` (no swap escape) |
| CPU cap | `--cpus 1.0` |
| Network | `--network none` |
| Filesystem | `--read-only` root FS; code mounted read-only; 16 MB `noexec` tmpfs at `/tmp` |
| Privileges | `--user 1000:1000`, `--cap-drop ALL`, `--security-opt no-new-privileges` |
| Process count | `--pids-limit 64` (fork-bomb protection) |
| Output | stdout/stderr buffering capped at 8 MB |
| Time | per-test wall-clock limit (problem `timeLimitMs`), 15 s compile timeout |

Verified verdicts (`judge/runner.js`, one submission each): C++ AC, C++ CE, Python WA, `while True` → **TLE** at 2 s, 500 MB allocation → **MLE**, outbound HTTP → **RE** (name resolution fails, no network), write to `/etc` → **RE** (read-only FS), 200 child processes → **RE** (pids limit).

Cleanup: `finally` block removes the job's containers and workspace; the worker also sweeps orphaned `cf_run_*` / `cf_compile_*` containers on startup and on SIGINT/SIGTERM.

---

## 3. Queue & Process Architecture
* **BullMQ on Redis** (`submissions` queue) buffers spikes; the API only enqueues.
* **PM2**: `cf-hint-api` runs in cluster mode (one instance per core) and **does not** consume jobs; a single `cf-judge-worker` process owns the queue with `JUDGE_CONCURRENCY` slots. This keeps concurrent sandbox containers bounded (previously every API instance also ran a worker, so concurrency silently scaled with CPU count).

---

## 4. Codeforces Problemset Cache
* **Size**: 11,565 problems (live `problemset.problems`, Dec 2026).
* **Layers**: in-process memo → Redis (`cf:problemset:all`, **5-minute TTL**) → CF API; concurrent misses share one upstream request; a no-TTL stale copy is served if Codeforces is down.
* **Latency of `GET /api/cf/problems` (filtered + paginated)**: ~**735 ms** cold (CF API fetch), **1.4–4 ms** once cached. Comfortably under the 150 ms target.

---

## 5. Hint Engine: Editorial Priority & Guardrails
* **Editorial-first**: author "Hint N" spoilers are used verbatim for Levels 1–2; otherwise Gemini is grounded in the editorial; only when no usable editorial exists does Gemini generate hints alone. Each hint stores its `hintSource` (`editorial`, `editorial-grounded`, `llm`, `fallback`).
* **Editorial retrieval**: official `blogEntry.view` / `recentActions` APIs (CF HTML pages refuse server-side requests). Verified live: auto-discovered the editorial for 2294B including both setter hints (~4.8 s first time, then cached); linking blog 82142 to 1397A works; a mismatched editorial is rejected (HTTP 422); a code-only editorial is detected (`no_prose`) and falls back to the LLM.
* **No code from the editorial can leak**: `<pre>`/`<code>` blocks are stripped at parse time, before anything is stored or prompted.
* **Guardrail passes**: (1) real-code regex on all levels, (2) no fenced code blocks in L1–3, (3) L1 may not name a technique (~50 algorithm/DS terms), (4) Gemini-as-judge on L1–3 with thinking disabled so the one-word verdict isn't truncated. Up to 3 generation attempts, each rejection logged to `GuardrailViolations` and fed back into the retry prompt.
* **Unit tests**: 23 offline tests (`npm test`) covering parser, guardrail, and editorial-priority selection.
* **Cooldown**: 180 s per user per problem via atomic Redis `SET NX EX`; released automatically if no hint was issued.
