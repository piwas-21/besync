/**
 * RevenueCat Webhook Controller
 *
 * POST /webhooks/revenuecat - no JWT; authenticated by the shared secret in the
 * Authorization header (RevenueCatWebhookGuard). Exempt from IP throttling: RevenueCat
 * delivers from shared infrastructure and retries failed deliveries.
 *
 * The body is deliberately not bound to a DTO class: the global ValidationPipe forbids
 * unknown properties and RevenueCat adds fields over time. The service validates what it uses.
 */

import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { RevenueCatWebhookGuard } from '../guards/revenuecat-webhook.guard';
import { RevenueCatWebhookService, WebhookResult } from '../services/revenuecat-webhook.service';

@ApiExcludeController()
@Controller('webhooks')
@SkipThrottle({ default: true, short: true, medium: true, long: true })
export class RevenueCatWebhookController {
  constructor(private readonly webhookService: RevenueCatWebhookService) {}

  @Post('revenuecat')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RevenueCatWebhookGuard)
  handle(@Body() body: unknown): Promise<WebhookResult> {
    return this.webhookService.handle(body);
  }
}
