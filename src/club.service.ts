import { readFile } from 'node:fs/promises';
import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Club } from './Club';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { ApiClubs } from 'src/ApiClub';
import * as fs from "node:fs";

@Injectable()
export class ClubService implements OnModuleInit {
  private readonly logger = new Logger(ClubService.name);

  constructor(private readonly httpService: HttpService, private readonly configService: ConfigService) {
      this.apiKey = this.configService.get<string>('API_KEY');
      this.favoritesPath = this.configService.get<string>('FAVORITES_FILE', 'dataset.json');
  }

  private readonly storage: Map<number, Club> = new Map();
  private readonly favori: Map<number, Club> = new Map();

  private readonly apiKey: string;
  private readonly favoritesPath: string;
  private readonly samplePath = 'sample-clubs.json';

  async onModuleInit() {
      if (this.apiKey) {
          try {
              await this.loadClubsFromApi();
          } catch (err) {
              this.logger.warn(`football-data.org request failed: ${err.message}`);
          }
      }
      if (this.storage.size === 0) {
          this.logger.log(`Using sample data from ${this.samplePath}`);
          await this.loadClubsFromFile();
      }
      this.loadFavorites();
  }

  private async loadClubsFromFile() {
    const data = await readFile(this.samplePath, 'utf8');
    const clubs = JSON.parse(data.toString()) as Club[];
      clubs.forEach((club) => this.addClub(club));
  }

  async loadClubsFromApi() {
    const urls = [
        'https://api.football-data.org/v4/competitions/2021/teams?limit=100',
        'https://api.football-data.org/v4/competitions/2015/teams?limit=100'
    ];
    for (const url of urls) {
        const { data } = await firstValueFrom(
            this.httpService.get<ApiClubs>( url, {
                headers: {
                    'X-Auth-Token': this.apiKey,
                },
            }),
        );
        data.teams.map((apiClub) => ({
          id: apiClub.id,
          name: apiClub.name,
          tla: apiClub.tla,
          logo: apiClub.crest,
          address: apiClub.address,
          founded : apiClub.founded,
          clubColors : apiClub.clubColors,
          players : apiClub.squad,
        }))
        .forEach((club) => this.addClub(club));
    }
  }

  addClub(club: Club) {
    this.storage.set(club.id, club);
  }

  private loadFavorites() {
      if (!fs.existsSync(this.favoritesPath)) {
          return;
      }
      const clubs = JSON.parse(fs.readFileSync(this.favoritesPath, 'utf8')) as Club[];
      clubs.filter(Boolean).forEach((club) => this.favori.set(club.id, club));
  }

  private saveFavorites() {
      const jsonData = JSON.stringify(this.getFavoriteClubs(), null, 2); // Pretty format with indentation
      fs.writeFileSync(this.favoritesPath, jsonData, 'utf8');
  }

  getAllClubsDetails() {
    return Array.from(this.storage.values()).sort((a, b) =>
      a.name.localeCompare(b.name),);
  }

  getAllClubs() {
      return Array.from(this.storage.values()).sort((a, b) =>
          a.name.localeCompare(b.name),
      ).map(({ name, tla, logo, players }) =>
          ({ name, tla, logo, players: players.map(player => player.name), }));
  }

  getFavoriteClubs() {
      return Array.from(this.favori.values());
  }

  addToFavorite(id: number) {
      const [club] = this.getClubById(id);
      this.favori.set(club.id, club);
      this.saveFavorites();
  }

  getClubById(id: number): Club[] {
      const club = this.storage.get(id);
      if (!club) {
          throw new NotFoundException(`Club ${id} not found`);
      }
      return [club];
  }

  getClubByTLA(tla: string): Club[] {
      return this.getAllClubsDetails().filter(club => club.tla === tla);
  }

  remove(id: number) {
    if (!this.storage.delete(id)) {
        throw new NotFoundException(`Club ${id} not found`);
    }
  }

  search(term: string) {
      const lowerTerm = term.toLowerCase();
      return Array.from(this.storage.values())
      .filter((club) => club.name.toLowerCase().includes(lowerTerm) ||
          club.tla.toLowerCase().includes(lowerTerm) ||
          club.players.some(player => player.name.toLowerCase().includes(term.toLowerCase())));
  }
}
