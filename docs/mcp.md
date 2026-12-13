# VectorFlow MCP Server

VectorFlow includes a full-featured **Model Context Protocol (MCP)** server (`vectorflow-mcp`) that gives AI coding and design tools—like **OpenCode**, **Claude Desktop**, **Cursor**, **VS Code**, and **Antigravity**—complete agentic control over your VectorFlow documents.

When VectorFlow is running (`npm run dev` or `npm run start`), edits made from OpenCode or any other MCP client **sync live** to your open VectorFlow browser canvas in real time. If the VectorFlow server is offline, `vectorflow-mcp` automatically reads and writes `.vectorflow/active.vectorflow.json` (or `--file <path>`) on disk.

---

## 1. Build the MCP Bundle

```bash
npm run build:mcp
```

This outputs the standalone Node.js CLI at `dist-mcp/cli.js`.

---

## 2. Install in OpenCode

Add `vectorflow` to your project's `opencode.json` (or global `~/.config/opencode/opencode.json`). You can also generate this snippet automatically by running:

```bash
node dist-mcp/cli.js --print-config opencode
```

### Option A: Local stdio (Recommended — works both live and offline)

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "vectorflow": {
      "type": "local",
      "command": ["node", "/absolute/path/to/vectorflow/dist-mcp/cli.js"],
      "enabled": true,
      "environment": {
        "VECTORFLOW_URL": "http://localhost:3000"
      }
    }
  }
}
```

### Option B: Remote / Streamable HTTP (while `npm run dev` is running)

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "vectorflow": {
      "type": "remote",
      "url": "http://localhost:3000/mcp",
      "enabled": true
    }
  }
}
```

---

## 3. Install in Claude Desktop, Cursor, or Antigravity

Generate the standard `mcpServers` JSON:

```bash
node dist-mcp/cli.js --print-config claude
```

```json
{
  "mcpServers": {
    "vectorflow": {
      "command": "node",
      "args": ["/absolute/path/to/vectorflow/dist-mcp/cli.js"],
      "env": {
        "VECTORFLOW_URL": "http://localhost:3000"
      }
    }
  }
}
```

---

## Available MCP Tools

| Category | Tools |
|---|---|
| **Visual & Inspection** | `render` (PNG image), `get_document_overview`, `get_page_json`, `get_page_tree`, `get_node_details`, `get_changes` |
| **Selection & Viewport** | `get_selection`, `set_selection`, `zoom_to_fit` |
| **Pages & History** | `manage_page`, `undo`, `redo` |
| **Nodes & Layout** | `create_node`, `update_nodes`, `delete_nodes`, `arrange_nodes`, `set_auto_layout` |
| **Batch AI Layout** | `apply_layout_json` (supports nested `children` and in-place `replace_page`) |
| **Design Kits & Styles** | `list_kits_and_palettes`, `get_kit_item_details`, `insert_kit_item`, `manage_styles`, `manage_components` |
| **Prototyping** | `manage_interactions` |
| **Export & Codegen** | `export_svg`, `generate_code` (`react` \| `tailwind` \| `css` \| `compose` \| `swiftui`), `export_project_json`, `import_project_json` |

### Resources & Prompts
- `vectorflow://schema/project` — Full TypeScript schema for `ProjectDocument` and `KitDefinition`
- `vectorflow://document/active` — Live JSON snapshot of the active project
- `design-ui-screen` — Prompt template for building multi-element UI screens
