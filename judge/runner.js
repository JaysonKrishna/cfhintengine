const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');

// Unique, unguessable suffix for workspace dirs and container names
const getUniqueId = () => crypto.randomBytes(8).toString('hex');

const SANDBOX_MEMORY = '256m';
const SANDBOX_CPUS = '1.0';
const SANDBOX_UID = '1000:1000';        // non-root "user" baked into every judge image
const COMPILE_TIMEOUT_MS = 15000;
const MAX_OUTPUT_BYTES = 8 * 1024 * 1024; // stop buffering runaway stdout (output-limit DoS)
const CONTAINER_PREFIXES = ['cf_run_', 'cf_compile_'];

// Flags shared by every sandbox container (compile + run)
const hardeningFlags = ({ tmpfs = '/tmp:rw,size=16m,noexec,nosuid' } = {}) => [
  '--network', 'none',                  // no network at all
  '--memory', SANDBOX_MEMORY,           // 256 MB RAM cgroup cap...
  '--memory-swap', SANDBOX_MEMORY,      // ...and no swap on top of it
  '--cpus', SANDBOX_CPUS,               // 1.0 CPU
  '--pids-limit', '64',                 // fork-bomb protection
  '--user', SANDBOX_UID,                // never root
  '--cap-drop', 'ALL',
  '--security-opt', 'no-new-privileges',
  '--read-only',                        // read-only root filesystem
  '--tmpfs', tmpfs
];

/** Run `docker <args>` without a shell; resolves with { code, stdout, stderr }. */
const docker = (args, timeoutMs = 15000) => new Promise((resolve) => {
  execFile('docker', args, { timeout: timeoutMs }, (err, stdout, stderr) => {
    resolve({ code: err ? (err.code ?? 1) : 0, stdout: stdout || '', stderr: stderr || '' });
  });
});

const removeContainers = async (names) => {
  if (!names.length) return;
  await docker(['rm', '-f', ...names]);
};

/**
 * Remove any sandbox containers left behind by a crashed/killed worker.
 * @returns {Promise<number>} number of containers removed
 */
const cleanupOrphans = async () => {
  const names = [];
  for (const prefix of CONTAINER_PREFIXES) {
    const { code, stdout } = await docker(['ps', '-aq', '--filter', `name=${prefix}`]);
    if (code === 0) names.push(...stdout.split('\n').map((s) => s.trim()).filter(Boolean));
  }
  const unique = [...new Set(names)];
  await removeContainers(unique);
  return unique.length;
};

const NETWORK_ERROR_PATTERNS = [
  /temporary failure in name resolution/i,
  /getaddrinfo eai_again/i,
  /getaddrinfo enotfound/i,
  /network is unreachable/i,
  /connection refused/i,
  /could not resolve host/i,
  /enetunreach/i,
  /econnrefused/i,
  /ehostunreach/i,
  /socket\.gaierror/i,
  /urllib\.error\.urlerror/i,
  /connectionerror/i,
  /fetch failed/i
];

