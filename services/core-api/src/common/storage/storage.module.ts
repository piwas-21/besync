/**
 * Storage Module — Cloudflare R2 Integration
 *
 * Provides S3-compatible object storage via Cloudflare R2.
 * Used for profile photos, live photos, and media uploads.
 *
 * Quality Gate: Selected after /quality-gate comparative analysis —
 * R2 chosen for zero egress, built-in CDN, S3-compatible API.
 *
 * @module Common/Storage
 */

import { Module, Global } from '@nestjs/common';
import { StorageService } from './storage.service';

@Global()
@Module({
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
