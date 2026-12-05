/**
 * Alignment DTOs
 *
 * TypeScript DTOs matching Python ai-service models for alignment scoring.
 * The classes live in alignment-profile.dto.ts (requests) and alignment-score.dto.ts (responses).
 */

export { CalculateAlignmentDto, DatingMode, ProfileDataDto } from './alignment-profile.dto';
export { AlignmentFactorsDto, AlignmentScoreDto, MutualAlignmentDto } from './alignment-score.dto';
