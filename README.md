# RankingStudio - Milestone 1

RankingStudio is a modern video and asset ranking application. This repository contains the foundation skeleton and health check verification system built for Milestone 1.

## Project Structure

```
RankingStudio/
├── assets/                  # Application resources (static assets)
│   ├── videos/
│   ├── music/
│   ├── badges/
│   ├── fonts/
│   └── templates/
├── config/                  # Configuration templates
│   └── settings.json
├── runtime/                 # Runtime storage (caches, databases, logs)
│   ├── cache/
│   ├── logs/
│   ├── projects/
│   ├── exports/
│   ├── imports/
│   └── database.db          # SQLite Database (auto-generated)
├── backend/                 # Python FastAPI Backend
│   ├── app/
│   │   ├── services/        # DI services (HealthChecker, etc.)
│   │   │   └── health.py
│   │   └── utils/           # Shared utility classes
│   │       ├── config.py
│   │       ├── logger.py
│   │       └── init_folders.py
│   ├── database/            # Database initialization
│   │   └── db.py
│   ├── models/              # SQLAlchemy database models
│   │   └── models.py
│   ├── schemas/             # Pydantic schemas (camelCase conversion)
│   │   └── schemas.py
│   ├── workers/             # Background task worker threads
│   │   └── worker.py
│   ├── requirements.txt
│   └── main.py              # FastAPI main entrypoint
└── frontend/                # React + Vite + TailwindCSS + TS Frontend
    ├── src/
    │   ├── components/
    │   ├── hooks/
    │   ├── pages/
    │   ├── services/
    │   │   └── api.ts
    │   ├── types/
    │   │   └── project.ts
    │   ├── utils/
    │   ├── App.tsx
    │   ├── index.css
    │   └── main.tsx
    ├── tailwind.config.js
    ├── postcss.config.js
    ├── index.html
    └── package.json
```

## Getting Started

### 1. Prerequisites
- Python 3.10+
- Node.js 18+
- FFmpeg (installed and added to PATH or path configured in `config/settings.json`)
- yt-dlp (installed and added to PATH or path configured in `config/settings.json`)

### 2. Backend Setup
1. Open a terminal in the `backend` folder:
   ```bash
   cd backend
   ```
2. Create and activate a Python virtual environment:
   ```bash
   python -m venv venv
   # On Windows:
   venv\Scripts\activate
   # On Linux/macOS:
   source venv/bin/activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Start the FastAPI server:
   ```bash
   uvicorn main:app --reload --port 8000
   ```
   *Note: On startup, the backend automatically initializes all required runtime directories (`assets/`, `runtime/`) and creates the SQLite database tables.*

### 3. Frontend Setup
1. Open a terminal in the `frontend` folder:
   ```bash
   cd frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the Vite dev server:
   ```bash
   npm run dev
   ```
4. Open your browser and navigate to `http://localhost:5173`. You will see the system health dashboard indicating component readiness (FFmpeg, yt-dlp, SQLite, directories, log systems).

## Configuration

Settings are loaded in the following order (lower items override higher items):
1. Defaults built into Python configuration loader.
2. Settings defined in `config/settings.json`.
3. Environment variables defined in the `.env` file at the root.

### Available Configuration Settings:
- `FFMPEG_PATH` (`ffmpegPath`): Path or executable name for FFmpeg.
- `YT_DLP_PATH` (`ytDlpPath`): Path or executable name for yt-dlp.
- `CACHE_DIRECTORY` (`cacheDirectory`): Cache path for download artifacts.
- `AUTOSAVE_INTERVAL` (`autosaveInterval`): Project autosave interval in seconds.
- `DEFAULT_BITRATE` (`defaultBitrate`): Default bitrate for rendering (Default: `12000k`).
- `DATABASE_URL` (`databaseUrl`): Connection URI for SQLite database.
- `HOST` / `PORT`: Binding settings for server operations.
