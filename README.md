# 追剧清单 / WatchList

个人追剧与观影进度管理应用，通过 TMDB 获取影视元数据，前台展示观影清单，后台管理追剧进度。

## 技术栈

| 类别 | 选择 |
|------|------|
| 框架 | Next.js 16 (App Router, TypeScript) |
| UI | shadcn/ui + Tailwind CSS + Radix UI + Lucide Icons |
| 数据库 | Turso (libSQL / SQLite) |
| ORM | Drizzle ORM |
| 认证 | Auth.js v5 (Credentials, JWT) |
| 部署 | Vercel |

## 功能一览

**前台**
- 首页用全宽剧照展示精选影视，支持触控切换、暂停轮播和按分区排序
- 可用中文片名或原名搜索，按剧集、电影、观看状态和标签筛选
- 详情页展示评分趋势、观看进度、观影笔记、主创、剧照、演员和播放入口。点「返回片单」可回到刚才浏览的列表
- 详情页优先展示豆瓣主条目的热门短评，按赞数排序，标明分季归属。无可用短评时显示 TMDB 影评摘录，两者都没有时隐藏。可暂停、切换列表或关闭，偏好保存在浏览器中

**后台 (`/admin`)**
- 仪表盘 — 总数、状态分布、最近更新
- TMDB 搜索 — 搜索并一键添加影视到库
- 影视管理 — 点片名或海报打开编辑弹窗，一次保存进度、状态、评分、笔记、链接、标签和可见性
- 排序 — 支持修改时间、添加时间、播出时间、片名、个人评分、TMDB 评分、豆瓣评分、集数和进度。默认按修改时间倒序，置顶优先
- 加载与刷新 — 搜索、筛选及排序在本地完成。列表分段加载，同一标签页刷新会恢复筛选、已加载数量和滚动位置
- 剧集进度 — 季/集选择器 + 可视化集数网格
- 标签管理 — 增删改 + 颜色选择
- 系统设置 — 豆瓣匹配和评分同步、备份与恢复

### 数据同步

在「影视管理」使用「同步」更新整库，勾选条目后可「更新所选」。任务分批执行，点停止后会完成当前批次。列表旁的刷新按钮只重读片库。

「补齐豆瓣链接」只处理缺少链接的条目。自动匹配核对片名或原名、首播年份、类型和可用地区信息。剧集还会比对第一季集数。候选冲突、年份缺失或无法确认分季时保留空白。在「缺豆瓣链接」列表（`/admin/library?douban=missing`）中打开编辑弹窗，点「搜豆瓣」核对候选，也可直接粘贴豆瓣条目链接或数字 ID。

添加窗口支持直接添加，也支持「绑定豆瓣」后按标题、别名、链接或数字 ID 确认。首次添加剧集可指定第一季或全剧共用。编辑时用「评分归属」选择 TMDB 季，点「搜豆瓣」或粘贴链接后点「获取评分」，可连续设置多季后一起保存。片单、排序和评分轨迹采用主条目，其他季在详情页分开显示。分季设置不会改变追剧进度。

图片使用 TMDB 海报、宽版剧照和原尺寸大图，由 Next.js 按设备尺寸输出并缓存。无需阿里云 OSS。详见[项目审查](docs/PROJECT_REVIEW.md)。

Vercel 每天北京时间 00:00 触发同步。默认新入库时尝试匹配豆瓣，每晚再检查最多 4 个缺链条目，轮询最多 16 个到期评分（含最多 3 个后续季）。外部服务限流时暂停本轮请求并保留原数据。自动匹配和定时评分同步均可在系统设置里关闭。

TMDB 返回 404 时，系统只在原名、地区、类型、首播日期（允许相差一天）和剧集总集数均相符，且只有一个候选时更换编号。无法确认的条目会保留原记录，定时任务 7 天后再试。历史警告和修复记录均可在「系统日志」查看。

## 快速开始

### 1. 安装依赖

```bash
pnpm install
```

### 2. 配置环境变量

复制 `.env.example` 为 `.env.local` 后填写配置。

```bash
cp .env.example .env.local
```

