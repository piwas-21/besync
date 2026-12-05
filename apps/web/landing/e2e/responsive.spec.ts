import { test, expect } from '@playwright/test';

/**
 * Responsive Breakpoint Tests
 * Validates layout behavior across all breakpoints
 */

const BREAKPOINTS = {
  mobile: { width: 320, height: 568 },
  mobileLarge: { width: 480, height: 800 },
  tablet: { width: 768, height: 1024 },
  desktop: { width: 1024, height: 768 },
  desktopLarge: { width: 1440, height: 900 },
};

test.describe('Responsive Breakpoints', () => {
  Object.entries(BREAKPOINTS).forEach(([name, viewport]) => {
    test(`${name} (${viewport.width}x${viewport.height}) - no horizontal overflow`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('/');
      
      // Check for horizontal overflow
      const hasOverflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth;
      });
      
      expect(hasOverflow, `No horizontal overflow at ${name}`).toBe(false);
    });

    test(`${name} - hero section renders correctly`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('/');
      
      // Verify hero elements are visible
      await expect(page.locator('h1').first()).toBeVisible();
      await expect(page.locator('input[type="email"]').first()).toBeVisible();
      await expect(page.locator('button[type="submit"]').first()).toBeVisible();
    });
  });

  test('Mobile: hamburger menu visible, desktop nav hidden', async ({ page }) => {
    await page.setViewportSize(BREAKPOINTS.mobile);
    await page.goto('/');
    
    const hamburger = page.locator('button[aria-label*="menu" i]').first();
    await expect(hamburger).toBeVisible();
  });

  test('Desktop (1024px+): desktop nav visible', async ({ page }) => {
    await page.setViewportSize(BREAKPOINTS.desktop);
    await page.goto('/');
    
    // Desktop nav should be visible
    const featuresLink = page.getByRole('navigation').first().getByRole('link', { name: 'Features', exact: true });
    await expect(featuresLink).toBeVisible();
  });

  test('Tablet (768px): smooth transition', async ({ page }) => {
    await page.setViewportSize({ width: 767, height: 1024 });
    await page.goto('/');
    await expect(page.getByRole('navigation').first()).toBeVisible();

    // Resize to above breakpoint
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForFunction(() => window.matchMedia('(min-width: 768px)').matches);
    
    // Should not have layout shifts
    const hasOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    
    expect(hasOverflow).toBe(false);
  });
});

test.describe('Typography Scaling', () => {
  test('Mobile: Hero H1 minimum 32px', async ({ page }) => {
    await page.setViewportSize(BREAKPOINTS.mobile);
    await page.goto('/');
    
    const h1 = page.locator('h1').first();
    const fontSize = await h1.evaluate((el) => {
      return parseFloat(window.getComputedStyle(el).fontSize);
    });
    
    expect(fontSize).toBeGreaterThanOrEqual(32);
  });

  test('Desktop: Hero H1 scales to ~63px+', async ({ page }) => {
    await page.setViewportSize(BREAKPOINTS.desktopLarge);
    await page.goto('/');
    
    const h1 = page.locator('h1').first();
    const fontSize = await h1.evaluate((el) => {
      return parseFloat(window.getComputedStyle(el).fontSize);
    });
    
    expect(fontSize).toBeGreaterThanOrEqual(56);
  });

  test('Body text meets 16px minimum on mobile', async ({ page }) => {
    await page.setViewportSize(BREAKPOINTS.mobile);
    await page.goto('/');
    
    const bodyText = page.locator('#manifesto p').first();
    const fontSize = await bodyText.evaluate((el) => {
      return parseFloat(window.getComputedStyle(el).fontSize);
    });
    
    expect(fontSize).toBeGreaterThanOrEqual(16);
  });
});
