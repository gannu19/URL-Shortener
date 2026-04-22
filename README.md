# URL Shortener (Next.js + Go + Postgres)

A full-stack URL shortener with:
- `Next.js` frontend
- `Go` backend API
- `Postgres` database

## Project Structure

```text
.
├── backend
│   ├── cmd/server/main.go
│   ├── go.mod
│   └── Dockerfile
├── frontend
│   ├── app
│   ├── package.json
│   └── Dockerfile
└── docker-compose.yml
```

## 1. Run Everything with Docker

From the repo root:

```bash
docker compose up --build
```

Apps:
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8080`
- Postgres: `localhost:5432`

## 2. Run Locally Without Docker

### Database

Start Postgres in Docker only:

```bash
docker compose up -d db
```

### Backend (Go)

```bash
cd backend
copy .env.example .env
go mod tidy
go run ./cmd/server
```

### Frontend (Next.js)

```bash
cd frontend
copy .env.example .env.local
npm install
npm run dev
```

## API Endpoints

- `GET /api/v1/health` -> health check
- `POST /api/v1/shorten` -> create/reuse short URL
- `GET /api/v1/links/{code}` -> resolve code to original URL (JSON)
- `GET /{code}` -> redirect to original URL

### Create Short URL

`POST /api/v1/shorten`

```json
{
  "url": "https://example.com/a/very/long/link"
}
```

Response:

```json
{
  "code": "Ab3kLm1",
  "original_url": "https://example.com/a/very/long/link",
  "short_url": "http://localhost:8080/Ab3kLm1"
}
```

## Notes

- Backend auto-creates the `short_urls` table on startup.
- The backend reuses an existing code if the same URL is submitted again.

