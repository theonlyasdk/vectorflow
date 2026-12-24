# VectorFlow

High-performance local vector illustration and UI design workspace with custom keyboard shortcuts, built-in design kits, AI-assisted generation, and multi-format export.

## Screenshots

These images are recaptured automatically by the [Screenshots workflow](.github/workflows/screenshots.yml) on every push to `main` that touches the app. To refresh them locally, start the dev server (`npm run dev`) and run `node scripts/capture-screenshots.mjs`.

### Main Workspace
![VectorFlow Main Workspace](docs/screenshots/workspace.png)

### Built-in Design Kits & Theme Tokens
![VectorFlow Design Kits](docs/screenshots/design-kits.png)

### Multi-Format Export
![VectorFlow Export Modal](docs/screenshots/export-modal.png)

### Documents & Templates Gallery
![VectorFlow Templates Gallery](docs/screenshots/templates-gallery.png)

## Features

- **Vector & UI Design Canvas**:
  - Core tools: Move (`V`), Frame (`F`), Rectangle (`R`), Pen (`P`), Pencil (`N`), Text (`T`), Brush (`B`), Eraser (`E`), Eyedropper (`I`), Measure (`M`), Hand (`H`), and Zoom (`Z`).
  - Layer hierarchy with multi-page support, grouping, auto layout (horizontal/vertical), and boolean operations (Union, Subtract, Intersect, Exclude).
  - Toggleable pixel grid, customizable canvas background, and undo/redo history.
- **Built-in & Custom Design Kits**:
  - Includes a built-in **Material 3** design kit (buttons, FABs, cards, chips, inputs, navigation bars, dialogs, progress indicators, color foundations, and type scale) with live searchable previews.
  - Theme color token palette (e.g., Botanical Sage) with one-click color remapping.
  - Import/export kits as JSON or generate new kits with AI.
- **AI Studio & Multi-Provider Support**:
  - **AI Designer**: Generate or modify pages, full projects, and design kits from natural-language prompts, with a built-in AI Schema & JSON Guide.
  - **AI Image & Search**: Generate images directly onto the canvas and run grounded AI web searches.
  - Supports built-in Gemini API (`GEMINI_API_KEY`) as well as NVIDIA NIM, OpenRouter, OpenAI-compatible endpoints, and custom Gemini keys.
- **Multi-Format Export & Local Persistence**:
  - Export full pages or current selections to **PNG**, **JPG**, **SVG**, **HTML**, or **JSON** with live preview, `1x`–`4x` resolution scaling, and transparent background support.
  - Save documents and reusable templates locally in `localStorage` via the **Documents & Templates** gallery (`Large Icon`, `List`, and sortable `Detail` views) alongside an **Adobe-style New Document** creator and automatic IndexedDB persistence.
- **Customizable Workspace**:
  - Command Palette, customizable keyboard shortcuts, Light/Dark theme toggle, and accent/UI contrast preferences (`Ctrl+,`).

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

- `npm run dev` — Start the Express + Vite dev server (includes `/mcp` HTTP endpoint & live browser sync)
- `npm run build` — Build the client bundle with Vite
- `npm run build:mcp` — Build the standalone `dist-mcp/cli.js` MCP server
- `npm run start` — Run the production server (`node server.ts`)
- `npm run lint` — Type-check with TypeScript (`tsc --noEmit`)

## MCP Server (OpenCode, Claude Desktop, Cursor)

VectorFlow exposes a full-control MCP server with live two-way browser sync. See [docs/mcp.md](docs/mcp.md) for setup instructions for OpenCode and other MCP-compatible apps.
