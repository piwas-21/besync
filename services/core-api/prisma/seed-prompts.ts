/**
 * Seed Prompts - BeSync Rich Profile Prompts (F1)
 *
 * 30 curated prompts across 5 depth-gradient categories.
 * Quality over quantity. Anti-dopamine by design.
 *
 * Run: npx ts-node prisma/seed-prompts.ts
 */

import { PrismaClient } from './generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { loadEnvFiles } from '../src/common/config/load-env-files';
import { resolveDatabaseUrl } from '../src/common/prisma/database-url';

loadEnvFiles();
const adapter = new PrismaPg({ connectionString: resolveDatabaseUrl(process.env) });
const prisma = new PrismaClient({ adapter });

const prompts = [
  // 🌊 LIGHT_FUN — Easy conversation starters (order 1-6)
  { text: 'My perfect Sunday looks like…', category: 'LIGHT_FUN', sortOrder: 1 },
  { text: 'I get unreasonably excited about…', category: 'LIGHT_FUN', sortOrder: 2 },
  { text: 'The way to my heart is through…', category: 'LIGHT_FUN', sortOrder: 3 },
  { text: 'My guilty pleasure is…', category: 'LIGHT_FUN', sortOrder: 4 },
  { text: "I'll know it's a match when…", category: 'LIGHT_FUN', sortOrder: 5 },
  { text: 'Currently obsessed with…', category: 'LIGHT_FUN', sortOrder: 6 },

  // 🎯 INTENTIONS — Clarity on what they want (order 1-6)
  { text: "I'm looking for someone who…", category: 'INTENTIONS', sortOrder: 1 },
  { text: 'In a relationship, I value…', category: 'INTENTIONS', sortOrder: 2 },
  { text: 'My love language is…', category: 'INTENTIONS', sortOrder: 3 },
  { text: 'The ideal pace for me is…', category: 'INTENTIONS', sortOrder: 4 },
  { text: 'What dating means to me…', category: 'INTENTIONS', sortOrder: 5 },
  { text: 'I want us to grow by…', category: 'INTENTIONS', sortOrder: 6 },

  // 🌍 LIFESTYLE — Daily life compatibility (order 1-6)
  { text: "You'll find me on weekends…", category: 'LIFESTYLE', sortOrder: 1 },
  { text: 'My non-negotiable daily ritual is…', category: 'LIFESTYLE', sortOrder: 2 },
  { text: 'My happy place is…', category: 'LIFESTYLE', sortOrder: 3 },
  { text: 'I recharge by…', category: 'LIFESTYLE', sortOrder: 4 },
  { text: 'My friends describe me as…', category: 'LIFESTYLE', sortOrder: 5 },
  { text: 'A typical weeknight for me…', category: 'LIFESTYLE', sortOrder: 6 },

  // 💭 VALUES_BELIEFS — Deeper alignment (order 1-6)
  { text: "Something I'll never compromise on…", category: 'VALUES_BELIEFS', sortOrder: 1 },
  { text: 'I believe kindness means…', category: 'VALUES_BELIEFS', sortOrder: 2 },
  { text: 'I define success as…', category: 'VALUES_BELIEFS', sortOrder: 3 },
  { text: 'The cause closest to my heart…', category: 'VALUES_BELIEFS', sortOrder: 4 },
  { text: 'What trust means to me…', category: 'VALUES_BELIEFS', sortOrder: 5 },
  { text: 'My most important lesson…', category: 'VALUES_BELIEFS', sortOrder: 6 },

  // 🌟 SOUL_WINDOW — Vulnerability & depth (order 1-6)
  { text: 'The experience that shaped me most…', category: 'SOUL_WINDOW', sortOrder: 1 },
  { text: "What I'm still figuring out…", category: 'SOUL_WINDOW', sortOrder: 2 },
  { text: "I'm most vulnerable when…", category: 'SOUL_WINDOW', sortOrder: 3 },
  { text: 'The conversation I want to have…', category: 'SOUL_WINDOW', sortOrder: 4 },
  { text: 'What keeps me up at night…', category: 'SOUL_WINDOW', sortOrder: 5 },
  { text: "The person I'm becoming…", category: 'SOUL_WINDOW', sortOrder: 6 },
];

async function seedPrompts() {
  console.log('🌱 Seeding BeSync prompts...\n');

  let created = 0;
  let skipped = 0;

  for (const prompt of prompts) {
    const existing = await prisma.prompt.findFirst({
      where: { text: prompt.text },
    });

    if (existing) {
      skipped++;
      continue;
    }

    await prisma.prompt.create({
      data: {
        text: prompt.text,
        category: prompt.category as any,
        sortOrder: prompt.sortOrder,
        isActive: true,
      },
    });
    created++;
  }

  console.log(`✅ Created: ${created} prompts`);
  console.log(`⏭️  Skipped: ${skipped} (already exist)`);
  console.log(`📊 Total in DB: ${await prisma.prompt.count()}`);
  console.log('\n🏷️  Categories:');
  
  const categories = ['LIGHT_FUN', 'INTENTIONS', 'LIFESTYLE', 'VALUES_BELIEFS', 'SOUL_WINDOW'];
  const emojis = ['🌊', '🎯', '🌍', '💭', '🌟'];
  
  for (let i = 0; i < categories.length; i++) {
    const count = await prisma.prompt.count({
      where: { category: categories[i] as any },
    });
    console.log(`   ${emojis[i]} ${categories[i]}: ${count} prompts`);
  }
}

seedPrompts()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
