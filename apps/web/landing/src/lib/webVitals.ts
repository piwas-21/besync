/**
 * BeSync Landing - Web Vitals Monitoring
 * Tracks Core Web Vitals and sends to Google Analytics 4
 */

import { onCLS, onFCP, onINP, onLCP, onTTFB } from 'web-vitals';
import type { Metric } from 'web-vitals';

/**
 * Send vital metrics to Google Analytics 4
 * @param metric - Web Vital metric (CLS, FCP, INP, LCP, TTFB)
 */
function sendToAnalytics(metric: Metric) {
  // Get GA4 measurement ID from environment
  const measurementId = import.meta.env.VITE_GA4_MEASUREMENT_ID;
  
  if (!measurementId) {
    console.warn('GA4 Measurement ID not configured');
    return;
  }

  // Send to Google Analytics 4 using gtag
  if (window.gtag) {
    window.gtag('event', metric.name, {
      value: Math.round(metric.name === 'CLS' ? metric.value * 1000 : metric.value),
      event_category: 'Web Vitals',
      event_label: metric.id,
      non_interaction: true,
    });
  }

  // Also log to console in development
  if (import.meta.env.DEV) {
    console.log(`[Web Vitals] ${metric.name}:`, {
      value: metric.value,
      rating: metric.rating,
      delta: metric.delta,
    });
  }
}

/**
 * Initialize Core Web Vitals tracking
 * Call this in your main app entry point
 */
export function initWebVitals() {
  onCLS(sendToAnalytics);
  onFCP(sendToAnalytics);
  onINP(sendToAnalytics);  // Replaced onFID (deprecated) with onINP
  onLCP(sendToAnalytics);
  onTTFB(sendToAnalytics);
}

/**
 * Extended type for window.gtag
 */
declare global {
  interface Window {
    gtag?: (
      command: string,
      targetId: string,
      config?: Record<string, unknown>
    ) => void;
    dataLayer?: unknown[];
  }
}
