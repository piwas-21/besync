/**
 * Optional `limit` query for list endpoints that used to return every row.
 * The default is applied by the service (each list has its own), the maximum is shared.
 *
 * @module Common/Pagination
 */

import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/** Largest `limit` a client may ask for on an unpaginated list. */
export const LIST_LIMIT_MAX = 200;

export class ListLimitQueryDto {
  @ApiPropertyOptional({
    description: `Max items to return (1-${LIST_LIMIT_MAX}); newest first, default set per endpoint`,
    maximum: LIST_LIMIT_MAX,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(LIST_LIMIT_MAX)
  limit?: number;
}
