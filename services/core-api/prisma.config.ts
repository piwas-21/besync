/**
 * Prisma Configuration File (Prisma 7+)
 * 
 * Configures datasource connection for Prisma CLI operations (migrations, db push, etc.)
 */

// .env.local then .env, same files and precedence as the app (see load-env-files.ts)
import './src/common/config/load-env-files';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  earlyAccess: true,
  schema: './prisma/schema.prisma',
  datasource: {
    url: process.env.DATABASE_URL!,
  },
  migrate: {
    adapter: async () => {
      const { PrismaPg } = await import('@prisma/adapter-pg');
      return new PrismaPg({ connectionString: process.env.DATABASE_URL });
    },
  },
});
