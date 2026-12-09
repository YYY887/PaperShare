---
name: papershare
description: Search, inspect, and summarize verified university study materials from a PaperShare instance via MCP. All operations MUST be preceded by the user's 24-hour one-time browser authorization.
---

# PaperShare Agent Skill

Use this skill to help students discover and organize university study materials hosted on **PaperShare** (`https://share.qianqiu.dev` or a self-hosted instance).

## 1. Mandatory First Step: 24-Hour One-Time Authorization

**ALL operations on PaperShare require valid 24-hour user authorization first.** Do NOT attempt to search, list categories, inspect files, or query profiles before obtaining a valid `mcp_token`.

1. If you do not yet hold a valid `mcp_token` in the current 24-hour session:
   - Call `request_user_auth()` to generate a one-time `code` and `auth_url` (e.g., `https://share.qianqiu.dev/mcp-auth?code=PS-XXXXXX`).
   - Send `auth_url` to the user and ask them to open it in their browser, sign in if needed, and click **确认授权 (24h)**.
2. Once the user confirms, call `check_auth_status(code)` to claim the 24-hour `mcp_token`.
3. Pass that `mcp_token` to every subsequent MCP tool call (`list_categories`, `search_materials`, `get_material_detail`, `get_platform_stats`, `get_my_profile`).
4. If any tool returns an expired/unauthorized error after 24 hours, repeat steps 1–2.

## 2. MCP Server Connection

```json
{
  "mcpServers": {
    "papershare": {
      "type": "http",
      "url": "https://share.qianqiu.dev/mcp"
    }
  }
}
```

### Available MCP Tools

| Tool | Auth Required | Purpose |
| :--- | :---: | :--- |
| `request_user_auth` | No | Generate one-time 24h authorization URL (`/mcp-auth?code=...`) |
| `check_auth_status` | No | Claim the 24h `mcp_token` once the user approves in browser |
| `list_categories` | Yes | List active subject categories and approved file counts |
| `search_materials` | Yes | Search approved materials by keyword or category |
| `get_material_detail` | Yes | Get full metadata, file size, cover preview URL, and detail link |
| `get_platform_stats` | Yes | Get total approved materials, cumulative downloads, and top files |
| `get_my_profile` | Yes | Query the user's points, remaining daily upload quota, and uploads |

## 3. Recommended Workflow

1. Always ensure 24-hour authorization is completed first (`request_user_auth` → user approves → `check_auth_status`).
2. Call `list_categories` first if the user asks broadly, then pass `category_id` and `keyword` into `search_materials`.
3. Present results clearly with title, category, description, file size, download/like counts, and clickable `detail_url` (`https://share.qianqiu.dev/file/{id}`).
4. Never invent file IDs, links, or summaries not returned by PaperShare.
