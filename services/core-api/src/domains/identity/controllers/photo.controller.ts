/**
 * Photo Controller — Profile Photo Management
 *
 * Endpoints for photo upload (presigned URL flow), confirmation,
 * deletion, reordering, and primary selection.
 *
 * Upload Flow:
 * 1. POST /photos/upload → returns presigned URL + photoId
 * 2. Client uploads directly to R2 via presigned URL
 * 3. POST /photos/:photoId/confirm → creates DB record
 *
 * @module Identity/Controllers
 */

import {
  Controller,
  Get,
  Post,
  Delete,
  Patch,
  Param,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiBody,
  ApiParam,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { CurrentUser } from '../decorators/current-user.decorator';
import { PhotoService, PhotoRecord } from '../services/photo.service';

class RequestUploadDto {
  contentType!: string;
  isLive?: boolean;
}

class ConfirmUploadDto {
  isPrimary?: boolean;
  isLive?: boolean;
}

class ReorderPhotosDto {
  photoIds!: string[];
}

@ApiTags('Photos')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('photos')
export class PhotoController {
  constructor(private readonly photoService: PhotoService) {}

  @Post('upload')
  @ApiOperation({
    summary: 'Request a presigned upload URL',
    description:
      'Returns a presigned PUT URL for direct-to-R2 upload. ' +
      'The client should upload the photo binary to this URL, ' +
      'then call POST /photos/:photoId/confirm.',
  })
  @ApiBody({ type: RequestUploadDto })
  @ApiResponse({
    status: 201,
    description: 'Presigned URL generated successfully',
  })
  @ApiResponse({ status: 400, description: 'Invalid content type or max photos reached' })
  async requestUpload(
    @CurrentUser('sub') userId: string,
    @Body() dto: RequestUploadDto,
  ) {
    return this.photoService.requestUpload(userId, {
      contentType: dto.contentType,
      isLive: dto.isLive,
    });
  }

  @Post(':photoId/confirm')
  @ApiOperation({
    summary: 'Confirm a photo upload',
    description: 'Call after the client successfully uploads to the presigned URL.',
  })
  @ApiParam({ name: 'photoId', description: 'Photo ID returned from the upload request' })
  @ApiBody({ type: ConfirmUploadDto, required: false })
  @ApiResponse({ status: 201, description: 'Photo confirmed and added to profile' })
  @ApiResponse({ status: 404, description: 'Photo not found in storage' })
  async confirmUpload(
    @CurrentUser('sub') userId: string,
    @Param('photoId') photoId: string,
    @Body() dto: ConfirmUploadDto,
  ): Promise<PhotoRecord> {
    return this.photoService.confirmUpload(userId, photoId, {
      isPrimary: dto.isPrimary,
      isLive: dto.isLive,
    });
  }

  @Get()
  @ApiOperation({ summary: 'Get all photos for the authenticated user' })
  @ApiResponse({ status: 200, description: 'List of user photos' })
  async getPhotos(@CurrentUser('sub') userId: string): Promise<PhotoRecord[]> {
    return this.photoService.getUserPhotos(userId);
  }

  @Delete(':photoId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a photo' })
  @ApiParam({ name: 'photoId', description: 'ID of the photo to delete' })
  @ApiResponse({ status: 204, description: 'Photo deleted successfully' })
  @ApiResponse({ status: 404, description: 'Photo not found' })
  async deletePhoto(
    @CurrentUser('sub') userId: string,
    @Param('photoId') photoId: string,
  ): Promise<void> {
    return this.photoService.deletePhoto(userId, photoId);
  }

  @Patch(':photoId/primary')
  @ApiOperation({ summary: 'Set a photo as the primary profile photo' })
  @ApiParam({ name: 'photoId', description: 'ID of the photo to set as primary' })
  @ApiResponse({ status: 200, description: 'Photo set as primary' })
  @ApiResponse({ status: 404, description: 'Photo not found' })
  async setPrimary(
    @CurrentUser('sub') userId: string,
    @Param('photoId') photoId: string,
  ): Promise<PhotoRecord> {
    return this.photoService.setPrimary(userId, photoId);
  }

  @Patch('reorder')
  @ApiOperation({
    summary: 'Reorder photos',
    description: 'Pass an array of photo IDs in the desired order.',
  })
  @ApiBody({ type: ReorderPhotosDto })
  @ApiResponse({ status: 200, description: 'Photos reordered' })
  async reorderPhotos(
    @CurrentUser('sub') userId: string,
    @Body() dto: ReorderPhotosDto,
  ): Promise<PhotoRecord[]> {
    return this.photoService.reorderPhotos(userId, dto.photoIds);
  }
}
