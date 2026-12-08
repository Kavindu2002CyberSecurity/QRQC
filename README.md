# QC Attendance — Single Wall-Mounted QR System

A secure, full-stack Quality Control (QC) Employee Attendance web application designed around **one permanent HMAC-signed QR poster mounted on the workplace wall**, backed by SQLite + Prisma ORM, optional GPS geofencing, Admin controls, audit logging, and live attendance records.

## Features

- **Wall-Mounted QR Poster (`/admin/qr` — `ADMIN` only):**
  - Single permanent signed URL: `/checkin?token=<signed_station_token>` using Error Correction Level `H` and pure black-on-white contrast.
  - Print-ready A4 wall poster (`window.print()` + `@media print`) and **Download High-Res PNG**.
  - **Reset & Reprint QR** emergency token rotation behind a confirmation dialog.
- **Smart Employee Check-In / Check-Out (`/checkin?token=...`):**
  - Server-side HMAC-SHA256 + active token verification.
  - Optional GPS geofencing (Haversine distance verification against configured workplace coordinates and radius).
  - Step 1: Enter Employee Registration Number -> Step 2: Auto-detects **Check-In** or **Check-Out / Update** mode via `/api/logs/lookup` with server-locked timestamps.
- **Security & Admin Dashboard (`/records`, `/admin/settings`, `/audit-logs`):**
  - `bcryptjs` (cost 12) + `jose` JWT in `HttpOnly`, `SameSite=Lax` cookies (8-hour expiry).
  - Rate limiting on `/api/auth/login` (5 failed attempts / 15 min), `/api/logs/lookup`, and `/api/logs`.
  - Strict `zod` validation, security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`), formula-injection-safe CSV export, and full `AuditLog` history.

## Default Seeded Admin Credentials

- **Username:** `admin`
- **Password:** `Admin@1234`

> Change the default password and rotate `JWT_SECRET` / `QR_SIGNING_SECRET` in `.env` before production deployment.

## Local Setup

```bash
npm install
npx prisma migrate dev
npm run db:seed
npm run dev
```

## Switching to PostgreSQL

1. Update `provider = "postgresql"` in `prisma/schema.prisma`.
2. Set `DATABASE_URL="postgresql://user:password@host:5432/qc_attendance"` in `.env`.
3. Run `npx prisma migrate dev` and `npm run db:seed`.
