/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

export default defineConfig({
  plugins: [react()],
  test: {
    // Environment
    environment: 'jsdom',
    
    // Global setup
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    
    // Include patterns
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['node_modules', 'dist', 'e2e'],
    
    // Coverage configuration
    coverage: {
      provider: 'v8',
      reporter: ['text', 'text-summary', 'html', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.{test,spec}.{ts,tsx}',
        'src/test/**',
        'src/main.tsx',
        'src/vite-env.d.ts',
        'src/**/*.d.ts',
        'src/**/*.css',
      ],
      // Phase 1 thresholds (achievable baseline)
      // Phase 2 target: 80% statements, 75% branches, 80% functions, 80% lines
      thresholds: {
        statements: 50,
        branches: 40,
        functions: 50,
        lines: 50,
      },
    },
    
    // Performance
    pool: 'threads',
    isolate: true,
    
    // Reporting
    reporters: ['verbose'],
    
    // Timeouts
    testTimeout: 10000,
    hookTimeout: 10000,
  },
  
  // Path aliases (match tsconfig if needed)
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
    },
  },
})
