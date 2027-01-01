import * as fs from 'node:fs';
import { HttpService } from '@nestjs/axios';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import type { ApiClubs } from './ApiClub';
import type { Club } from './Club';

const API_URL = 'https://api.football-data.org/v4';
const COMPETITION_IDS = [2021, 2015]; // Premier League, Ligue 1
const SAMPLE_PATH = 'sample-clubs.json';

// Ignores case and accents, so that "dembele" finds "Dembélé"
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

@Injectable()
export class ClubService implements OnModuleInit {
  private readonly logger = new Logger(ClubService.name);
  private readonly storage: Map<number, Club> = new Map();
  private readonly favorites: Map<number, Club> = new Map();
  private readonly apiKey?: string;
  private readonly favoritesPath: string;

  constructor(
    private readonly httpService: HttpService,
    configService: ConfigService,
  ) {
    this.apiKey = configService.get<string>('API_KEY');
    this.favoritesPath = configService.get<string>(
      'FAVORITES_FILE',
      'favorites.json',
    );
  }

  async onModuleInit() {
    if (this.apiKey) {
      for (const id of COMPETITION_IDS) {
        await this.loadCompetition(id);
      }
    }
    if (this.storage.size === 0) {
      this.logger.log(`Using sample data from ${SAMPLE_PATH}`);
      this.readClubs(SAMPLE_PATH).forEach((club) => this.addClub(club));
    }
    this.loadFavorites();
  }

  private async loadCompetition(id: number) {
    try {
      const { data } = await firstValueFrom(
        this.httpService.get<ApiClubs>(
          `${API_URL}/competitions/${id}/teams?limit=100`,
          { headers: { 'X-Auth-Token': this.apiKey } },
        ),
      );
      data.teams.forEach((team) =>
        this.addClub({
          id: team.id,
          name: team.name,
          tla: team.tla,
          logo: team.crest,
          address: team.address,
          founded: team.founded,
          clubColors: team.clubColors,
          players: team.squad ?? [],
        }),
      );
    } catch (err) {
      this.logger.warn(
        `football-data.org request for competition ${id} failed: ${(err as Error).message}`,
      );
    }
  }

  private readClubs(path: string): Club[] {
    return JSON.parse(fs.readFileSync(path, 'utf8'));
  }

  private loadFavorites() {
    if (!fs.existsSync(this.favoritesPath)) {
      return;
    }
    try {
      this.readClubs(this.favoritesPath).forEach((club) =>
        this.favorites.set(club.id, club),
      );
    } catch (err) {
      // Keep the damaged file: the next favorite would overwrite it
      const backup = `${this.favoritesPath}.damaged`;
      this.favorites.clear();
      fs.renameSync(this.favoritesPath, backup);
      this.logger.warn(
        `Favorites could not be read, file moved to ${backup}: ${(err as Error).message}`,
      );
    }
  }

  private saveFavorites() {
    const json = JSON.stringify(this.getFavoriteClubs(), null, 2);
    fs.writeFileSync(this.favoritesPath, json, 'utf8');
  }

  private getSortedClubs(): Club[] {
    return Array.from(this.storage.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }

  private addClub(club: Club) {
    this.storage.set(club.id, club);
  }

  createClub(club: Club) {
    if (this.storage.has(club.id)) {
      throw new ConflictException(`Club ${club.id} already exists`);
    }
    this.addClub(club);
  }

  getAllClubs() {
    return this.getSortedClubs().map(({ name, tla, logo, players }) => ({
      name,
      tla,
      logo,
      players: players.map((player) => player.name),
    }));
  }

  getClubById(id: number): Club[] {
    const club = this.storage.get(id);
    if (!club) {
      throw new NotFoundException(`Club ${id} not found`);
    }
    return [club];
  }

  getClubByTLA(tla: string): Club[] {
    const wanted = normalize(tla);
    return this.getSortedClubs().filter(
      (club) => normalize(club.tla ?? '') === wanted,
    );
  }

  getFavoriteClubs(): Club[] {
    return Array.from(this.favorites.values());
  }

  addToFavorite(id: number) {
    const [club] = this.getClubById(id);
    this.favorites.set(club.id, club);
    this.saveFavorites();
  }

  removeFromFavorites(id: number) {
    if (!this.favorites.delete(id)) {
      throw new NotFoundException(`Club ${id} is not a favorite`);
    }
    this.saveFavorites();
  }

  remove(id: number) {
    if (!this.storage.delete(id)) {
      throw new NotFoundException(`Club ${id} not found`);
    }
  }

  search(term: string): Club[] {
    const wanted = normalize(term);
    const matches = (text?: string) => normalize(text ?? '').includes(wanted);
    return Array.from(this.storage.values()).filter(
      (club) =>
        matches(club.name) ||
        matches(club.tla) ||
        club.players.some((player) => matches(player.name)),
    );
  }
}
