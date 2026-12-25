// One zone with clock changes, so that local times come out the same on every PC.
process.env.TZ = 'Europe/Berlin';

module.exports = {
  preset: 'jest-expo/android',
  testMatch: ['<rootDir>/tests/**/*.test.{ts,tsx}'],
  // A time limit for hangs, not a speed test: a busy PC can pass the 5 s default.
  testTimeout: 30000,
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/ui/proof/**'],
  coverageThreshold: {
    global: { lines: 80 },
    './src/domain/': { lines: 90 },
    './src/services/': { lines: 90 },
  },
};
