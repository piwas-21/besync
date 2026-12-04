/**
 * Loads .env files into process.env before any module reads it (Prisma, Sentry, ...).
 *
 * Same files and precedence as ConfigModule (`.env.local`, then `.env`): the first
 * file that defines a variable wins, and variables already present in the real
 * environment are never overridden. Missing files are ignored.
 */

import { config } from 'dotenv';
import * as path from 'node:path';

const ENV_FILES = ['.env.local', '.env'];

export function loadEnvFiles(cwd: string = process.cwd(), files: string[] = ENV_FILES): void {
  for (const file of files) {
    // dotenv never overrides existing variables by default and ignores missing files
    config({ path: path.resolve(cwd, file), override: false, quiet: true });
  }
}

loadEnvFiles();
