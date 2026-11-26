/**
 * User Controller
 *
 * User management endpoints
 */

import { Controller, Get, Delete, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { UserService } from '../services/user.service';

@ApiTags('Users')
@Controller('users')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get(':id')
  @ApiOperation({ summary: 'Get user by ID' })
  // stub: the path param is kept for the route and Swagger, not read yet
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async findOne(@Param('id') _id: string) {
    // TODO: Implement
    return { message: 'Not implemented yet' };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Soft delete user account' })
  // stub: the path param is kept for the route and Swagger, not read yet
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async remove(@Param('id') _id: string) {
    // TODO: Implement (GDPR compliant soft delete)
    return { message: 'Not implemented yet' };
  }
}
