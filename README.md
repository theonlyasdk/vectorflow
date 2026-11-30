# VectorFlow

High-performance local vector illustration and UI design workspace with custom keyboard shortcuts, built-in design kits, and multi-format export.

## Setup

1. Install dependencies:
   ```bash
   npm install --legacy-peer-deps
   ```
2. Copy `.env.example` to `.env` and set your `GEMINI_API_KEY`:
   ```bash
   cp .env.example .env
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — Start the Express + Vite dev server
- `npm run build` — Build the client bundle with Vite
- `npm run start` — Run the production server (`node server.ts`)
- `npm run lint` — Type-check with TypeScript (`tsc --noEmit`)
