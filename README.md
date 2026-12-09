# PaperShare（破万卷）

大学生学习资料共享平台，支持 **PDF / Word 资料上传**、**首页 PDF 在线预览**、**AI 自动审核与摘要**、积分签到、评论互动、组队招募及后台管理。

---

## 1. 项目结构

| 目录 / 文件 | 说明 | 技术栈 |
| :--- | :--- | :--- |
| [`papershare-backend/`](papershare-backend) | 后端 API 服务（同时托管前端静态产物） | Python + FastAPI + SQLAlchemy (MySQL) + 七牛云 |
| [`Share-Web/`](Share-Web) | Web 前台页面 | React 19 + TypeScript + Vite + HeroUI + Tailwind CSS |
| [`papershare-admin/`](papershare-admin) | 管理后台 | Vue 3 + Vite + Element Plus + ECharts |
| [`介绍页/`](介绍页) | 项目静态介绍页（8 页） | HTML / CSS / Three.js |
| [`scripts/build-release.sh`](scripts/build-release.sh) | 前端打包挂载后端并生成发布包脚本 | Bash |
| [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) | CI/CD 自动化构建、版本发布与部署流水线 | GitHub Actions |

---

## 2. 快速开始（本地开发）

### 第一步：准备环境变量

在后端目录复制示例配置 [`papershare-backend/.env.example`](papershare-backend/.env.example) 为 `.env`：

```bash
cp papershare-backend/.env.example papershare-backend/.env
```

按需修改其中的配置项：
1. **MySQL 数据库**：填写 `DATABASE_URL`（请提前创建好空数据库，例如 `share`）。
2. **管理员初始化**：填写 `INIT_ADMIN_USERNAME`、`INIT_ADMIN_PASSWORD`、`INIT_ADMIN_EMAIL`。后端首次启动建表后会自动创建该管理员账号（账号已存在时跳过，不会覆盖已修改的密码）。
   - 也保留了手动 SQL 初始化脚本：[`papershare-backend/scripts/init_admin.sql`](papershare-backend/scripts/init_admin.sql)（默认账号 `mytx` / `mytx666`）。
3. **七牛云存储**：填写 `QINIU_ACCESS_KEY`、`QINIU_SECRET_KEY`、`QINIU_BUCKET_NAME`。访问域名会自动通过七牛云接口获取，无需手动填 `QINIU_DOMAIN`（如需指定，也可自行补充）。
4. **AI 审核与邮件**：填写 OpenAI 兼容接口（`OPENAI_*`）和 SMTP 邮箱配置（`SMTP_*`）。

### 第二步：启动后端服务

```bash
cd papershare-backend
pip install -r requirements.txt
python main.py
```

启动后默认监听 `http://localhost:8020`：
- **Web 前台**：`http://localhost:8020`
- **管理后台**：`http://localhost:8020/admin`
- **Swagger 接口文档**：`http://localhost:8020/docs`
- **健康与版本状态**：`http://localhost:8020/health`

### 第三步：前端独立开发（可选）

如果需要在本地热更新调试前端源码：

```bash
# Web 前台
cd Share-Web
npm install
npm run dev
```

```bash
# 管理后台
cd papershare-admin
npm install
npm run dev
```

---

## 3. 上传与预览规则说明

- **上传格式限制**：前后端统一仅允许上传 **PDF 与 Word（`.pdf`、`.doc`、`.docx`）**。
- **七牛云存储命名**：上传时使用**原文件名**作为存储 Key。
- **首页预览**：`GET /api/files/{file_id}/preview` 支持生成并缓存单页 PDF 首页预览（Word 文件优先使用服务器 LibreOffice 无头转换，未安装时自动走 `python-docx` + `reportlab` 兜底）。

---

## 4. 打包挂载与 CI/CD 自动部署

### 手动打包部署包

在 Linux / macOS / Git Bash 下执行：

```bash
chmod +x scripts/build-release.sh
./scripts/build-release.sh v1.0.0
```

脚本会自动完成：
1. 构建 `Share-Web` → 挂载到 `papershare-backend/static/web/`
2. 构建 `papershare-admin` → 挂载到 `papershare-backend/static/admin/`
3. 写入版本信息文件 `papershare-backend/version.json`
4. 输出最终压缩包 `release/papershare-v1.0.0.tar.gz` 及 `.sha256` 校验文件

### GitHub Actions 自动化流水线

每次向 `main` 分支推送代码、打 `v*` 标签或手动触发 [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) 时会自动执行：
1. **版本生成与检查**：自动生成递进版本号（如 `v1.0.<run_number>-<short_sha>`）并校验后端 Python 语法。
2. **前端打包与发行**：构建双端前端挂载到后端，输出部署包 Artifact 并自动创建带 Changelog 的 GitHub Release，同时在 Actions Summary 面板展示本次版本状态。
3. **自动部署到服务器（可选）**：在 GitHub 仓库 `Settings -> Secrets and variables -> Actions` 中配置好以下信息后，流水线会自动上传解压、更新依赖、重启服务并调用 `/health` 校验新版本上线：
   - **Variables**：`ENABLE_AUTO_DEPLOY=true`、`DEPLOY_PATH`（默认 `/opt/papershare`）
   - **Secrets**：`DEPLOY_HOST`、`DEPLOY_USER`、`DEPLOY_SSH_KEY`（可选 `DEPLOY_PORT`，默认 `22`）
