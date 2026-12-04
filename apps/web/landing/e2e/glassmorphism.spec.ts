import { test, expect } from '@playwright/test';

/**
 * Glass Morphism Rendering Tests
 * Validates backdrop-filter effects across browsers
 */

test.describe('Glass Morphism Effects', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('Navbar has backdrop-filter applied', async ({ page }) => {
    const navbar = page.locator('nav').first();
    await expect(navbar).toBeVisible();
    
    const backdropFilter = await navbar.evaluate((el) => {
      return window.getComputedStyle(el).backdropFilter ||
             window.getComputedStyle(el).webkitBackdropFilter;
    });
    
    // Should have blur effect (either backdrop-filter or -webkit-backdrop-filter)
    expect(backdropFilter).toContain('blur');
  });

  test('Hero waitlist form has glass effect', async ({ page }) => {
    const form = page.locator('form').first();
    await expect(form).toBeVisible();
    
    const backdropFilter = await form.evaluate((el) => {
      return window.getComputedStyle(el).backdropFilter ||
             window.getComputedStyle(el).webkitBackdropFilter;
    });
    
    expect(backdropFilter).toContain('blur');
  });

  test('ScrollToTop button renders with glass effect', async ({ page }) => {
    // Scroll to trigger button
    // The page renders after its translations load; scrolling earlier is a no-op.
    await expect(page.getByRole('contentinfo')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 1000));

    const scrollButton = page.locator('button[aria-label*="top" i], button[aria-label*="scroll" i]').first();
    await expect(scrollButton).toBeVisible();

    const backdropFilter = await scrollButton.evaluate((el) => {
      return window.getComputedStyle(el).backdropFilter ||
             window.getComputedStyle(el).webkitBackdropFilter;
    });
    
    expect(backdropFilter).toContain('blur');
  });

  test('FAQ items have glass effect', async ({ page }) => {
    // Find FAQ section
    const faqHeading = page.getByRole('heading', { name: /Questions/ }).first();
    await faqHeading.scrollIntoViewIfNeeded();
    await expect(faqHeading).toBeInViewport();
    
    // Check if FAQ items exist and have backdrop filter
    const faqItems = page.locator('button:has-text("When"), button:has-text("How"), button:has-text("What")').first();
    
    if (await faqItems.isVisible()) {
      const parent = faqItems.locator('..');
      const backdropFilter = await parent.evaluate((el) => {
        return window.getComputedStyle(el).backdropFilter ||
               window.getComputedStyle(el).webkitBackdropFilter;
      });
      
      // FAQ items should have glass effect
      expect(backdropFilter).toBeTruthy();
    }
  });
});

test.describe('Browser-Specific Rendering', () => {
  test('All images load without 404 errors', async ({ page }) => {
    const imageLoadErrors: string[] = [];
    
    page.on('response', response => {
      if (response.url().match(/\.(jpg|jpeg|png|gif|webp|svg)$/i) && response.status() === 404) {
        imageLoadErrors.push(response.url());
      }
    });
    
    await page.goto('/');
    // The page renders after its translations load; scrolling earlier is a no-op.
    await expect(page.getByRole('contentinfo')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForLoadState('networkidle');
    await page.waitForFunction(() => Array.from(document.images).every((image) => image.complete));
    
    expect(imageLoadErrors).toHaveLength(0);
  });

  test('No console errors on page load', async ({ page }) => {
    const consoleErrors: string[] = [];

    // Supply the read-only aggregation result for the CI demo project.
    await page.route('https://firestore.googleapis.com/**', async (route) => {
      const request = route.request();
      if (!new URL(request.url()).pathname.endsWith(':runAggregationQuery')) {
        await route.continue();
        return;
      }

      const headers = {
        'Access-Control-Allow-Origin': new URL(page.url()).origin,
        'Access-Control-Allow-Credentials': 'true',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': request.headers()['access-control-request-headers'] ?? 'content-type',
      };
      if (request.method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers });
        return;
      }

      const query = request.postDataJSON().structuredAggregationQuery;
      const alias = query.aggregations[0].alias;
      await route.fulfill({
        json: [{
          result: { aggregateFields: { [alias]: { integerValue: '25' } } },
        }],
        headers,
      });
    });

    page.on('console', msg => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    expect(consoleErrors).toHaveLength(0);
  });

  test('Page loads within 3 seconds', async ({ page }) => {
    const startTime = Date.now();
    await page.goto('/');
    await page.waitForLoadState('load');
    const loadTime = Date.now() - startTime;
    
    expect(loadTime).toBeLessThan(3000);
  });
});
