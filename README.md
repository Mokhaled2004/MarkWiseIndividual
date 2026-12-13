# MarkWise Individual

Self-serve AI exam grading portal and landing site for **individual students** (no teacher or school cohort required), as well as external developers/partners integrating MarkWise grading via API.

## Features
- **Landing & Auth**: Email/password and Google OAuth sign-in (`/login`, `/signup`, `/profile`).
- **Individual Workspace** (`/workspace`):
  - Browse supported subjects & published past papers.
  - Upload handwritten PDFs/images and run AI grading against official Pearson Edexcel mark schemes.
  - View diagnostic reports and download marked PDFs.

## Tech Stack
- **Framework**: Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS
- **Database**: Neon PostgreSQL + Drizzle ORM
- **Grading Backend**: `MarkWiseGraderEngine` (FastAPI)

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure `.env.local` (never committed):
   - `DATABASE_URL` — Neon PostgreSQL connection string
   - `JWT_SECRET` — Session signing secret
   - `PYTHON_BACKEND_URL` — URL of `MarkWiseGraderEngine` (e.g. `http://127.0.0.1:8000`)
   - `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (optional, for Google OAuth)

3. Run the dev server (port `3006`):
   ```bash
   npm run dev
   ```
