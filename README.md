# Football Data API

[![CI](https://github.com/wm-cooking-lab/Football-Data-API/actions/workflows/ci.yml/badge.svg)](https://github.com/wm-cooking-lab/Football-Data-API/actions/workflows/ci.yml)

A REST API to browse football clubs and their players, search them and save favorites. It is built with NestJS and TypeScript, and loads its data from [football-data.org](https://www.football-data.org/).

It works without an API key: the server then starts with four sample clubs.

## Quick start

You need Node.js 22.

```sh
git clone https://github.com/wm-cooking-lab/Football-Data-API.git
cd Football-Data-API
npm install
npm run start:dev
```

Then open the interactive documentation at <http://localhost:3000/docs>, or search for a player:

```sh
curl -X POST http://localhost:3000/clubs/search -H "Content-Type: application/json" -d '{"term": "palmer"}'
```

## Use live data

With a key, the server loads all Premier League and Ligue 1 clubs.

1. Create a free key on [football-data.org](https://www.football-data.org/client/register).
2. Copy `.env.example` to `.env`.
3. Set `API_KEY` to your key and restart the server.

If the API cannot be reached or rejects the key, the server logs a warning and uses the sample clubs.

## Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/clubs` | List clubs, sorted by name |
| `GET` | `/clubs?tla=PSG` | Find a club by its three-letter acronym |
| `GET` | `/clubs/details/:id` | Get a club and its squad |
| `POST` | `/clubs` | Add a club |
| `DELETE` | `/clubs/:id` | Delete a club |
| `POST` | `/clubs/search` | Search by club name, acronym or player |
| `GET` | `/clubs/favori` | List favorites |
| `POST` | `/clubs/favori` | Add a favorite |

Invalid requests return `400` and unknown clubs return `404`. A new club needs at least `id`, `name`, `tla` and `players` (which can be empty).

A [Postman collection](FootballClubs.postman_collection.json) is also included.

## How it works

```mermaid
flowchart LR
    Client -->|HTTP request| Validation
    Validation --> Controller[ClubController]
    Controller --> Service[ClubService]
    Service <--> Memory[(Clubs in memory)]
    Service <--> Favorites[(dataset.json)]
    API[football-data.org] -->|at startup, with a key| Service
    Sample[sample-clubs.json] -->|otherwise| Service
```

- **Clubs stay in memory.** They are loaded once at startup, so requests are fast and do not use up the external API quota. Clubs added or deleted through the API are lost on restart.
- **Favorites are saved to a file.** They survive a restart without needing a database.
- **A failing external API does not stop the server.** It falls back to the sample clubs.

## Development

| Command | Purpose |
|---|---|
| `npm test` | Run the tests, without calling the external API |
| `npm run lint` | Check style and common mistakes |
| `npm run format` | Fix formatting |
| `npm run build` | Compile to `dist/` |

These checks run on GitHub for every push to `main` and every pull request.

## License

[MIT](LICENSE)
