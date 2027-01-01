import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { HttpService } from '@nestjs/axios';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { of, throwError } from 'rxjs';
import * as request from 'supertest';
import * as sampleClubs from '../sample-clubs.json';
import { ClubModule } from '../src/club.module';

const arsenal = {
  id: 57,
  name: 'Arsenal FC',
  tla: 'ARS',
  logo: 'https://crests.football-data.org/57.png',
  founded: 1886,
  clubColors: 'Red / White',
  players: [],
};
const sampleClub = (id: number) => sampleClubs.find((club) => club.id === id);

describe('Clubs API', () => {
  let app: INestApplication;
  let tmpDir: string;
  let favoritesFile: string;
  const httpGet = jest.fn();
  const api = () => request(app.getHttpServer());

  const startApp = async () => {
    const moduleRef = await Test.createTestingModule({ imports: [ClubModule] })
      .overrideProvider(HttpService)
      .useValue({ get: httpGet })
      .compile();
    app = moduleRef.createNestApplication();
    app.useLogger(false);
    await app.init();
  };

  beforeEach(async () => {
    httpGet.mockReset();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clubs-'));
    favoritesFile = path.join(tmpDir, 'favorites.json');
    process.env.API_KEY = '';
    process.env.FAVORITES_FILE = favoritesFile;
    await startApp();
  });

  afterEach(async () => {
    await app.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('Reading clubs', () => {
    it('lists the clubs by name with their player names', async () => {
      const { body } = await api().get('/clubs').expect(200);

      expect(body.map((club) => club.name)).toEqual([
        'Chelsea FC',
        'Manchester City FC',
        'Paris Saint-Germain FC',
        'Tottenham Hotspur FC',
      ]);
      expect(body[0].players).toContain('Cole Palmer');
    });

    it('returns the details of a club', async () => {
      const { body } = await api().get('/clubs/details/61').expect(200);

      expect(body).toEqual([sampleClub(61)]);
    });

    it.each(['MCI', 'mci'])('finds a club by its acronym %s', async (tla) => {
      const { body } = await api().get(`/clubs?tla=${tla}`).expect(200);

      expect(body).toEqual([sampleClub(65)]);
    });

    it('rejects an unknown or invalid id', async () => {
      await api().get('/clubs/details/999999').expect(404);
      await api().get('/clubs/details/abc').expect(400);
    });
  });

  describe('Search', () => {
    it.each(['PSG', 'paris', 'dembélé', 'dembele'])(
      'finds PSG with "%s"',
      async (term) => {
        const { body } = await api()
          .post('/clubs/search')
          .send({ term })
          .expect(200);

        expect(body.map((club) => club.id)).toEqual([524]);
      },
    );

    it('rejects a missing term', async () => {
      await api().post('/clubs/search').send({}).expect(400);
    });
  });

  describe('Adding and deleting clubs', () => {
    it('adds a club', async () => {
      const { body } = await api().post('/clubs').send(arsenal).expect(201);

      expect(body).toEqual([arsenal]);
      await api().get('/clubs/details/57').expect(200);
    });

    it('rejects an incomplete club', async () => {
      await api().post('/clubs').send({ id: 1, name: 'Test FC' }).expect(400);
      await api()
        .post('/clubs')
        .send({ ...arsenal, players: [{ id: 1 }] })
        .expect(400);
      const { body } = await api().get('/clubs').expect(200);

      expect(body).toHaveLength(4);
    });

    it('does not replace an existing club', async () => {
      await api()
        .post('/clubs')
        .send({ ...arsenal, id: 61 })
        .expect(409);
      const { body } = await api().get('/clubs/details/61').expect(200);

      expect(body).toEqual([sampleClub(61)]);
    });

    it('deletes a club once', async () => {
      await api().delete('/clubs/61').expect(200);
      await api().get('/clubs/details/61').expect(404);
      await api().delete('/clubs/61').expect(404);
    });
  });

  describe('Favorites', () => {
    it('keeps each favorite once, even after a restart', async () => {
      await api().post('/clubs/favori').send({ id: 73 }).expect(201);
      await api().post('/clubs/favori').send({ id: 73 }).expect(201);
      await app.close();
      await startApp();
      const { body } = await api().get('/clubs/favori').expect(200);

      expect(body.map((club) => club.id)).toEqual([73]);
    });

    it('removes a favorite for good', async () => {
      await api().post('/clubs/favori').send({ id: 73 }).expect(201);
      await api().delete('/clubs/favori/73').expect(200);
      await api().delete('/clubs/favori/73').expect(404);
      await app.close();
      await startApp();
      const { body } = await api().get('/clubs/favori').expect(200);

      expect(body).toEqual([]);
      await api().get('/clubs/details/73').expect(200);
    });

    it.each(['{broken', '{}', '[null]'])(
      'starts and keeps a copy when the file contains %s',
      async (content) => {
        await app.close();
        fs.writeFileSync(favoritesFile, content);
        await startApp();
        const { body } = await api().get('/clubs/favori').expect(200);

        expect(body).toEqual([]);
        expect(fs.readFileSync(`${favoritesFile}.damaged`, 'utf8')).toBe(
          content,
        );
      },
    );

    it('rejects an unknown club without saving it', async () => {
      await api().post('/clubs/favori').send({ id: 999999 }).expect(404);

      expect(fs.existsSync(favoritesFile)).toBe(false);
    });
  });

  describe('football-data.org', () => {
    const restartWithKey = async () => {
      await app.close();
      process.env.API_KEY = 'test-key';
      await startApp();
    };

    it('is not called without an API key', () => {
      expect(httpGet).not.toHaveBeenCalled();
    });

    it('loads both competitions over https with the API key', async () => {
      const { logo, players, ...team } = arsenal;
      httpGet
        .mockReturnValueOnce(
          of({ data: { teams: [{ ...team, crest: logo, squad: players }] } }),
        )
        .mockReturnValueOnce(of({ data: { teams: [] } }));
      await restartWithKey();
      const { body } = await api().get('/clubs/details/57').expect(200);

      expect(body).toEqual([arsenal]);
      await api().get('/clubs/details/61').expect(404);
      expect(httpGet).toHaveBeenCalledTimes(2);
      for (const [url, options] of httpGet.mock.calls) {
        expect(url).toMatch(/^https:\/\/api\.football-data\.org\//);
        expect(options.headers).toEqual({ 'X-Auth-Token': 'test-key' });
      }
    });

    it('keeps one competition when the other fails', async () => {
      const { logo, players, ...team } = arsenal;
      httpGet
        .mockReturnValueOnce(throwError(() => new Error('429')))
        .mockReturnValueOnce(
          of({ data: { teams: [{ ...team, crest: logo, squad: players }] } }),
        );
      await restartWithKey();
      const { body } = await api().get('/clubs').expect(200);

      expect(body.map((club) => club.name)).toEqual(['Arsenal FC']);
    });

    it('falls back to the sample clubs when the request fails', async () => {
      httpGet.mockReturnValue(throwError(() => new Error('403')));
      await restartWithKey();
      const { body } = await api().get('/clubs').expect(200);

      expect(body).toHaveLength(4);
    });
  });
});
