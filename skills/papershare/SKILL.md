---
name: papershare
description: Search, inspect, and summarize verified university study materials from a PaperShare instance via MCP or REST API. Use when the user asks to find course notes, past exam papers, lab reports, subject categories, or study resources hosted on PaperShare (e.g. share.qianqiu.dev).
---

# PaperShare Agent Skill

Use this skill to help students discover and organize university study materials hosted on **PaperShare** (`https://share.qianqiu.dev` or a self-hosted instance).

## 1. Preferred Connection: Streamable HTTP MCP

PaperShare exposes a read-only Streamable HTTP MCP endpoint at `/mcp`:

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

> Replace `https://share.qianqiu.dev/mcp` with your self-hosted domain (or `http://localhost:8020/mcp` for local development).

### Available MCP Tools

| Tool | Arguments | Purpose |
| :--- | :--- | :--- |
| `list_categories` | none | List all active subject categories and approved file counts |
| `search_materials` | `keyword?`, `category_id?`, `limit?` (1–20) | Search approved materials by course name, exam keyword, or category |
| `get_material_detail` | `file_id` (required) | Get full metadata, description, file size, cover preview URL, and detail page link |
| `get_platform_stats` | none | Get total approved materials, cumulative downloads, and top materials |
| `request_user_auth` | none | Generate a one-time 24h authorization URL (`/mcp-auth?code=...`) for user-specific queries |
| `check_auth_status` | `code` (required) | Claim the one-time 24h `mcp_token` once the user clicks "Approve" in the browser |
| `get_my_profile` | `mcp_token` (required) | Read the user's points, remaining daily upload quota, and recent uploads |

### One-Time 24-Hour Authorization Flow

When the user asks for personal information (e.g., *"查一下我今天还能传几份资料"* or *"看看我的积分和上传记录"*):
1. Call `request_user_auth` to receive `code` and `auth_url`.
2. Send `auth_url` to the user and ask them to open it in their browser and click **确认授权 (24h)**.
3. Once confirmed, call `check_auth_status(code)` to claim the 24-hour `mcp_token`, then pass it to `get_my_profile(mcp_token)`.

## 2. REST API Fallback (When MCP Is Unavailable)

If the host does not support HTTP MCP servers, query the public read-only REST endpoints directly:

- List categories: `GET {BASE_URL}/api/categories/`
- Search approved files: `GET {BASE_URL}/api/files/?keyword={kw}&category_id={id}&limit=10`
- Get file detail: `GET {BASE_URL}/api/files/{file_id}`
- First-page preview image: `GET {BASE_URL}/api/files/{file_id}/cover`

## 3. Recommended Workflow

1. Call `list_categories` first if the user asks broadly (e.g., *"有哪些计算机资料？"*), then pass the matching `category_id` into `search_materials`.
2. Present results clearly with:
   - **Title** & **Category**
   - **Description / Summary**
   - **File Size** & **Downloads / Likes**
   - Direct clickable **Detail Link** (`detail_url`, e.g., `https://share.qianqiu.dev/file/83`) so the user can preview the first page and download directly.
3. Never invent file IDs, download links, or summaries not returned by the PaperShare server.
