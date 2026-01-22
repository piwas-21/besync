/**
 * Alignment Service
 *
 * HTTP client integration with ai-service (Python FastAPI).
 */

import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom, catchError, timeout } from 'rxjs';
import { AxiosError } from 'axios';
import {
  CalculateAlignmentDto,
  AlignmentScoreDto,
  ProfileDataDto,
  MutualAlignmentDto,
} from './dto/alignment.dto';

@Injectable()
export class AlignmentService {
  private readonly logger = new Logger(AlignmentService.name);
  private readonly aiServiceUrl: string;
  private readonly requestTimeout: number;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.aiServiceUrl =
      this.configService.get<string>('AI_SERVICE_URL') ||
      'http://localhost:8000';
    this.requestTimeout =
      this.configService.get<number>('AI_SERVICE_TIMEOUT') || 10000;
    this.logger.log(`AlignmentService initialized, AI service: ${this.aiServiceUrl}`);
  }

  /**
   * Calculate alignment score between two profiles.
   */
  async calculateAlignment(
    dto: CalculateAlignmentDto,
  ): Promise<AlignmentScoreDto> {
    this.logger.log(
      `Calculating alignment: ${dto.profile_a.id} ↔ ${dto.profile_b.id}`,
    );

    try {
      const response = await firstValueFrom(
        this.httpService
          .post<AlignmentScoreDto>(
            `${this.aiServiceUrl}/api/matching/alignment`,
            dto,
          )
          .pipe(
            timeout(this.requestTimeout),
            catchError((error: AxiosError) => {
              this.handleAxiosError(error, 'calculateAlignment');
              throw error;
            }),
          ),
      );

      this.logger.log(
        `Alignment calculated: ${response.data.overall_score} (${response.data.compatibility_level})`,
      );
      return response.data;
    } catch (error) {
      this.logger.error('Failed to calculate alignment', error);
      throw new HttpException(
        'Alignment service unavailable',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }

  /**
   * Check mutual alignment between two profiles.
   */
  async getMutualAlignment(
    dto: CalculateAlignmentDto,
  ): Promise<MutualAlignmentDto> {
    this.logger.log(
      `Checking mutual alignment: ${dto.profile_a.id} ↔ ${dto.profile_b.id}`,
    );

    try {
      const response = await firstValueFrom(
        this.httpService
          .post<MutualAlignmentDto>(
            `${this.aiServiceUrl}/api/matching/mutual`,
            dto,
          )
          .pipe(
            timeout(this.requestTimeout),
            catchError((error: AxiosError) => {
              this.handleAxiosError(error, 'getMutualAlignment');
              throw error;
            }),
          ),
      );

      this.logger.log(
        `Mutual alignment: ${response.data.mutual_score} (strong: ${response.data.is_strong_match})`,
      );
      return response.data;
    } catch (error) {
      this.logger.error('Failed to check mutual alignment', error);
      throw new HttpException(
        'Alignment service unavailable',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }

  /**
   * Get alignment factors info (weights and compatibility levels).
   */
  async getFactorsInfo(): Promise<Record<string, unknown>> {
    this.logger.debug('Fetching alignment factors info');

    try {
      const response = await firstValueFrom(
        this.httpService
          .get<Record<string, unknown>>(
            `${this.aiServiceUrl}/api/matching/factors`,
          )
          .pipe(
            timeout(this.requestTimeout),
            catchError((error: AxiosError) => {
              this.handleAxiosError(error, 'getFactorsInfo');
              throw error;
            }),
          ),
      );

      return response.data;
    } catch (error) {
      this.logger.error('Failed to fetch factors info', error);
      throw new HttpException(
        'Alignment service unavailable',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }

  /**
   * Health check for ai-service connection.
   */
  async checkHealth(): Promise<{ status: string; service: string }> {
    try {
      const response = await firstValueFrom(
        this.httpService
          .get<{ status: string; service: string }>(
            `${this.aiServiceUrl}/health`,
          )
          .pipe(timeout(5000)),
      );
      return response.data;
    } catch {
      return { status: 'unavailable', service: 'besync-alignment-engine' };
    }
  }

  /**
   * Handle Axios errors with structured logging.
   */
  private handleAxiosError(error: AxiosError, operation: string): void {
    if (error.response) {
      this.logger.error(
        `${operation} failed: ${error.response.status} - ${JSON.stringify(error.response.data)}`,
      );
    } else if (error.request) {
      this.logger.error(`${operation} failed: No response from ai-service`);
    } else {
      this.logger.error(`${operation} failed: ${error.message}`);
    }
  }
}
