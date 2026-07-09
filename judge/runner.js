const fs = require('fs/promises');
const path = require('path');
const { spawn, execSync, exec } = require('child_process');

// Helper to generate unique folder suffix
const getUniqueId = () => Math.random().toString(36).substring(2, 15);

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
      '--network', 'none',
      '--memory', '256m', // enforce 256m cgroup limit
      '--cpus', '1.0',    // enforce cpu limit
      '--read-only',
      '--tmpfs', '/tmp:rw,size=16m', // mount writable tmpfs on /tmp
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
        // Force kill the container using docker command
        execSync(`docker kill ${containerName} 2>/dev/null || true`);
      } catch (e) {}
      
      try {
        child.kill('SIGKILL');
      } catch (e) {}

      // Wait a short duration to let daemon release locks and child exit
      setTimeout(() => {
        resolve({ status: 'TLE', stdout, stderr, runtimeMs: timeLimitMs });
      }, 500);
    }, timeLimitMs);

    // Pipe input to container's stdin
    if (input !== undefined && input !== null) {
      child.stdin.write(input);
    }
    child.stdin.end();

    child.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    child.stderr.on('data', (data) => {
      stderr += data.toString();
    });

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
      exec(`docker inspect --format='{{.State.OOMKilled}} {{.State.ExitCode}}' ${containerName}`, (inspectErr, inspectStdout) => {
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
          '--network', 'none',
          '--memory', '256m',
          '--cpus', '1.0',
          '-v', `${hostTempDir}:/app`,
          imageName,
          'g++', '-O3', '-std=c++17', '/app/solution.cpp', '-o', '/app/solution.out'
        ]);

        let stderr = '';
        compiler.stderr.on('data', (data) => { stderr += data.toString(); });
        compiler.on('close', (code) => {
          resolve({ ok: code === 0, stderr });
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
    // Wait a brief moment to ensure all container processes have stopped and released locks
    await new Promise(r => setTimeout(r, 500));
    // Teardown: cleanup all containers and temporary directories
    for (const container of containersCreated) {
      try {
        execSync(`docker rm -f ${container} 2>/dev/null || true`);
      } catch (e) {}
    }

    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch (e) {}
  }
};

module.exports = { execute };
