// Deterministic, offline test environment (must be required before any src/ module).
process.env.GEMINI_API_KEY = 'mock_api_key_for_development';
process.env.MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/cf_hint_engine_test';
process.env.REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_123';
process.env.NODE_ENV = 'test';
