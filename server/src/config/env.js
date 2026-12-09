const dotenv = require('dotenv');
const { z } = require('zod');
const path = require('path');

// Load environment variables from server/ folder
dotenv.config({ path: path.join(__dirname, '../../.env') });

const envSchema = z.object({
  PORT: z.coerce.number().default(5000),
  MONGO_URI: z.string().url(),
  JWT_SECRET: z.string().min(8),
  REDIS_URL: z.string().url(),
  GEMINI_API_KEY: z.string().min(1),
  GEMINI_MODEL: z.string().min(1).default('gemini-2.5-flash'),
  // Max sandboxed jobs per worker process (BullMQ concurrency). Total = this × worker processes.
  JUDGE_CONCURRENCY: z.coerce.number().int().min(1).max(32).default(2),
  // Run the BullMQ judge worker inside the API process (handy for dev). Under PM2 cluster mode
  // set this to false and run worker.js as its own single process instead.
  RUN_WORKER_IN_PROCESS: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  JUDGE_TIMEOUT_MS: z.coerce.number().default(5000),
  JUDGE_MEMORY_LIMIT_MB: z.coerce.number().default(256),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development')
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment configuration:');
  console.error(JSON.stringify(parsed.error.format(), null, 2));
  process.exit(1);
}

module.exports = parsed.data;
