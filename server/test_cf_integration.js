const IORedis = require('ioredis');
const env = require('./src/config/env');

const activeBaseUrl = 'http://localhost:5050/api';

const runCFTests = async () => {
  console.log('⚡ Starting Codeforces Integration Verification Tests...');

  let redis;
  try {
    redis = new IORedis(env.REDIS_URL);
    console.log('📡 Connected to Redis.');
  } catch (err) {
    console.warn('⚠️ Could not connect to Redis directly:', err.message);
  }

  try {
    // 1. Login
    console.log('\n--- Logging in ---');
    const loginResponse = await fetch(`${activeBaseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'testuser@example.com',
        password: 'password123'
      })
    });
    const loginData = await loginResponse.json();
    if (!loginResponse.ok) {
      throw new Error(`Login failed: ${loginData.error}`);
    }
    const token = loginData.token;
    const userId = loginData.user.id;
    console.log(`✅ Logged in successfully user: ${userId}`);

    // 2. Test GET /api/cf/problems (fetch full listing)
    console.log('\n--- Fetching CF Problems ---');
    const cfListResponse = await fetch(`${activeBaseUrl}/cf/problems?page=1&limit=5`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const cfListData = await cfListResponse.json();
    if (!cfListResponse.ok) {
      console.error('❌ Failed to fetch CF problems:', cfListData);
    } else {
      console.log(`✅ Succeeded! Total CF problems in index: ${cfListData.total}`);
      console.log('Sample problems returned:');
      cfListData.problems.slice(0, 3).forEach(p => {
        console.log(`  - [${p.contestId}${p.index}] ${p.name} (Rating: ${p.rating}, Difficulty: ${p.difficulty})`);
      });
    }

    // 3. Test GET /api/cf/problems/:contestId/:index (Lazy load a problem)
    // Let's target Contest 1985, Problem A (Creating Words)
    const contestId = 1985;
    const problemIndex = 'A';
    console.log(`\n--- Fetching Detail/Lazy Load of CF ${contestId}${problemIndex} ---`);
    const cfDetailResponse = await fetch(`${activeBaseUrl}/cf/problems/${contestId}/${problemIndex}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const cfDetailData = await cfDetailResponse.json();
    if (!cfDetailResponse.ok) {
      console.error('❌ Failed to lazy load CF problem:', cfDetailData);
    } else {
      console.log('✅ Succeeded! CF Problem Detail stored in MongoDB:');
      console.log(`  ID: ${cfDetailData._id}`);
      console.log(`  Name: ${cfDetailData.name}`);
      console.log(`  Url: ${cfDetailData.cfUrl}`);
      console.log(`  Rating: ${cfDetailData.rating}`);
      console.log(`  Difficulty (Virtual): ${cfDetailData.difficulty}`);
    }

    // 4. Test POST /api/cf/problems/:contestId/:index/hints (Get Level 1 Hint)
    console.log(`\n--- Requesting Level 1 Hint for CF ${contestId}${problemIndex} ---`);
    if (redis) {
      const redisKey = `rate-limit:cf-hints:${userId}:${contestId}:${problemIndex}`;
      await redis.del(redisKey);
    }
    const cfHintResponse = await fetch(`${activeBaseUrl}/cf/problems/${contestId}/${problemIndex}/hints`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ code: '', language: '' })
    });
    const cfHintData = await cfHintResponse.json();
    if (!cfHintResponse.ok) {
      console.error('❌ Failed to request CF Hint:', cfHintData);
    } else {
      console.log('✅ Succeeded! Unlocked hints array:');
      cfHintData.hints.forEach(h => {
        console.log(`  Level ${h.hintLevel}: ${h.hintText}`);
      });
    }

    // Clean up hint requests for this CF problem to keep DB clean
    const cleanDb = async () => {
      const HintRequest = require('./src/models/HintRequest');
      const CFProblem = require('./models/CFProblem');
      const dbConnect = require('./src/config/db');
      await dbConnect();
      const cfKey = `cf:${contestId}:${problemIndex}`;
      await HintRequest.deleteMany({ userId, cfKey });
      await CFProblem.deleteOne({ contestId, index: problemIndex });
      console.log('✅ Cleaned up temporary test data in MongoDB.');
    };
    await cleanDb();

    if (redis) redis.disconnect();
    console.log('\n🌟 Codeforces Integration Tests Completed Successfully!');
    process.exit(0);

  } catch (error) {
    console.error('❌ Test execution crash:', error);
    process.exit(1);
  }
};

runCFTests();
