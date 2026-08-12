# ⚡ Modern Enterprise URL Shortener & Analytics Platform

[![Next.js](https://img.shields.io/badge/Next.js-14.2-black?style=flat-square&logo=next.js)](https://nextjs.org/)
[![Node.js](https://img.shields.io/badge/Node.js-18+-green?style=flat-square&logo=node.js)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4.19-lightgrey?style=flat-square&logo=express)](https://expressjs.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-blue?style=flat-square&logo=postgresql)](https://www.postgresql.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.5-blue?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker)](https://www.docker.com/)
[![License](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)](LICENSE)

A high-performance, full-stack enterprise URL shortener built with **Next.js 14**, **Node.js/Express**, and **PostgreSQL**. Features custom alias assignment, link expiration schedules, non-blocking click tracking, real-time analytics dashboards, instant QR code generation, and a sleek dark-mode glassmorphic user interface.

---

## 🌟 Key Features

### ⚡ URL Shortening & Customization
- **Instant Base62 Generation**: Fast 7-character base62 collision-resistant slug creation.
- **Custom Slugs / Aliases**: Assign custom readable aliases (e.g., `/my-brand-link`) with strict regex validation (`[a-zA-Z0-9_-]+`) and reserved keyword protection.
- **URL Deduplication**: Automatically reuses non-expired short links for identical target URLs to optimize database storage.
- **Configurable Expiration**: Set optional link expiration periods (e.g., 1 hour, 24 hours, 7 days, 30 days). Expired links automatically render a clean HTTP `410 Gone` state page.

### 📊 Real-Time Deep Analytics
- **Click Counters & Trends**: Monitor total clicks alongside 24-hour and 7-day volume trends.
- **Device & Browser Insights**: Automatic breakdown of visits by device type (*Desktop, Mobile, Tablet*), browser (*Chrome, Safari, Firefox, Edge, etc.*), and operating system (*Windows, macOS, iOS, Android, Linux*).
- **Traffic Referral Sources**: Identify top traffic channels (*Direct, Social, Search Engine, External Domain*).
- **7-Day Interactive Timeline**: Daily distribution chart of link traffic patterns over time.
- **Live Event Audit Logs**: Inspect details of the 10 most recent link clicks in real-time.

### 🎨 Modern UI/UX & Client Utilities
- **Dark Mode Glassmorphism**: Built with Next.js 14 App Router, React 18, and Lucide Icons using curated dark-mode glassmorphic styling.
- **Instant QR Code Engine**: Generate crisp, high-resolution QR codes downloadable as SVG/PNG or copyable directly to clipboard.
- **Client History Persistence**: Automatically stores shortened links in `localStorage` for effortless access across sessions.
- **Responsive Layout**: Designed for optimal viewing across mobile, tablet, and desktop viewports.

### 🛡️ Architecture & Performance
- **Non-Blocking Analytics Pipeline**: Click tracking and DB writes occur asynchronously using non-blocking background promises, ensuring instant `307 Temporary Redirect` responses.
- **Indexed Relational Schema**: Built with PostgreSQL featuring explicit indexes on short codes, target URLs, and timestamps for high throughput.
- **Containerized Deployment**: Ready out-of-the-box with Docker Compose and database health checks.

---

## 🏗️ System Architecture

```mermaid
graph TD
    User([🌐 End User / Client])
    
    subgraph Frontend ["Frontend (Next.js 14 / React 18)"]
        UI[Glassmorphism Dashboard]
        QR[QR Code Generator]
        Storage[(Browser LocalStorage)]
    end
    
    subgraph Backend ["Backend API (Node.js / Express / TS)"]
        Router[Express Router]
        Zod[Zod Schema Validator]
        UAParser[UA-Parser Engine]
        AsyncLogger[Async Non-Blocking Click Tracker]
    end

    subgraph Database ["Database (PostgreSQL 16)"]
        ShortUrls[short_urls Table]
        LinkClicks[link_clicks Table]
    end

    User -->|Access Web App| UI
    UI <-->|Fetch / Shorten API| Router
    UI <-->|Cache Recent Links| Storage
    UI -->|Render QR| QR
    
    User -->|Click Short Link| Router
    Router -->|1. Validate Code| Zod
    Router -->|2. Fetch Destination| ShortUrls
    Router -->|3. Async Parse User-Agent| UAParser
    UAParser -->|4. Log Visit & Increments| AsyncLogger
    AsyncLogger -->|Update Stats| LinkClicks
    AsyncLogger -->|Increment Counter| ShortUrls
    Router -->|5. HTTP 307 Redirect| User
```

---

## 📁 Repository Structure

```text
URL Shortner/
├── backend/
│   ├── src/
│   │   ├── db.ts               # Postgres Connection pool & DB schema initialization
│   │   └── server.ts           # Express REST API routes, middleware & redirect logic
│   ├── .env.example            # Environment template for Backend
│   ├── Dockerfile              # Docker container spec for Backend
│   ├── package.json            # Node.js backend dependencies & scripts
│   └── tsconfig.json           # TypeScript configuration
├── frontend/
│   ├── app/
│   │   ├── globals.css         # Custom styling tokens & dark mode utilities
│   │   ├── layout.tsx          # Root Next.js layout metadata
│   │   └── page.tsx            # Full Dashboard UI, Shortener form & Analytics viewer
│   ├── .env.example            # Environment template for Frontend
│   ├── Dockerfile              # Docker container spec for Frontend
│   ├── next.config.mjs         # Next.js framework configuration
│   ├── package.json            # Frontend dependencies (Lucide, qrcode.react)
│   └── tsconfig.json           # TypeScript configuration
├── compose.yaml                # Docker compose orchestration definition
├── docker-compose.yml          # Container stack configuration with healthchecks
└── README.md                   # Project documentation
```

---

## 🗄️ Database Schema

The PostgreSQL database utilizes two primary relational tables with cascading deletes and composite indexing:

```mermaid
erDiagram
    short_urls {
        BIGSERIAL id PK
        VARCHAR code UK "32 chars"
        TEXT original_url
        BOOLEAN custom_alias
        TIMESTAMPTZ created_at
        TIMESTAMPTZ expires_at
        BIGINT click_count
    }

    link_clicks {
        BIGSERIAL id PK
        BIGINT short_url_id FK
        TIMESTAMPTZ clicked_at
        VARCHAR ip_address
        TEXT user_agent
        TEXT referer
        VARCHAR browser
        VARCHAR os
        VARCHAR device
    }

    short_urls ||--o{ link_clicks : "tracks clicks"
```

---

## ⚙️ Environment Variables

### Backend (`backend/.env`)

| Variable | Type | Default Value | Description |
| :--- | :--- | :--- | :--- |
| `PORT` | Number | `8080` | Express server port number |
| `DATABASE_URL` | String | `postgres://postgres:postgres@localhost:5432/url_shortener` | PostgreSQL connection URI |
| `BASE_URL` | String | `http://localhost:8080` | Base domain used to construct short link URLs |
| `FRONTEND_URL` | String | `http://localhost:3000` | Allowed CORS origin for frontend requests |

### Frontend (`frontend/.env`)

| Variable | Type | Default Value | Description |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | String | `http://localhost:8080` | Public API endpoint base URL used by React |

---

## 🚀 Quick Start Guide

### Option 1: Using Docker Compose (Recommended)

Run the entire full-stack application (PostgreSQL, Node.js Backend, and Next.js Frontend) with a single command:

```bash
# Clone the repository
git clone https://github.com/gannu19/URL-Shortener.git
cd URL-Shortener

# Build and start all services
docker compose up --build
```

Access the services:
- 🎨 **Frontend Web App**: [http://localhost:3000](http://localhost:3000)
- ⚡ **Backend REST API**: [http://localhost:8080](http://localhost:8080)
- 🗄️ **PostgreSQL DB**: `localhost:5432`

---

### Option 2: Local Development Setup (Without Docker)

#### Prerequisites
- [Node.js](https://nodejs.org/) (v18 or higher)
- [npm](https://www.npmjs.com/) or `pnpm` / `yarn`
- [PostgreSQL](https://www.postgresql.org/) (v14 or higher) running locally

#### 1. Database Setup
Create a PostgreSQL database named `url_shortener`:
```sql
CREATE DATABASE url_shortener;
```
*(Alternatively, launch only PostgreSQL using Docker: `docker compose up -d db`)*

#### 2. Backend Setup
```bash
cd backend

# Create local environment file
cp .env.example .env

# Install dependencies
npm install

# Start development server (with hot reload)
npm run dev
```
The backend server runs on `http://localhost:8080`.

#### 3. Frontend Setup
Open a new terminal window:
```bash
cd frontend

# Create local environment file
cp .env.example .env.local

# Install dependencies
npm install

# Start Next.js development server
npm run dev
```
The frontend web app runs on `http://localhost:3000`.

---

## 📑 REST API Documentation

### 1. Health Check
Checks system status and database connectivity.
- **Method**: `GET`
- **Path**: `/api/v1/health`
- **Response `200 OK`**:
```json
{
  "status": "ok",
  "timestamp": "2026-08-12T14:35:00.000Z",
  "database": "connected"
}
```

---

### 2. Create Short Link
Creates a shortened link with optional custom code and expiration time.
- **Method**: `POST`
- **Path**: `/api/v1/shorten`
- **Headers**: `Content-Type: application/json`
- **Request Body**:
```json
{
  "url": "https://github.com/gannu19/URL-Shortener",
  "custom_code": "my-repo",
  "expires_in_hours": 24
}
```
- **Response `201 Created`**:
```json
{
  "code": "my-repo",
  "original_url": "https://github.com/gannu19/URL-Shortener",
  "short_url": "http://localhost:8080/my-repo",
  "expires_at": "2026-08-13T14:35:00.000Z",
  "created_at": "2026-08-12T14:35:00.000Z"
}
```
- **Error Responses**:
  - `400 Bad Request`: Invalid URL format or reserved custom code keyword.
  - `409 Conflict`: Custom code is already taken.

---

### 3. Get Link Details
Fetches basic metadata for a given short code.
- **Method**: `GET`
- **Path**: `/api/v1/links/:code`
- **Response `200 OK`**:
```json
{
  "code": "my-repo",
  "original_url": "https://github.com/gannu19/URL-Shortener",
  "short_url": "http://localhost:8080/my-repo",
  "click_count": 142,
  "created_at": "2026-08-12T14:35:00.000Z",
  "expires_at": null,
  "is_expired": false
}
```

---

### 4. Get Link Analytics
Fetches deep click analytics, device breakdowns, top referrers, and timeline charts.
- **Method**: `GET`
- **Path**: `/api/v1/links/:code/analytics`
- **Response `200 OK`**:
```json
{
  "link": {
    "code": "my-repo",
    "original_url": "https://github.com/gannu19/URL-Shortener",
    "short_url": "http://localhost:8080/my-repo",
    "click_count": 142,
    "created_at": "2026-08-12T14:35:00.000Z",
    "expires_at": null
  },
  "stats": {
    "total_clicks": 142,
    "clicks_24h": 38,
    "clicks_7d": 142,
    "devices": [
      { "name": "Desktop", "value": 90 },
      { "name": "Mobile", "value": 45 },
      { "name": "Tablet", "value": 7 }
    ],
    "browsers": [
      { "name": "Chrome", "value": 85 },
      { "name": "Safari", "value": 40 }
    ],
    "os": [
      { "name": "Windows", "value": 60 },
      { "name": "macOS", "value": 30 },
      { "name": "iOS", "value": 40 }
    ],
    "referrers": [
      { "name": "Direct / Bookmark", "value": 100 },
      { "name": "https://google.com", "value": 42 }
    ],
    "timeline": [
      { "date": "2026-08-06", "count": 12 },
      { "date": "2026-08-07", "count": 25 },
      { "date": "2026-08-08", "count": 18 },
      { "date": "2026-08-09", "count": 30 },
      { "date": "2026-08-10", "count": 19 },
      { "date": "2026-08-11", "count": 22 },
      { "date": "2026-08-12", "count": 16 }
    ],
    "recent_clicks": [
      {
        "clicked_at": "2026-08-12T14:30:15.000Z",
        "browser": "Chrome",
        "os": "Windows",
        "device": "Desktop",
        "referer": "Direct / Bookmark"
      }
    ]
  }
}
```

---

### 5. Redirect Short Link
Redirects visitor to original target URL while asynchronously tracking analytics.
- **Method**: `GET`
- **Path**: `/:code`
- **Status**: `307 Temporary Redirect` -> Header `Location: <original_url>`
- **Errors**:
  - `404 Not Found`: Link does not exist.
  - `410 Gone`: Link has expired.

---

## 🛠️ Testing & Commands Summary

```bash
# Backend Scripts
cd backend
npm run dev      # Launch ts-node-dev development server
npm run build    # Compile TypeScript to /dist
npm run start    # Run compiled production server

# Frontend Scripts
cd frontend
npm run dev      # Start Next.js development server
npm run build    # Build optimized Next.js production bundle
npm run lint     # Run ESLint check
```

---

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request or open an issue for bug fixes and feature enhancements.

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3. Commit your Changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the Branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## 📄 License

Distributed under the MIT License. See `LICENSE` for more details.