// Helper to run a process with a strict wall-clock timeout
const runContainer = (containerName, imageName, cmdArgs, input, timeLimitMs, hostTempDir) => {
  return new Promise((resolve) => {
    const startTime = process.hrtime();
    
    // Command args for docker run
    const dockerArgs = [
      'run',
      '-i',
      '--name', containerName,
      ...hardeningFlags(),
      '-v', `${hostTempDir}:/app:ro`,     // mount workspace as read-only
      imageName,
      ...cmdArgs
    ];

    const child = spawn('docker', dockerArgs);

    let stdout = '';
    let stderr = '';
    let killedByTimeout = false;

    // Hard timeout check (wall-clock)
    const timeout = setTimeout(() => {
      killedByTimeout = true;
      try {
        child.kill('SIGKILL');
      } catch (e) {}
      // Kill the container itself (killing the docker CLI client alone leaves it running)
      docker(['kill', containerName]).finally(() => {
        resolve({ status: 'TLE', stdout, stderr, runtimeMs: timeLimitMs });
      });
    }, timeLimitMs);

    // Pipe input to container's stdin
    if (input !== undefined && input !== null) {
      child.stdin.write(input);
    }
    child.stdin.end();

    child.stdout.on('data', (data) => {
      if (stdout.length < MAX_OUTPUT_BYTES) stdout += data.toString();
    });

    child.stderr.on('data', (data) => {
      if (stderr.length < MAX_OUTPUT_BYTES) stderr += data.toString();
    });

    // A solution that exits without reading stdin closes the pipe early; ignore EPIPE
    child.stdin.on('error', () => {});

    child.on('error', (err) => {
      clearTimeout(timeout);
      resolve({ status: 'RE', stdout, stderr: err.message, runtimeMs: 0 });
    });

    child.on('close', (code) => {
      clearTimeout(timeout);
      if (killedByTimeout) return; // already resolved by timeout hook

      const diff = process.hrtime(startTime);
      const runtimeMs = Math.round((diff[0] * 1000) + (diff[1] / 1000000));

      // Inspect container to check if it was OOM-killed (MLE)
      docker(['inspect', '--format', '{{.State.OOMKilled}} {{.State.ExitCode}}', containerName]).then(({ code: inspectCode, stdout: inspectStdout }) => {
        const inspectErr = inspectCode !== 0;
        let isOom = false;
        let exitCode = code;

        if (!inspectErr && inspectStdout) {
          const parts = inspectStdout.trim().split(' ');
          isOom = parts[0] === 'true';
          if (parts[1]) {
            exitCode = parseInt(parts[1], 10);
          }
        }

        const combinedOutput = (stdout || '') + '\n' + (stderr || '');
        const hasNetworkError = NETWORK_ERROR_PATTERNS.some(p => p.test(combinedOutput));
        const wasOom = isOom || (exitCode === 137 && !killedByTimeout);

        if (wasOom) {
          // OOM killed by cgroup
          resolve({ status: 'MLE', stdout, stderr, runtimeMs });
        } else if (hasNetworkError) {
          // Network connection error during execution
          resolve({ status: 'RE', stdout, stderr: stderr || 'Network isolation violation: outbound connections are blocked', runtimeMs });
        } else if (exitCode !== 0) {
          // Non-zero exit code (RE)
          resolve({ status: 'RE', stdout, stderr: stderr || `Exit code ${exitCode}`, runtimeMs });
        } else {
          resolve({ status: 'SUCCESS', stdout, stderr, runtimeMs });
        }
      });
    });
  });
};

