---
name: papershare
description: 通过 PaperShare MCP 检索校园学习资料、详情元数据与个人积分额度。所有操作均须在用户完成 24 小时一次性浏览器授权后执行。
---

# PaperShare MCP Skill

## 1. 服务连接

- **MCP Endpoint（Streamable HTTP）**：`https://share.qianqiu.dev/mcp`
- 客户端配置示例：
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

## 2. 前置强制步骤：24 小时一次性授权

**任何检索、详情、统计或个人资料操作前，必须先持有有效的 24 小时 `mcp_token`：**

1. 调用 `request_user_auth()`（无参数）：由服务端随机生成一次性授权码 `code`（格式 `PS-XXXXXX`，10 分钟内有效，**严禁自行编造 `code`**）及专用授权链接 `auth_url`（`https://share.qianqiu.dev/mcp-auth?code=PS-XXXXXX`）。
2. 将 `auth_url` 发给用户，引导用户在浏览器登录账号并点击 **「确认授权 (24h)」**。
3. 用户确认后，调用 `check_auth_status({ "code": "PS-XXXXXX" })` 一次性领取 24 小时有效的 `mcp_token`（领取后 `code` 立即作废）。
4. 若超过 24 小时或工具返回未授权错误，重复步骤 1–3 重新授权。

## 3. 可用工具与参数

| 工具名 | 参数 | 说明 |
| :--- | :--- | :--- |
| `request_user_auth` | 无 | 生成一次性 `code` 与 `auth_url` |
| `check_auth_status` | `code`（必填） | 领取 24 小时 `mcp_token` |
| `list_categories` | `mcp_token`（必填） | 获取所有启用学科分类及已审核资料数 |
| `search_materials` | `mcp_token`（必填）, `keyword?`, `category_id?`, `limit?` (1-20) | 按关键词或分类检索已审核资料 |
| `get_material_detail` | `mcp_token`（必填）, `file_id`（必填） | 获取单份资料详情、大小、封面与链接 |
| `get_platform_stats` | `mcp_token`（必填） | 获取平台已审核资料总量、累计下载与热门资料 |
| `get_my_profile` | `mcp_token`（必填） | 查询当前用户积分、今日剩余上传额度与最近上传 |
| `download_material` | `mcp_token`（必填）, `file_id`（必填） | 获取指定资料的签名下载直链（遵循积分/限免与限流规则） |

## 4. 检索与回复规范

1. 用户未指定分类时，优先调用 `list_categories` 获取 `category_id`，再调用 `search_materials`。
2. 回答时清晰列出：**资料标题、分类、简介、大小、下载/点赞数**，并附上详情页直达链接（`detail_url`，即 `https://share.qianqiu.dev/file/{id}`）。
3. 严禁编造未由 MCP 返回的资料 ID、摘要或链接。
