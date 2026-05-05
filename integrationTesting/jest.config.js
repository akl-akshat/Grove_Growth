/** @type {import('jest').Config} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  verbose: true,
  // NOTE: runInBand is passed via CLI (npm scripts use --runInBand flag)
  // Global setup runs once before any suite; loads .env.test
  globalSetup: "<rootDir>/setup/globalSetup.ts",

  projects: [
    {
      displayName: "backend",
      preset: "ts-jest",
      testEnvironment: "node",
      rootDir: "<rootDir>/backend",
      testMatch: ["**/__tests__/**/*.test.ts"],
      transform: { "^.+\\.ts$": "ts-jest" },
    },
    {
      displayName: "frontend",
      preset: "ts-jest",
      testEnvironment: "node",
      rootDir: "<rootDir>/frontend",
      testMatch: ["**/__tests__/**/*.test.ts"],
      transform: { "^.+\\.ts$": "ts-jest" },
    },
    {
      displayName: "database",
      preset: "ts-jest",
      testEnvironment: "node",
      rootDir: "<rootDir>/database",
      testMatch: ["**/__tests__/**/*.test.ts"],
      transform: { "^.+\\.ts$": "ts-jest" },
    },
  ],
};
