const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const env = require('./src/config/env');
const connectDB = require('./src/config/db');
const User = require('./src/models/User');
const Problem = require('./src/models/Problem');
const Submission = require('./src/models/Submission');
const { execSync } = require('child_process');

const CONCURRENT_REQUESTS = Number(process.env.LOAD_TEST_N) || 50;
const POLL_INTERVAL_MS = 250;
const BACKEND_URL = process.env.LOAD_TEST_URL || 'http://127.0.0.1:5050/api';

const solutionCode = `import sys

def solve():
    lines = sys.stdin.read().split()
    if not lines:
        return
    n = int(lines[0])
    target = int(lines[1])
    nums = [int(x) for x in lines[2:]]
    seen = {}
    for i, val in enumerate(nums):
        diff = target - val
        if diff in seen:
            print(f"{seen[diff]} {i}")
            return
        seen[val] = i

if __name__ == '__main__':
    solve()
`;

const runLoadTest = async () => {
  try {
    await connectDB();

    // 1. Get or create a test user
    let user = await User.findOne({ email: 'loadtest@example.com' });
    if (!user) {
      user = new User({
        username: 'loadtester',
        email: 'loadtest@example.com',
        password: 'password123' // will be hashed in model pre-save hook
      });
      await user.save();
      console.log('🌱 Created new test user for load testing');
    }

    const token = jwt.sign({ id: user._id }, env.JWT_SECRET, { expiresIn: '1d' });
    console.log(`🔑 Generated token for user ID: ${user._id}`);

    // 2. Find Two Sum problem
    const problem = await Problem.findOne({ title: 'Two Sum' });
    if (!problem) {
      console.error('❌ "Two Sum" problem not found! Please seed the database first using "node seed.js".');
      process.exit(1);
    }
    console.log(`🎯 Found problem "Two Sum" with ID: ${problem._id}`);

    console.log(`\n🚀 Launching ${CONCURRENT_REQUESTS} concurrent code submissions...`);
    const startTime = Date.now();

    // 3. Fire submissions concurrently using fetch
    const submissionPromises = Array.from({ length: CONCURRENT_REQUESTS }).map(async (_, idx) => {
      try {
        const response = await fetch(`${BACKEND_URL}/problems/${problem._id}/submit`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            code: solutionCode,
            language: 'python'
          })
        });

        if (!response.ok) {
          const text = await response.text();
          throw new Error(`Submit request failed: ${response.status} - ${text}`);
        }

        const data = await response.json();
        return { success: true, submissionId: data.submission.id };
      } catch (err) {
        console.error(`❌ Request ${idx} failed to submit:`, err.message);
        return { success: false, error: err.message };
      }
    });

    const submissionsResults = await Promise.all(submissionPromises);
    const successfulSubmissions = submissionsResults.filter(r => r.success);
    console.log(`📦 Submitted: ${successfulSubmissions.length}/${CONCURRENT_REQUESTS} successfully enqueued.`);

    if (successfulSubmissions.length === 0) {
      console.error('❌ All submissions failed to enqueue.');
      process.exit(1);
    }

    // 4. Poll submission statuses until all are resolved
    console.log('\n🕵️ Polling submission statuses for completion...');
    const pendingIds = new Set(successfulSubmissions.map(s => s.submissionId));
    const verdicts = {};
    const pollStart = Date.now();
    let pollCount = 0;

    while (pendingIds.size > 0) {
      pollCount++;
      // Poll every 250 ms so the measured wall time is accurate to ~0.25 s
      // (a coarse interval would round the result up to a multiple of the interval).
      await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL_MS));

      const checkPromises = Array.from(pendingIds).map(async (subId) => {
        try {
          const res = await fetch(`${BACKEND_URL}/submissions/${subId}/status`, {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (res.ok) {
            const data = await res.json();
            const { verdict } = data.submission;
            if (verdict !== 'PENDING') {
              verdicts[subId] = data.submission;
              pendingIds.delete(subId);
            }
          }
        } catch (e) {
          // ignore network hiccups during load test polling
        }
      });

      await Promise.all(checkPromises);
      if (pollCount % 4 === 0) console.log(`⏱️ Polling iteration ${pollCount}: ${pendingIds.size} submissions still pending...`);

      // Guardrail timeout: 90 seconds
      if (Date.now() - pollStart > 90000) {
        console.warn('⚠️ Polling timed out (90s limit reached). Some submissions remain stuck in PENDING.');
        break;
      }
    }

    const totalTimeMs = Date.now() - startTime;
    console.log(`\n🎉 Load test completed in ${(totalTimeMs / 1000).toFixed(2)} seconds.`);

    // 5. Calculate statistics
    const resolvedCount = Object.keys(verdicts).length;
    const stats = {
      AC: 0,
      WA: 0,
      TLE: 0,
      MLE: 0,
      RE: 0,
      CE: 0
    };

    let totalRuntimeMs = 0;
    for (const subId in verdicts) {
      const sub = verdicts[subId];
      stats[sub.verdict] = (stats[sub.verdict] || 0) + 1;
      totalRuntimeMs += sub.runtimeMs || 0;
    }

    console.log('\n📋 --- Verdict Summary ---');
    console.log(`Total Enqueued: ${successfulSubmissions.length}`);
    console.log(`Total Processed: ${resolvedCount}`);
    for (const v in stats) {
      console.log(`- ${v}: ${stats[v]}`);
    }

    const avgRuntime = resolvedCount > 0 ? (totalRuntimeMs / resolvedCount).toFixed(1) : 0;
    console.log(`Average Runtime (reported by sandbox): ${avgRuntime} ms`);

    // 6. Check host Docker state for leftover containers
    console.log('\n🧹 Auditing Docker sandbox host containers...');
    let leftoverContainersCount = 0;
    try {
      const output = execSync('docker ps -a --filter "name=cf_" --format "{{.Names}}"').toString().trim();
      if (output) {
        const list = output.split('\n');
        leftoverContainersCount = list.length;
        console.log(`⚠️ Warning: Found ${leftoverContainersCount} leftover sandbox containers!`);
        console.log(list.join(', '));
      } else {
        console.log('✅ Success: No leftover cf_run_ sandbox containers detected.');
      }
    } catch (dockerErr) {
      console.error('Could not audit docker containers:', dockerErr.message);
    }

    // 7. Cleanup test submissions from database
    console.log('\n🧹 Cleaning up load test submissions from MongoDB...');
    const result = await Submission.deleteMany({ userId: user._id });
    console.log(`✅ Removed ${result.deletedCount} load test submissions.`);

    await mongoose.disconnect();
    process.exit(0);

  } catch (err) {
    console.error('❌ Load test script encountered an error:', err);
    process.exit(1);
  }
};

runLoadTest();
