/**
 * Alignment Service Unit Tests
 */

import { Test, TestingModule } from '@nestjs/testing';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { of, throwError } from 'rxjs';
import { AxiosResponse, AxiosHeaders } from 'axios';
import { AlignmentService } from './alignment.service';
import {
  CalculateAlignmentDto,
  AlignmentScoreDto,
  ProfileDataDto,
  DatingMode,
  MutualAlignmentDto,
} from './dto/alignment.dto';

describe('AlignmentService', () => {
  let service: AlignmentService;
  let httpService: jest.Mocked<HttpService>;
  let configService: jest.Mocked<ConfigService>;

  const mockProfileA: ProfileDataDto = {
    id: 'profile-a-123',
    user_id: 'user-a-123',
    display_name: 'Alice',
    age: 28,
    gender: 'female',
    bio: 'Love hiking and photography',
    latitude: 52.3676,
    longitude: 4.9041,
    dating_mode: DatingMode.OPEN_TO_EITHER,
    karma_score: 7.5,
    email_verified: true,
    photo_verified: true,
  };

  const mockProfileB: ProfileDataDto = {
    id: 'profile-b-456',
    user_id: 'user-b-456',
    display_name: 'Bob',
    age: 30,
    gender: 'male',
    bio: 'Enjoy hiking outdoors and coffee',
    latitude: 52.3702,
    longitude: 4.8952,
    dating_mode: DatingMode.OPEN_TO_EITHER,
    karma_score: 8.0,
    email_verified: true,
    photo_verified: false,
  };

  const mockAlignmentScore: AlignmentScoreDto = {
    profile_a_id: 'profile-a-123',
    profile_b_id: 'profile-b-456',
    overall_score: 0.82,
    factors: {
      dating_mode: 1.0,
      location: 0.98,
      interests: 0.65,
      karma: 0.95,
      activity: 0.8,
      verification: 0.75,
    },
    compatibility_level: 'Strong Connection',
    calculated_at: new Date().toISOString(),
  };

  const mockMutualAlignment: MutualAlignmentDto = {
    profile_a_id: 'profile-a-123',
    profile_b_id: 'profile-b-456',
    mutual_score: 0.82,
    compatibility_level: 'Strong Connection',
    is_strong_match: true,
    factors: mockAlignmentScore.factors,
  };

  beforeEach(async () => {
    const mockHttpService = {
      post: jest.fn(),
      get: jest.fn(),
    };

    const mockConfigService = {
      get: jest.fn((key: string) => {
        if (key === 'AI_SERVICE_URL') return 'http://localhost:8000';
        if (key === 'AI_SERVICE_TIMEOUT') return 10000;
        return undefined;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AlignmentService,
        { provide: HttpService, useValue: mockHttpService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<AlignmentService>(AlignmentService);
    httpService = module.get(HttpService);
    configService = module.get(ConfigService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('calculateAlignment', () => {
    it('should calculate alignment between two profiles', async () => {
      const dto: CalculateAlignmentDto = {
        profile_a: mockProfileA,
        profile_b: mockProfileB,
      };

      const mockResponse: AxiosResponse<AlignmentScoreDto> = {
        data: mockAlignmentScore,
        status: 200,
        statusText: 'OK',
        headers: {},
        config: { headers: new AxiosHeaders() },
      };

      httpService.post.mockReturnValue(of(mockResponse));

      const result = await service.calculateAlignment(dto);

      expect(result.overall_score).toBe(0.82);
      expect(result.compatibility_level).toBe('Strong Connection');
      expect(result.profile_a_id).toBe('profile-a-123');
      expect(result.profile_b_id).toBe('profile-b-456');
      expect(httpService.post).toHaveBeenCalledWith(
        'http://localhost:8000/api/matching/alignment',
        dto,
      );
    });

    it('should throw when ai-service is unavailable', async () => {
      const dto: CalculateAlignmentDto = {
        profile_a: mockProfileA,
        profile_b: mockProfileB,
      };

      httpService.post.mockReturnValue(
        throwError(() => new Error('Connection refused')),
      );

      await expect(service.calculateAlignment(dto)).rejects.toThrow(
        'Alignment service unavailable',
      );
    });
  });

  describe('getMutualAlignment', () => {
    it('should check mutual alignment between two profiles', async () => {
      const dto: CalculateAlignmentDto = {
        profile_a: mockProfileA,
        profile_b: mockProfileB,
      };

      const mockResponse: AxiosResponse<MutualAlignmentDto> = {
        data: mockMutualAlignment,
        status: 200,
        statusText: 'OK',
        headers: {},
        config: { headers: new AxiosHeaders() },
      };

      httpService.post.mockReturnValue(of(mockResponse));

      const result = await service.getMutualAlignment(dto);

      expect(result.mutual_score).toBe(0.82);
      expect(result.is_strong_match).toBe(true);
      expect(httpService.post).toHaveBeenCalledWith(
        'http://localhost:8000/api/matching/mutual',
        dto,
      );
    });
  });

  describe('getFactorsInfo', () => {
    it('should return alignment factors info', async () => {
      const mockFactors = {
        factors: {
          dating_mode: { weight: 0.2, description: 'Mode compatibility' },
          location: { weight: 0.25, description: 'Geographic proximity' },
        },
      };

      const mockResponse: AxiosResponse<Record<string, unknown>> = {
        data: mockFactors,
        status: 200,
        statusText: 'OK',
        headers: {},
        config: { headers: new AxiosHeaders() },
      };

      httpService.get.mockReturnValue(of(mockResponse));

      const result = await service.getFactorsInfo();

      expect(result.factors).toBeDefined();
      expect(httpService.get).toHaveBeenCalledWith(
        'http://localhost:8000/api/matching/factors',
      );
    });
  });

  describe('checkHealth', () => {
    it('should return healthy when ai-service is up', async () => {
      const mockResponse: AxiosResponse<{ status: string; service: string }> = {
        data: { status: 'healthy', service: 'besync-alignment-engine' },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: { headers: new AxiosHeaders() },
      };

      httpService.get.mockReturnValue(of(mockResponse));

      const result = await service.checkHealth();

      expect(result.status).toBe('healthy');
    });

    it('should return unavailable when ai-service is down', async () => {
      httpService.get.mockReturnValue(
        throwError(() => new Error('Connection refused')),
      );

      const result = await service.checkHealth();

      expect(result.status).toBe('unavailable');
    });
  });
});
