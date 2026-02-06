/**
 * BeSync Vault Controller
 *
 * REST API for The Vault feature.
 * Provides endpoints for managing encrypted dealbreakers.
 *
 * Security:
 * - All endpoints require JWT authentication
 * - User can only access their own vault
 */

import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Put,
  UseGuards,
  Version,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';
import { CurrentUser } from '../../identity/decorators/current-user.decorator';
import { VaultService } from '../services/vault.service';
import { UpdateVaultDto, VaultResponseDto } from '../dto/vault.dto';

@ApiTags('Connection')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('vault')
export class VaultController {
  constructor(private readonly vaultService: VaultService) {}

  @Get()
  @Version('1')
  @ApiOperation({
    summary: 'Get my vault',
    description: 'Retrieve current user\'s dealbreaker preferences (decrypted)',
  })
  @ApiResponse({
    status: 200,
    description: 'Vault retrieved successfully',
    type: VaultResponseDto,
  })
  @ApiResponse({ status: 204, description: 'No vault exists yet' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getVault(@CurrentUser('id') userId: string): Promise<VaultResponseDto | null> {
    return this.vaultService.getVault(userId);
  }

  @Put()
  @Version('1')
  @ApiOperation({
    summary: 'Update my vault',
    description: 'Create or update dealbreaker preferences (encrypted at rest)',
  })
  @ApiResponse({
    status: 200,
    description: 'Vault updated successfully',
    type: VaultResponseDto,
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async updateVault(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateVaultDto,
  ): Promise<VaultResponseDto> {
    return this.vaultService.upsertVault(userId, dto.dealbreakers);
  }

  @Delete()
  @Version('1')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete my vault',
    description: 'Permanently delete all dealbreaker data (GDPR right to erasure)',
  })
  @ApiResponse({ status: 204, description: 'Vault deleted successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Vault not found' })
  async deleteVault(@CurrentUser('id') userId: string): Promise<void> {
    return this.vaultService.deleteVault(userId);
  }
}
