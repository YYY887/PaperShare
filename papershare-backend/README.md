# PaperShare 后端

基于 FastAPI 的大学生资料共享平台后端服务。

## 技术栈

- Python 3.13 + FastAPI
- SQLAlchemy (异步) + MySQL
- 七牛云 CDN 文件存储
- JWT 认证 + bcrypt 密码加密
- WebSocket 实时通信（微信扫码登录）
- 硅基流动 AI 大模型（文件审核 + 摘要生成）

## 项目结构

```
papershare-backend/
├── main.py                 # 应用入口，路由挂载，静态文件服务
├── manage.sh               # 服务管理脚本（启动/停止/重启）
├── requirements.txt        # Python 依赖
├── .env                    # 环境变量配置
├── app/
│   ├── api/                # API 路由
│   │   ├── __init__.py     # 路由注册
│   │   ├── auth.py         # 认证（登录/注册/重置密码/微信授权）
│   │   ├── files.py        # 文件管理（上传/下载/预览/搜索）
│   │   ├── users.py        # 用户信息
│   │   ├── categories.py   # 分类管理
│   │   ├── points.py       # 积分系统（签到/记录）
│   │   ├── comments.py     # 评论系统
│   │   ├── admin.py        # 管理员接口（审核/统计/配置）
│   │   ├── ads.py          # 广告/激励视频
│   │   ├── team_recruits.py # 组队招募
│   │   ├── app_downloads.py # 应用下载管理
│   │   └── deps.py         # 依赖注入（认证/权限）
│   ├── core/               # 核心模块
│   │   ├── config.py       # 配置管理
│   │   ├── database.py     # 数据库连接
│   │   ├── security.py     # JWT + 密码加密
│   │   ├── qiniu_client.py # 七牛云文件操作
│   │   ├── ai_reviewer.py  # AI 审核引擎
│   │   └── email.py        # 邮件发送（验证码）
│   ├── models/             # 数据库模型
│   │   ├── user.py         # 用户模型
│   │   ├── file.py         # 文件模型
│   │   ├── category.py     # 分类模型
│   │   ├── comment.py      # 评论模型
│   │   ├── team_recruit.py # 组队招募模型
│   │   ├── announcement.py # 公告模型
│   │   └── ...
│   └── schemas/            # Pydantic 数据模型
│       ├── user.py
│       ├── common.py
│       └── team_recruit.py
└── static/                 # 静态文件（前端打包产物）
    ├── web/                # Share-Web 前端
    └── admin/              # 管理后台前端
```

## 环境配置

复制 `.env.example` 为 `.env` 并填写：

```env
# 数据库
DATABASE_URL=mysql+aiomysql://user:password@localhost:3306/papershare

# JWT
SECRET_KEY=your-secret-key
ACCESS_TOKEN_EXPIRE_MINUTES=1440

# 七牛云
QINIU_ACCESS_KEY=your-access-key
QINIU_SECRET_KEY=your-secret-key
QINIU_BUCKET=your-bucket
QINIU_DOMAIN=your-cdn-domain

# AI 审核（硅基流动）
SILICONFLOW_API_KEY=your-api-key

# 邮件
SMTP_HOST=smtp.qq.com
SMTP_PORT=465

# 微信小程序
WX_APPID=your-appid
WX_SECRET=your-secret
```

## 安装与运行

```bash
# 安装依赖
pip install -r requirements.txt

# 运行开发服务器
uvicorn main:app --host 0.0.0.0 --port 8020 --reload

# 生产环境（使用管理脚本）
chmod +x manage.sh
./manage.sh start    # 启动
./manage.sh stop     # 停止
./manage.sh restart  # 重启
./manage.sh status   # 查看状态
```

## 前端部署

前端打包产物已放在 `static/web/` 目录，后端会自动挂载并服务。

重新打包前端：
```bash
cd ../Share-Web
npm run build
cp -r dist/* ../papershare-backend/static/web/
```

管理后台：
```bash
cd ../papershare-admin
npm run build
cp -r dist/* ../papershare-backend/static/admin/
```

## API 文档

启动服务后访问：
- Swagger UI: http://localhost:8020/docs
- ReDoc: http://localhost:8020/redoc

## 核心功能

### 用户系统
- 邮箱注册/登录（验证码）
- 微信小程序扫码授权登录（WebSocket 实时推送）
- JWT Token 认证 + 自动刷新

### 文件管理
- 七牛云上传 + CDN 加速
- AI 自动审核（内容合规检测 + 摘要生成）
- PDF/Word 在线预览（服务端转换）
- 下载链接 5 分钟过期

### 积分系统
- 每日签到奖励
- 上传审核通过奖励
- 下载消耗积分
- 被下载奖励上传者

### 管理功能
- 文件审核（AI 预审 + 人工复核）
- 用户管理（封禁/解封/积分调整）
- 系统配置（积分规则/上传限制）
- AI 资料小助手（自然语言管理操作）
- 数据统计（趋势图表）

### 安全设计
- bcrypt 密码加密
- 下载链接签名 + 过期机制
- 审核不通过自动封禁机制
- 敏感字段隐藏
- CORS 跨域配置

## 线上地址

https://study.mytx.fun
