/**
 * Prompts Controller
 *
 * REST endpoints for Rich Profile Prompts (F1)
 *
 * Prompt Catalog:
 *   GET /prompts           — List all active prompts grouped by category
 *
 * User Prompt Answers:
 *   GET  /profiles/me/prompts       — Get my prompt answers
 *   GET  /profiles/:id/prompts      — Get a user's prompt answers
 *   POST /profiles/me/prompts       — Add/update a prompt answer (max 3)
 *   PATCH /profiles/me/prompts/:order — Update answer text at position
 *   DELETE /profiles/me/prompts/:order — Remove a prompt answer
 *
 * @module Identity/Prompts
 */

import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import type { AuthenticatedRequest } from '../types/authenticated-request';
import { PromptsService } from '../services/prompts.service';
import { CreateProfilePromptDto } from '../dto/create-profile-prompt.dto';
import { UpdateProfilePromptDto } from '../dto/update-profile-prompt.dto';

@ApiTags('Prompts')
@Controller()
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class PromptsController {
  constructor(private readonly promptsService: PromptsService) {}

  // ==========================================
  // PROMPT CATALOG
  // ==========================================

  @Get('prompts')
  @ApiOperation({ summary: 'List all active prompts grouped by category' })
  @ApiResponse({ status: 200, description: 'Prompts retrieved successfully' })
  async getAllPrompts() {
    return this.promptsService.findAllPrompts();
  }

  // ==========================================
  // USER PROMPT ANSWERS
  // ==========================================

  @Get('profiles/me/prompts')
  @ApiOperation({ summary: 'Get my prompt answers' })
  @ApiResponse({ status: 200, description: 'Prompt answers retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Profile not found' })
  async getMyPrompts(@Request() req: AuthenticatedRequest) {
    return this.promptsService.findByUserId(req.user.sub);
  }

  @Get('profiles/:id/prompts')
  @ApiOperation({ summary: 'Get prompt answers for a profile (public view)' })
  @ApiParam({ name: 'id', description: 'Profile ID or user ID (UUID)' })
  @ApiResponse({ status: 200, description: 'Prompt answers retrieved successfully' })
  @ApiResponse({ status: 400, description: 'Invalid UUID' })
  @ApiResponse({
    status: 404,
    description: 'Profile not found (also returned for inactive, deleted or blocked users)',
  })
  async getProfilePrompts(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string
  ) {
    return this.promptsService.findPublicProfilePrompts(req.user.sub, id);
  }

  @Post('profiles/me/prompts')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Add or update a prompt answer (max 3 per profile)' })
  @ApiResponse({ status: 201, description: 'Prompt answer saved successfully' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 404, description: 'Profile or prompt not found' })
  @ApiResponse({ status: 409, description: 'Prompt already used at another position' })
  async addPromptAnswer(@Request() req: AuthenticatedRequest, @Body() dto: CreateProfilePromptDto) {
    return this.promptsService.upsertPromptAnswer(req.user.sub, dto);
  }

  @Patch('profiles/me/prompts/:order')
  @ApiOperation({ summary: 'Update answer text at a specific position' })
  @ApiParam({ name: 'order', description: 'Position (0, 1, or 2)' })
  @ApiResponse({ status: 200, description: 'Prompt answer updated successfully' })
  @ApiResponse({ status: 404, description: 'No prompt at this position' })
  async updatePromptAnswer(
    @Request() req: AuthenticatedRequest,
    @Param('order', ParseIntPipe) order: number,
    @Body() dto: UpdateProfilePromptDto
  ) {
    return this.promptsService.updateAnswer(req.user.sub, order, dto);
  }

  @Delete('profiles/me/prompts/:order')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove a prompt answer from profile' })
  @ApiParam({ name: 'order', description: 'Position to remove (0, 1, or 2)' })
  @ApiResponse({ status: 200, description: 'Prompt answer removed' })
  @ApiResponse({ status: 404, description: 'No prompt at this position' })
  async removePromptAnswer(
    @Request() req: AuthenticatedRequest,
    @Param('order', ParseIntPipe) order: number
  ) {
    return this.promptsService.removePromptAnswer(req.user.sub, order);
  }
}
