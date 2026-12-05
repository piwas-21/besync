import { test, expect } from '@playwright/test';

/**
 * Touch Target Accessibility Tests
 * Validates WCAG 2.1 AAA compliance (44px × 44px minimum)
 */

test.describe('Touch Target Accessibility (@mobile)', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');
  });

  test('Hamburger menu button meets 44px minimum', async ({ page }) => {
    const hamburger = page.locator('button[aria-label*="menu" i], button:has-text("menu")').first();
    const box = await hamburger.boundingBox();
    
    expect(box).toBeTruthy();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  });

  test('Theme toggle button meets 44px minimum', async ({ page }) => {
    const themeToggle = page.getByRole('button', { name: 'Light', exact: true });
    await expect(themeToggle).toBeVisible();
    const box = await themeToggle.boundingBox();
    
    expect(box).toBeTruthy();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  });

  test('Footer social links meet 44px minimum', async ({ page }) => {
    // The page renders after its translations load; scrolling earlier is a no-op.
    await expect(page.getByRole('contentinfo')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));

    const socialLinks = page.locator('footer a[href*="instagram"], footer a[href*="twitter"], footer a[href*="facebook"]');
    await expect(socialLinks.first()).toBeVisible();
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
    // The page renders after its translations load; scrolling earlier is a no-op.
    await expect(page.getByRole('contentinfo')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 1000));

    const scrollToTop = page.locator('button[aria-label*="top" i], button[aria-label*="scroll" i]').first();
    await expect(scrollToTop).toBeVisible();
    // Measure after the button has finished sliding in; mid-transition it is subpixel short.
    await expect(scrollToTop).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
    const box = await scrollToTop.boundingBox();
    
    expect(box).toBeTruthy();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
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
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto('/');
  });

  test('Desktop nav links are accessible', async ({ page }) => {
    const nav = page.getByRole('navigation').first();
    for (const name of ['Manifesto', 'Features', 'Pricing', 'Blog', 'About']) {
      const link = nav.getByRole('link', { name, exact: true });
      await expect(link).toBeVisible();
      const box = await link.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(32);
    }
  });
});
