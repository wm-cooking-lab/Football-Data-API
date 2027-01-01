import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import type { Club } from './Club';
import { AddFavoriteDto, CreateClubDto, SearchDto } from './club.dto';
import { ClubService } from './club.service';

@Controller('/clubs')
export class ClubController {
  constructor(private readonly clubService: ClubService) {}

  @Post()
  createClub(@Body() club: CreateClubDto): Club[] {
    this.clubService.createClub(club);
    return this.clubService.getClubById(club.id);
  }

  @Get()
  @ApiQuery({ name: 'tla', required: false })
  getClubs(@Query('tla') tla?: string) {
    if (tla) {
      return this.clubService.getClubByTLA(tla);
    }
    return this.clubService.getAllClubs();
  }

  @Get('details/:id')
  getClub(@Param('id', ParseIntPipe) id: number) {
    return this.clubService.getClubById(id);
  }

  @Get('favori')
  getFavoriteClubs() {
    return this.clubService.getFavoriteClubs();
  }

  @Post('favori')
  addToFavorite(@Body() idClub: AddFavoriteDto): Club[] {
    this.clubService.addToFavorite(idClub.id);
    return this.clubService.getClubById(idClub.id);
  }

  @Delete('favori/:id')
  removeFromFavorites(@Param('id', ParseIntPipe) id: number): void {
    this.clubService.removeFromFavorites(id);
  }

  @Delete(':id')
  deleteClub(@Param('id', ParseIntPipe) id: number): void {
    this.clubService.remove(id);
  }

  @Post('search')
  @HttpCode(200)
  searchInfo(@Body() { term }: SearchDto): Club[] {
    return this.clubService.search(term);
  }
}
