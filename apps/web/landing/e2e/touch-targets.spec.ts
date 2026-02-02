import { test, expect } from '@playwright/test';

/**
 * Touch Target Accessibility Tests
 * Validates WCAG 2.1 AAA compliance (44px × 44px minimum)
 */

test.describe('Touch Target Accessibility (@mobile)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    // Set viewport to mobile width for touch target testing
    await page.setViewportSize({ width: 320, height: 568 });
  });

  test('Hamburger menu button meets 44px minimum', async ({ page }) => {
    const hamburger = page.locator('button[aria-label*="menu" i], button:has-text("menu")').first();
    const box = await hamburger.boundingBox();
    
    expect(box).toBeTruthy();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  });

  test('Theme toggle button meets 44px minimum', async ({ page }) => {
    const themeToggle = page.locator('button[aria-label*="theme" i]').first();
    const box = await themeToggle.boundingBox();
    
    expect(box).toBeTruthy();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  });

  test('Footer social links meet 44px minimum', async ({ page }) => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(500);
    
    const socialLinks = page.locator('footer a[href*="instagram"], footer a[href*="twitter"], footer a[href*="facebook"]');
    const count = await socialLinks.count();
    
    expect(count).toBeGreaterThan(0);
    
    for (let i = 0; i < count; i++) {
      const link = socialLinks.nth(i);
      const box = await link.boundingBox();
      
      expect(box, `Social link ${i} should exist`).toBeTruthy();
      expect(box!.width, `Social link ${i} width`).toBeGreaterThanOrEqual(44);
      expect(box!.height, `Social link ${i} height`).toBeGreaterThanOrEqual(44);
    }
  });

  test('Back to top button meets 44px minimum', async ({ page }) => {
    // Scroll to trigger back to top button
    await page.evaluate(() => window.scrollTo(0, 1000));
    await page.waitForTimeout(500);
    
    const scrollToTop = page.locator('button[aria-label*="top" i], button[aria-label*="scroll" i]').first();
    const box = await scrollToTop.boundingBox();
    
    if (box) { // Button may not be visible at all scroll positions
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  });

  test('Email input meets 44px minimum height', async ({ page }) => {
    const emailInput = page.locator('input[type="email"]').first();
    const box = await emailInput.boundingBox();
    
    expect(box).toBeTruthy();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  });

  test('Join waitlist button meets 44px minimum', async ({ page }) => {
    const joinButton = page.locator('button[type="submit"]').first();
    const box = await joinButton.boundingBox();
    
    expect(box).toBeTruthy();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  });

  test('Language selector meets 44px minimum', async ({ page }) => {
    const langButton = page.locator('button[aria-label*="language" i]').first();
    
    if (await langButton.isVisible()) {
      const box = await langButton.boundingBox();
      expect(box).toBeTruthy();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
  });
});

test.describe('Touch Target Accessibility (@desktop)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.setViewportSize({ width: 1920, height: 1080 });
  });

  test('Desktop nav links are accessible', async ({ page }) => {
    const navLinks = page.locator('nav a').all();
    const links = await navLinks;
    
    expect(links.length).toBeGreaterThan(0);
    
    for (const link of links) {
      const box = await link.boundingBox();
      if (box && await link.isVisible()) {
        expect(box.height).toBeGreaterThanOrEqual(32); // Desktop can be slightly smaller
      }
    }
  });
});
