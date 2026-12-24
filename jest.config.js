module.exports = {
  preset: 'jest-expo/android',
  testMatch: ['<rootDir>/tests/**/*.test.{ts,tsx}'],
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/ui/proof/**'],
  coverageThreshold: {
    global: { lines: 80 },
    './src/domain/': { lines: 90 },
    './src/services/': { lines: 90 },
  },
};
