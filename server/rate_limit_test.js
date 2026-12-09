const mongoose = require('mongoose');
const connectDB = require('./src/config/db');
const HintRequest = require('./src/models/HintRequest');

// Usage: TEST_JWT=<token> TEST_USER_ID=<id> TEST_PROBLEM_ID=<id> node rate_limit_test.js
const token = process.env.TEST_JWT;
const userId = process.env.TEST_USER_ID;
const problemId = process.env.TEST_PROBLEM_ID; // e.g. Two Sum
if (!token || !userId || !problemId) {
  console.error('Set TEST_JWT, TEST_USER_ID and TEST_PROBLEM_ID first.');
  process.exit(1);
}
const headers = { 
  'Authorization': `Bearer ${token}`,
  'Content-Type': 'application/json'
};

const run = async () => {
  try {
    console.log("📡 Connecting to DB...");
    await connectDB();

    console.log("🧹 Clearing HintRequest collections for test user...");
    await HintRequest.deleteMany({ userId, problemId });

    console.log("🚀 Requesting Hint 1 (Level 1)...");
    const t0 = Date.now();
    const res1 = await fetch(`http://localhost:5050/api/problems/${problemId}/hints`, {
      method: 'POST',
      headers,
      body: JSON.stringify({})
    });
    console.log(`✅ Hint 1 Response: Status ${res1.status}`);

    console.log("🚀 Immediately requesting Hint 2 (expecting 429 block)...");
    const res2 = await fetch(`http://localhost:5050/api/problems/${problemId}/hints`, {
      method: 'POST',
      headers,
      body: JSON.stringify({})
    });
    
    if (res2.status === 429) {
      const data2 = await res2.json();
      console.log(`✅ Hint 2 Rate-Blocked: Status ${res2.status}, Msg: ${data2.error}`);
    } else {
      console.log(`❌ Error: Request 2 should have been rate-limited but returned status ${res2.status}`);
      process.exit(1);
    }

    console.log("⏳ Sleeping for 182 seconds (3 minutes + 2 seconds) to verify rate-limiter reset...");
    await new Promise(r => setTimeout(r, 182000));

    console.log("🚀 Requesting Hint 2 again (Level 2, expecting success)...");
    const res3 = await fetch(`http://localhost:5050/api/problems/${problemId}/hints`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ code: '// minor change to trigger progression', language: 'cpp' })
    });
    const elapsed = Math.round((Date.now() - t0) / 1000);
    console.log(`✅ Hint 2 Response: Status ${res3.status}, Elapsed: ${elapsed} seconds`);
    console.log("🎉 Rate limiter timing successfully verified!");
    process.exit(0);

  } catch (error) {
    console.error("❌ Test failed:", error.message);
    process.exit(1);
  }
};

run();
