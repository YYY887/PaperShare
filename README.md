<div align="center">

<img src="Share-Web/public/logo.png" width="112" alt="PaperShare Logo" />

# PaperShare · 破万卷

**面向高校场景的资料共享与智能审核全栈平台**

[![Python](https://img.shields.io/badge/Python-3.10+-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.109-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Vue](https://img.shields.io/badge/Vue-3.4-4FC08D?logo=vuedotjs&logoColor=white)](https://vuejs.org/)
[![MySQL](https://img.shields.io/badge/MySQL-aiomysql-4479A1?logo=mysql&logoColor=white)](https://www.mysql.com/)
[![CI/CD](https://img.shields.io/github/actions/workflow/status/YYY887/PaperShare/deploy.yml?label=CI%2FCD&logo=githubactions)](https://github.com/YYY887/PaperShare/actions)

**在线体验**：[https://share.qianqiu.dev](https://share.qianqiu.dev) · **项目官网**：[https://share.qianqiu.dev/show](https://share.qianqiu.dev/show) · **客户端下载**：[GitHub Releases](https://github.com/YYY887/PaperShare/releases)

</div>

---

## 移动端 App 下载（Android & iOS）

除 Web 端响应式访问外，项目已在 [GitHub Releases](https://github.com/YYY887/PaperShare/releases) 提供原生移动端安装包：

| 平台 | 安装包类型 | 获取方式与说明 |
| :--- | :--- | :--- |
| **Android** | `.apk` 安装包 | 前往 [GitHub Releases](https://github.com/YYY887/PaperShare/releases) 下载最新 Android APK 直接安装使用，浏览与下载资料更顺滑 |
| **iOS** | `.ipa` 安装包（未签名） | 前往 [GitHub Releases](https://github.com/YYY887/PaperShare/releases) 下载最新 `*-unsigned.ipa`，可通过 AltStore / TrollStore / 个人签名工具自签安装 |

> 也可以在网页端 PC 首页右上角或 `/show` 官网页面直接扫码下载客户端。

---

## 系统架构

系统采用**前后端分离研发 + 单服务统一托管交付**架构：开发期各端独立热更新；构建发布期通过脚本与 CI/CD 将 Web 前台与 Admin 管理后台打包挂载至 FastAPI 静态目录，最终输出单包部署产物。

```mermaid
flowchart LR
    User["Web 前台 (React 19)"] -->|"HTTP /api & /"| API["FastAPI 服务 (:8020)"]
    Admin["管理后台 (Vue 3)"] -->|"HTTP /api & /admin"| API
    API -->|"异步 ORM"| DB[("MySQL")]
    API -->|"原名上传 / 私有签名下载"| Qiniu["七牛云 OSS / CDN"]
    API -->|"内容提取 + 智能审核/摘要"| LLM["DeepSeek / OpenAI 兼容接口"]
    API -->|"首页 PDF 转换与缓存"| Preview["PyMuPDF / LibreOffice"]
    API -->|"SMTP SSL"| Mail["邮箱验证码服务"]
```

---

## 核心特性

- **资料上传与严格格式治理**：前后端统一校验，仅开放 **PDF / Word（`.pdf`、`.doc`、`.docx`）** 上传，结合七牛云原名存储与私有空间签名鉴权下载。
- **首页在线预览与本地缓存**：基于 `PyMuPDF` 与无头 `LibreOffice`（含 `python-docx` + `reportlab` 字体兜底）自动生成单页 PDF 预览并落盘缓存。
- **AI 自动化审核与摘要**：接入 DeepSeek（OpenAI 兼容协议），上传后后台异步抽取文档文本进行隐私/合规检测并生成资料摘要，严格校验结构化 JSON 输出。
- **积分与社区闭环**：内置每日签到、上传奖励、下载扣费、积分排行、资料评论与组队招募模块。
- **工程化交付与版本可观测**：内置 `.env` 管理员自动初始化、一键打包挂载脚本、GitHub Actions 全流程 CI/CD 及 `/health` 版本状态接口。

---

## 界面预览

| 首页（亮色模式） | 首页（暗夜模式） |
| :---: | :---: |
| ![首页亮色模式](docs/screenshots/home-light.png) | ![首页暗夜模式](docs/screenshots/home-dark.png) |

**资料详情与首页图片直出预览：**

![资料详情预览](docs/screenshots/file-detail.png)

---

## 仓库结构

```text
PaperShare/
├── .github/
│   └── workflows/
│       └── deploy.yml              # GitHub Actions 自动化构建、Release 与部署流水线
├── scripts/
│   └── build-release.sh            # 前端双端打包挂载 + version.json 注入 + 发行包归档脚本
├── papershare-backend/             # FastAPI 后端主服务（兼托管 static/web 与 static/admin）
│   ├── app/
│   │   ├── api/                    # 业务路由（auth / files / users / admin / chat / points 等）
│   │   ├── core/                   # 配置、异步数据库、JWT 安全、七牛云、AI 审核、邮件
│   │   ├── models/                 # SQLAlchemy 异步数据模型
│   │   └── schemas/                # Pydantic 请求与响应校验模型
│   ├── scripts/                    # 数据库辅助脚本（含 init_admin.sql）
│   ├── .env.example                # 环境变量标准模板
│   ├── pyproject.toml              # Python 依赖声明
│   └── main.py                     # 应用入口、静态托管与 /health 版本端点
├── Share-Web/                      # Web 前台（React 19 + TypeScript + Vite 6 + HeroUI）
├── papershare-admin/               # 管理后台（Vue 3 + Vite 5 + Element Plus + ECharts）
└── 介绍页/                         # 纯静态项目介绍页（8 页）
```

> 注：跨端小程序目录已在 [`.gitignore`](.gitignore) 中排除，不纳入 Git 版本管理。

---

## 本地开发指南

### 1. 环境前置要求

- **Python** `>= 3.10` + **[uv](https://docs.astral.sh/uv/)**（后端依赖与虚拟环境管理）
- **Node.js** `>= 20`（用于构建或调试前端）
- **MySQL** `>= 8.0`（提前创建空库，例如 `CREATE DATABASE share DEFAULT CHARSET utf8mb4;`）
- **LibreOffice**（可选，服务端安装 `soffice` 可提升 Word 首页转 PDF 还原度）

### 2. 配置环境变量

复制模板并填写真实配置：

```bash
cp papershare-backend/.env.example papershare-backend/.env
```

关键配置说明（详见 [`papershare-backend/.env.example`](papershare-backend/.env.example)）：

| 分组 | 变量 | 说明 |
| :--- | :--- | :--- |
| **数据库** | `DATABASE_URL` | `mysql+aiomysql://user:pass@host:3306/share` |
| **管理员初始化** | `INIT_ADMIN_USERNAME` / `INIT_ADMIN_PASSWORD` / `INIT_ADMIN_EMAIL` | 留空不创建；填写后首次启动自动初始化管理员，已存在则跳过 |
| **存储策略** | `STORAGE_TYPE` / `LOCAL_STORAGE_DIR` | 支持 `qiniu`（七牛云）或 `local`（本地磁盘 `static/uploads`） |
| **七牛云** | `QINIU_ACCESS_KEY` / `QINIU_SECRET_KEY` / `QINIU_BUCKET_NAME` | `STORAGE_TYPE=qiniu` 时必填；**无需手动填 `QINIU_DOMAIN`**，自动获取 |
| **AI 接口** | `OPENAI_BASE_URL` / `OPENAI_API_KEY` / `OPENAI_MODEL` | 默认适配 DeepSeek（`https://api.deepseek.com/v1`、`deepseek-chat`） |
| **邮件服务** | `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASSWORD` | 用于注册、验证码登录与重置密码 |

> 如需通过 SQL 手动初始化或重置管理员，也可直接执行 [`papershare-backend/scripts/init_admin.sql`](papershare-backend/scripts/init_admin.sql)（默认账号 `mytx` / `mytx666`）。

### 3. 启动后端服务（`uv` 管理）

```bash
cd papershare-backend
uv sync
uv run main.py
```

> 也支持守护进程命令：`uv run main.py --start` / `--stop` / `--restart` / `--status` / `--log`；如需从七牛云存储桶增量同步历史资料，可执行 `uv run scripts/sync_qiniu_to_db.py`。

服务默认监听 `http://localhost:8020`：

| 入口 | 地址 |
| :--- | :--- |
| Web 前台 | http://localhost:8020 |
| 管理后台 | http://localhost:8020/admin |
| OpenAPI 文档 | http://localhost:8020/docs |
| 健康与版本检查 | http://localhost:8020/health |

### 4. 前端开发热更新（可选）

```bash
# Web 前台
cd Share-Web && npm install && npm run dev

# 管理后台
cd papershare-admin && npm install && npm run dev
```

---

## 构建交付与 CI/CD 流水线

### 本地一键打包挂载

在 Linux / macOS / Git Bash 下执行：

```bash
chmod +x scripts/build-release.sh
./scripts/build-release.sh v1.0.0
```

执行流程：
1. 构建 `Share-Web` 产物并挂载至 `papershare-backend/static/web/`
2. 构建 `papershare-admin` 产物并挂载至 `papershare-backend/static/admin/`
3. 注入构建元信息 `papershare-backend/version.json`
4. 剔除 `.venv`、`.env`、预览缓存等运行态文件，输出 `release/papershare-v1.0.0.tar.gz` 与 `.sha256` 校验文件

### GitHub Actions 自动化流程

```mermaid
flowchart LR
    Push["Push main / Tag v* / 手动触发"] --> Prepare["1. 版本生成 & Python 语法校验"]
    Prepare --> Build["2. 前端打包挂载 & 生成部署包"]
    Build --> Release["3. 上传 Artifact & 发布 GitHub Release"]
    Release -->|"ENABLE_AUTO_DEPLOY == true"| Deploy["4. SCP 上传 -> 解压重启 -> /health 校验版本"]
```

- **版本状态追踪**：每次构建都会生成 `version.json` 并写入 GitHub Actions Summary；上线后访问 `GET /health` 可直接返回当前运行版本：
  ```json
  {
    "status": "healthy",
    "version": "v1.0.1-1b1edde",
    "commit": "1b1edde",
    "branch": "main",
    "build_time": "2026-12-09T06:32:00Z"
  }
  ```

### Fork 后配置自动部署流水线（完整步骤）

如果你 **Fork** 了本项目，想在每次 `git push` 后自动打包并部署到自己的服务器，按以下 4 步配置即可：

#### 1. Fork 仓库并确认权限
1. 点击右上角 **Fork** 将仓库复制到自己的 GitHub 账号下。
2. 如果需要使用管理后台的「版本检测与一键更新」功能，记得在服务器的 `papershare-backend/.env` 中配置你自己的仓库名：
   ```env
   GITHUB_REPO=你的GitHub用户名/PaperShare
   ```

#### 2. 服务器环境初始化（仅首次）
1. 在服务器上安装 `uv`、Python `>= 3.10`、MySQL `>= 8.0`（提前创建空数据库）以及可选的 `libreoffice`。
2. 创建部署目录并提前放好生产环境配置 `.env`：
   ```bash
   mkdir -p /opt/papershare/papershare-backend
   # 将 .env.example 内容填好后保存为 /opt/papershare/papershare-backend/.env
   ```
3. 生成用于 CI/CD 免密登录的 SSH 密钥对（如已有可跳过）：
   ```bash
   ssh-keygen -t ed25519 -C "github-actions-deploy" -f ~/.ssh/papershare_deploy -N ""
   cat ~/.ssh/papershare_deploy.pub >> ~/.ssh/authorized_keys
   chmod 600 ~/.ssh/authorized_keys
   # 查看私钥内容（下一步填入 GitHub Secrets 的 DEPLOY_SSH_KEY）
   cat ~/.ssh/papershare_deploy
   ```

#### 3. 在 GitHub 仓库配置 Variables 与 Secrets
打开自己 Fork 后的仓库页面：**`Settings` → `Secrets and variables` → `Actions`**：

- **Variables**（切换到 `Variables` 标签页 → `New repository variable`）：

| 变量名 | 必填 | 示例值 | 说明 |
| :--- | :---: | :--- | :--- |
| `ENABLE_AUTO_DEPLOY` | 是 | `true` | 设为 `true` 才会执行自动上传和重启服务器；不设或为其他值时仅构建 Release |
| `DEPLOY_PATH` | 否 | `/opt/papershare` | 服务器部署根目录（默认 `/opt/papershare`） |

- **Secrets**（切换到 `Secrets` 标签页 → `New repository secret`）：

| Secret 名称 | 必填 | 示例值 | 说明 |
| :--- | :---: | :--- | :--- |
| `DEPLOY_HOST` | 是 | `1.2.3.4` 或 `your.domain.com` | 目标服务器公网 IP 或域名 |
| `DEPLOY_USER` | 是 | `root` | SSH 登录用户名 |
| `DEPLOY_SSH_KEY` | 是 | `-----BEGIN OPENSSH PRIVATE KEY----- ...` | 第 2 步生成的**私钥全文**（包含首尾 `BEGIN/END` 行） |
| `DEPLOY_PORT` | 否 | `22` | SSH 端口号（默认 `22`） |

#### 4. 触发部署与版本验收
- **自动触发**：向 `main` 分支 `git push` 或推送 `v*` 标签，也可在 GitHub `Actions` 页面点击 `Run workflow` 手动触发。
- **查看状态**：流水线执行完成后，在 **Actions Summary** 可看到本次版本号、挂载与部署状态；访问 `http://你的域名:8020/health` 可确认线上版本号已更新。
- **后台一键热更新**：除 CI/CD 自动推送外，后续也可以直接在**管理后台右上角**点击版本检测胶囊按钮，一键拉取最新 GitHub Release 并重启服务。

---

## MCP 与 Agent Skill 接入

PaperShare 原生提供 **Streamable HTTP MCP** 服务端点（`/mcp`）与标准 Agent Skill（[skills/papershare/SKILL.md](skills/papershare/SKILL.md)），可直接接入 Claude Desktop、Cursor、Antigravity、OpenCode 等 AI 客户端检索校园学习资料。

### 1. MCP 客户端配置

在支持 HTTP MCP 的客户端配置文件中加入：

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

> 自部署实例请将 `https://share.qianqiu.dev/mcp` 替换为你的域名或 `http://localhost:8020/mcp`。

### 2. 已开放工具（只读）

| 工具名 | 说明 |
| :--- | :--- |
| `list_categories` | 获取所有启用的学科分类及已审核资料数量 |
| `search_materials` | 按关键词与分类检索已审核资料、简介、统计与详情链接 |
| `get_material_detail` | 根据资料 ID 获取完整元数据、封面预览图与详情地址 |
| `get_platform_stats` | 获取平台已收录资料总数、累计下载次数与热门资料 |

### 3. 安装 Agent Skill

将仓库中的 `skills/papershare/` 目录复制到你的 Agent Skill 目录（如 `~/.agents/skills/papershare/`），即可让 Agent 自动理解如何使用上述 MCP 工具与 REST 兜底接口。

---

## Star History

<a href="https://www.star-history.com/?type=date&repos=YYY887%2FPaperShare">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=YYY887/PaperShare&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=YYY887/PaperShare&type=date&legend=top-left" />
   <img alt="Star History Chart" src="https://api.star-history.com/chart?repos=YYY887/PaperShare&type=date&legend=top-left" />
 </picture>
</a>

技术援助：[linux.do](https://linux.do)

</div>
