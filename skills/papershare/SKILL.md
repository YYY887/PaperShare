---
name: papershare
description: Search PaperShare study materials and user quotas via MCP. All operations require 24-hour one-time user authorization first.
---

# PaperShare MCP Skill

MCP Endpoint: `https://share.qianqiu.dev/mcp`

## Authorization (Required Before Any Operation)

1. Call `request_user_auth()`. The server generates a one-time `code` (`PS-XXXXXX`, valid for 10 minutes) and returns `auth_url`. Never fabricate `code`.
2. Send `auth_url` to the user to open in their browser and click **确认授权 (24h)**.
3. Call `check_auth_status(code)` to claim the 24-hour `mcp_token` (the `code` is consumed immediately).
4. Pass `mcp_token` to all subsequent tool calls:
   - `list_categories`
   - `search_materials`
   - `get_material_detail`
   - `get_platform_stats`
   - `get_my_profile`
