const fs = require('fs/promises');
const path = require('path');
const { spawn } = require('child_process');
const os = require('os');

// Helper to generate unique folder suffix
const getUniqueId = () => Math.random().toString(36).substring(2, 15);

// Helper to run child process with piped input and hard timeout
const runProcess = (command, args, input, timeLimitMs) => {
  return new Promise((resolve) => {
    const startTime = process.hrtime();
    const child = spawn(command, args);

    let stdout = '';
    let stderr = '';
    let killed = false;

    // Hard timeout check
    const timeout = setTimeout(() => {
      killed = true;
      try {
        child.kill('SIGKILL');
      } catch (e) {}
      resolve({ status: 'TLE', stdout, stderr, runtimeMs: timeLimitMs });
    }, timeLimitMs);

    // Pipe test case input to stdin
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
      if (killed) return; // already resolved by timeout hook

      const diff = process.hrtime(startTime);
      const runtimeMs = Math.round((diff[0] * 1000) + (diff[1] / 1000000));

      if (code !== 0) {
        resolve({ status: 'RE', stdout, stderr, runtimeMs });
      } else {
        resolve({ status: 'SUCCESS', stdout, stderr, runtimeMs });
      }
    });
  });
};

// Main execute entrypoint for unsandboxed local code runs
const execute = async (code, language, testCases, constraints) => {
  const timeLimit = constraints?.timeLimitMs || 2000;
  const uniqueId = getUniqueId();
  const tempDir = path.join(os.tmpdir(), `cf_submission_${uniqueId}`);
  
  await fs.mkdir(tempDir, { recursive: true });

  let sourceFile = '';
  let exeFile = '';

  try {
    if (language === 'cpp') {
      sourceFile = path.join(tempDir, 'solution.cpp');
      exeFile = path.join(tempDir, 'solution.out');
      await fs.writeFile(sourceFile, code);

      // Compile C++ solution
      const compileResult = await new Promise((resolve) => {
        const compiler = spawn('g++', ['-O3', '-std=c++17', sourceFile, '-o', exeFile]);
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
    } else if (language === 'python') {
      sourceFile = path.join(tempDir, 'solution.py');
      await fs.writeFile(sourceFile, code);
    } else if (language === 'javascript') {
      sourceFile = path.join(tempDir, 'solution.js');
      await fs.writeFile(sourceFile, code);
    } else {
      throw new Error(`Unsupported language: ${language}`);
    }

    let maxRuntimeMs = 0;

    // Execute all test cases sequentially
    for (let i = 0; i < testCases.length; i++) {
      const tc = testCases[i];
      let runResult;

      if (language === 'cpp') {
        runResult = await runProcess(exeFile, [], tc.input, timeLimit);
      } else if (language === 'python') {
        runResult = await runProcess('python3', [sourceFile], tc.input, timeLimit);
      } else if (language === 'javascript') {
        runResult = await runProcess('node', [sourceFile], tc.input, timeLimit);
      }

      // Check for runtime anomalies
      if (runResult.status === 'TLE') {
        return { verdict: 'TLE', runtimeMs: timeLimit, memoryMb: 15 };
      }
      if (runResult.status === 'RE') {
        return { verdict: 'RE', runtimeMs: runResult.runtimeMs, memoryMb: 15, error: runResult.stderr };
      }

      maxRuntimeMs = Math.max(maxRuntimeMs, runResult.runtimeMs);

      // Normalize outputs for comparisons (trim spaces, ignore CR/LF formatting)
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

    // All tests passed
    return {
      verdict: 'AC',
      runtimeMs: maxRuntimeMs,
      memoryMb: 15
    };

  } finally {
    // Cleanup temporary files and directory
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch (e) {
      console.error('⚠️ Failed to cleanup temp directory:', e.message);
    }
  }
};

module.exports = { execute };