```env
# Auth — 生成密钥: openssl rand -hex 32
AUTH_SECRET=
ADMIN_USERNAME=admin
# 生成密码哈希: node -e "require('bcryptjs').hash('yourpassword',10).then(console.log)"
ADMIN_PASSWORD_HASH=

# Database (Turso)
TURSO_CONNECTION_URL=file:local.db   # 本地开发可用文件数据库
TURSO_AUTH_TOKEN=                     # Turso 远程连接时需要

# TMDB — 在 https://www.themoviedb.org/settings/api 申请
TMDB_API_KEY=

# 用于验证 Vercel 定时任务请求
CRON_SECRET=

# Site
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

### 3. 初始化数据库

```bash
pnpm db:push
```

### 4. 启动开发服务器

```bash
pnpm dev
```

打开 [http://localhost:3000](http://localhost:3000) 查看前台，访问 `/login` 登录后进入 `/admin` 后台。

## 项目结构

```
src/
├── app/
│   ├── (auth)/login/          # 登录页
│   ├── (public)/              # 前台
│   │   ├── [id]/              # 影视详情
│   │   └── tags/[slug]/       # 标签筛选
│   ├── admin/                 # 后台管理
│   │   ├── library/           # 影视管理、搜索、标签、评分历史
│   │   ├── logs/              # 系统日志
│   │   └── settings/          # 系统设置
│   └── api/
│       ├── auth/              # Auth.js 路由
│       └── tmdb/              # TMDB 代理 API
├── components/                # 业务组件 + shadcn/ui
├── db/                        # Drizzle Schema + 客户端
├── lib/                       # auth / tmdb / utils
└── proxy.ts                    # 路由保护
```

## 数据库表

| 表名 | 说明 |
|------|------|
| `media_items` | 影视条目主表 (TMDB 元数据 + 状态/评分/笔记) |
| `tv_progress` | 电视剧进度 (季/集) |
| `movie_progress` | 电影观看状态 |
| `tags` | 标签 |
| `media_tags` | 影视-标签关联 |
| `site_config` | 站点配置 (KV) |
| `progress_history` | 进度和状态变更记录 |
| `rating_history` | 按来源记录评分变化 |
| `system_logs` | 操作、同步和修复日志 |

## 常用命令

```bash
pnpm dev            # 开发服务器
pnpm build          # 生产构建
pnpm lint           # 静态检查
pnpm test           # 单元测试，需要 Node.js 22.6 或更高版本
pnpm db:push        # 推送 Schema 到数据库
pnpm db:generate    # 生成迁移文件
pnpm db:studio      # 打开 Drizzle Studio
```

## 部署到 Vercel

1. 在 Vercel 导入仓库
2. 设置环境变量 (同 `.env.example`)，生产环境请配置随机 `CRON_SECRET` 以保护定时任务入口
3. 部署即可 — 构建命令和框架会自动识别

## License

MIT

## 片库助手

- [分季核对](/admin/seasons) 会将同一部剧的后续季按 TMDB 首播年份、季号或副标题和集数与豆瓣核对。只有唯一吻合且已播的后续季可以自动绑定。全剧共用、已有链接和跳过的季会保留。可手动搜索、粘贴 ID、确认、跳过、恢复、刷新评分。自动任务每天最多扫描 3 部到期多季剧，受自动补链开关控制。新绑定评分由分季评分轮询补全。
- [为你推荐](/admin/discover) 在后台根据片库状态、已看进度、评分、历史与类型选取参考作品。TMDB 只收到作品 ID 请求。可换一批、隐藏或直接添加，不会自动入库。
- [追剧监控](/admin/monitor) 每天北京时间零点随现有定时任务运行。默认关注在看、热映中和待播的剧集。按最久未检查的顺序轮询，有时间上限，未处理的剧集下次优先。可调整关注、手动检查、查看未读动态及下集日期。完结依据 TMDB 状态，资源标题仅作线索，监控不会写入观看进度。

### 外部监控来源

在[系统设置的追剧监控来源](/admin/settings#sources)中填写 M-Team API Key 和 PanSou 的公网 HTTPS 域名。支持带路径的部署，自动补齐 /api/search。若开启认证，在令牌栏粘贴 JWT，过期需更新。两个服务可分别测试、保存和清除。测试优先使用当前表单，未修改时使用原配置，测试不会自动保存。外部来源会收到被监控的剧名，不保存网盘链接、提取码或种子。

可选环境变量 MTEAM_API_KEY、PANSOU_URL 和 PANSOU_TOKEN 的优先级高于后台配置。后台来源凭据由 AUTH_SECRET 派生的密钥加密，配置不包含在片库导出中。轮换 AUTH_SECRET 后需重新填写。每次更换 PanSou 服务地址均需重新提供该服务的令牌。
