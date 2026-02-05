/**
 * Alignment Controller
 *
 * REST API endpoints for alignment scoring.
 */

import { Controller, Post, Get, Body } from '@nestjs/common';
import { AlignmentService } from './alignment.service';
import {
  CalculateAlignmentDto,
  AlignmentScoreDto,
  MutualAlignmentDto,
} from './dto/alignment.dto';

@Controller('connection/alignment')
export class AlignmentController {
  constructor(private readonly alignmentService: AlignmentService) {}

  /**
   * Calculate alignment score between two profiles.
   * @route POST /connection/alignment
   */
  @Post()
  // TODO: Re-add @UseGuards(JwtAuthGuard) after proper module configuration
  async calculateAlignment(
    @Body() dto: CalculateAlignmentDto,
  ): Promise<AlignmentScoreDto> {
    return this.alignmentService.calculateAlignment(dto);
  }

  /**
   * Check mutual alignment between two profiles.
   * @route POST /connection/alignment/mutual
   */
  @Post('mutual')
  // TODO: Re-add @UseGuards(JwtAuthGuard) after proper module configuration
  async getMutualAlignment(
    @Body() dto: CalculateAlignmentDto,
  ): Promise<MutualAlignmentDto> {
    return this.alignmentService.getMutualAlignment(dto);
  }

  /**
   * Get alignment factors information (weights, levels).
   * @route GET /connection/alignment/factors
   */
  @Get('factors')
  async getFactorsInfo(): Promise<Record<string, unknown>> {
    return this.alignmentService.getFactorsInfo();
  }

  /**
   * Health check for alignment service.
   * @route GET /connection/alignment/health
   */
  @Get('health')
  async checkHealth(): Promise<{ status: string; service: string }> {
    return this.alignmentService.checkHealth();
  }
}
