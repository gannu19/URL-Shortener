# Modern URL Shortener (Next.js + Node.js/Express + Postgres)

A full-stack URL shortener application featuring:
- **Frontend**: Next.js (React 18, TypeScript) with dark mode glassmorphism UI, QR Code generation, and saved local history.
- **Backend**: Node.js (Express, TypeScript, `pg`) with custom short aliases, expiration dates, link redirecting, and detailed click analytics.
- **Database**: PostgreSQL with automatic schema initialization and click event tracking.

---

## Features

- ⚡ **Lightning Fast URL Shortening**: Instant short link creation.
- 🎯 **Custom Short Aliases**: Choose your own custom link slug (e.g. `/my-custom-link`).
- ⏳ **Link Expiration**: Set optional expiration times (e.g. expire in 24 hours).
- 📊 **Detailed Link Analytics**: Real-time click counter, past 24h / 7d trends, device type distribution (Desktop, Mobile, Tablet), top browsers, referrers, and detailed click event logs.
- 📱 **Instant QR Code Generator**: Generate download/copy-ready SVG QR codes for any short link.
- 🕒 **Recent Link History**: Automatically saves your shortened links in local browser storage.
- 🎨 **Modern Aesthetics**: Sleek dark mode design with glassmorphism, gradient accents, and responsive micro-animations.

---

## 1. Quick Start with Docker

Run all services (Database, Express Backend, Next.js Frontend) using Docker Compose:

```bash
docker compose up --build
```

- **Frontend**: `http://localhost:3000`
- **Backend API**: `http://localhost:8080`
- **Postgres DB**: `localhost:5432`

---

## 2. Local Development Without Docker

### Step 1: Start PostgreSQL
```bash
docker compose up -d db
```

### Step 2: Start Express Backend
```bash
cd backend
npm install
npm run dev
```
Backend runs on `http://localhost:8080`.

### Step 3: Start Next.js Frontend
```bash
cd frontend
npm install
npm run dev
```
Frontend runs on `http://localhost:3000`.

---

## API Endpoints

- `GET /api/v1/health` -> System health check
- `POST /api/v1/shorten` -> Create a short link (accepts `{ "url", "custom_code", "expires_in_hours" }`)
- `GET /api/v1/links/:code` -> Get short link metadata
- `GET /api/v1/links/:code/analytics` -> Detailed click analytics, timeline, and device distribution
- `GET /:code` -> Redirects short link to original long URL (logs click event)