// Main execute entrypoint for sandboxed Docker code runs
const execute = async (code, language, testCases, constraints) => {
  const timeLimit = constraints?.timeLimitMs || 2000;
  const uniqueId = getUniqueId();
  // Ensure temp runs directory is in the workspace
  const tempDir = path.join(__dirname, 'temp', uniqueId);
  
  // Host mapping directory for Docker out of Docker (DooD) environments
  const hostTempDir = process.env.HOST_JUDGE_TEMP_DIR
    ? path.join(process.env.HOST_JUDGE_TEMP_DIR, uniqueId)
    : tempDir;
  
  await fs.mkdir(tempDir, { recursive: true });
  // The sandbox runs as uid 1000; let it write the compiled binary into this private run dir.
  await fs.chmod(tempDir, 0o777);

  const containersCreated = [];
  let sourceFile = '';
  
  try {
    let imageName = '';
    let cmdArgs = [];

    if (language === 'cpp') {
      imageName = 'cf-sandbox-cpp';
      sourceFile = path.join(tempDir, 'solution.cpp');
      await fs.writeFile(sourceFile, code);

      // Compile inside container to ensure architecture match and isolate compilation
      const compileContainer = `cf_compile_${uniqueId}`;
      containersCreated.push(compileContainer);

      const compileResult = await new Promise((resolve) => {
        const compiler = spawn('docker', [
          'run',
          '--rm', // compilation container can be rm on complete
          '--name', compileContainer,
          ...hardeningFlags({ tmpfs: '/tmp:rw,size=128m,exec' }), // g++ needs scratch space
          '-v', `${hostTempDir}:/app`,         // only the run dir is writable (for the binary)
          imageName,
          'g++', '-O2', '-std=c++17', '/app/solution.cpp', '-o', '/app/solution.out'
        ]);

        let stderr = '';
        let timedOut = false;
        const timer = setTimeout(() => {
          timedOut = true;
          docker(['kill', compileContainer]);
          compiler.kill('SIGKILL');
        }, COMPILE_TIMEOUT_MS);

        compiler.stderr.on('data', (data) => { if (stderr.length < 64 * 1024) stderr += data.toString(); });
        compiler.on('error', (err) => { clearTimeout(timer); resolve({ ok: false, stderr: err.message }); });
        compiler.on('close', (code) => {
          clearTimeout(timer);
          resolve({ ok: code === 0 && !timedOut, stderr: timedOut ? 'Compilation timed out' : stderr });
        });
      });

      if (!compileResult.ok) {
        return {
          verdict: 'CE',
          runtimeMs: 0,
          memoryMb: 0,
          error: compileResult.stderr
        };
      }

      cmdArgs = ['/app/solution.out'];

    } else if (language === 'python') {
      imageName = 'cf-sandbox-python';
      sourceFile = path.join(tempDir, 'solution.py');
      await fs.writeFile(sourceFile, code);
      cmdArgs = ['python3', '/app/solution.py'];

    } else if (language === 'javascript') {
      imageName = 'cf-sandbox-javascript';
      sourceFile = path.join(tempDir, 'solution.js');
      await fs.writeFile(sourceFile, code);
      cmdArgs = ['node', '/app/solution.js'];

    } else {
      throw new Error(`Unsupported language: ${language}`);
    }

    let maxRuntimeMs = 0;

    // Run test cases sequentially
    for (let i = 0; i < testCases.length; i++) {
      const tc = testCases[i];
      const runContainerName = `cf_run_${uniqueId}_${i}`;
      containersCreated.push(runContainerName);

      const runResult = await runContainer(
        runContainerName,
        imageName,
        cmdArgs,
        tc.input,
        timeLimit,
        hostTempDir
      );

      // Check results
      if (runResult.status === 'TLE') {
        return { verdict: 'TLE', runtimeMs: timeLimit, memoryMb: 15 };
      }
      if (runResult.status === 'MLE') {
        return { verdict: 'MLE', runtimeMs: runResult.runtimeMs, memoryMb: 256 };
      }
      if (runResult.status === 'RE') {
        return { verdict: 'RE', runtimeMs: runResult.runtimeMs, memoryMb: 15, error: runResult.stderr };
      }

      maxRuntimeMs = Math.max(maxRuntimeMs, runResult.runtimeMs);

      // Compare stdout
      const cleanExpected = tc.expectedOutput.replace(/\r\n/g, '\n').trim();
      const cleanActual = runResult.stdout.replace(/\r\n/g, '\n').trim();

      if (cleanActual !== cleanExpected) {
        return {
          verdict: 'WA',
          runtimeMs: runResult.runtimeMs,
          memoryMb: 15,
          input: tc.input,
          expected: cleanExpected,
          actual: cleanActual
        };
      }
    }

    return {
      verdict: 'AC',
      runtimeMs: maxRuntimeMs,
      memoryMb: 15
    };

  } finally {
    // Teardown: always remove every container and the workspace, even on TLE/MLE/crash
    try {
      await removeContainers(containersCreated);
    } catch (e) {}

    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch (e) {}
  }
};

module.exports = { execute, cleanupOrphans, hardeningFlags };
