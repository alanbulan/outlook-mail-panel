<div align="center">

# Outlook Mail Panel

在一个面板中组织 Outlook 与 Hotmail 邮箱。

![Cloudflare](https://img.shields.io/badge/Cloudflare-Workers_%2B_Pages-fb7185?style=flat-square)
![React](https://img.shields.io/badge/React-19-818cf8?style=flat-square)
![Graph](https://img.shields.io/badge/Microsoft-Graph-5eead4?style=flat-square)

[工作空间](#工作空间) · [本地开发](#本地开发) · [部署配置](#部署配置) · [凭据边界](#凭据边界)

</div>

使用 React、Cloudflare Workers / Pages 与 Microsoft Graph 构建的自托管多邮箱管理面板。D1 保存业务数据，KV 提供配套存储，前后端通过 `/api` 通信。

仅连接自己拥有或得到明确授权的邮箱。仓库提供的是应用代码，不包含可直接使用的 Microsoft 授权、Cloudflare 资源或邮箱凭据。

## 工作空间

| 层级 | 职责 | 入口 |
| --- | --- | --- |
| 前端 | 账户、邮箱、邮件预览、同步状态与设置界面 | [frontend](./frontend) |
| API | Hono / Workers 后端与 Microsoft Graph 集成 | [worker](./worker) |
| 数据库 | D1 结构定义 | [db/schema.sql](./db/schema.sql) |
| Pages | 页面托管、Functions 与 Worker 服务绑定 | [pages](./pages) |

```mermaid
flowchart LR
    UI[React / Pages] --> API[Hono / Worker]
    API --> DB[(D1)]
    API --> KV[(KV)]
    API --> Graph[Microsoft Graph]
    classDef ui fill:#eef2ff,stroke:#818cf8,color:#1e293b
    classDef local fill:#ecfdf5,stroke:#34d399,color:#134e4a
    classDef remote fill:#fff7ed,stroke:#fb923c,color:#7c2d12
    class UI ui
    class API,DB,KV local
    class Graph remote
```

## 本地开发

前端使用 Vite 7，Node.js 需要满足其运行要求，例如 Node.js 22.12+；完整依赖由根目录的 `package-lock.json` 锁定。仓库使用 npm workspaces，不需要分别创建两套依赖树。

```sh
git clone https://github.com/alanbulan/outlook-mail-panel.git
cd outlook-mail-panel
npm ci
```

### 配置开发环境

在 Cloudflare 账户下创建自己的 D1 与 KV 资源，并按 [worker/wrangler.toml](./worker/wrangler.toml) 中的绑定名称 `DB`、`KV` 配置。根据 [db/schema.sql](./db/schema.sql) 初始化独立的开发数据库；执行 SQL 前检查内容并备份已有数据。

Worker 的本地 Secret 可放入本机 `worker/.dev.vars`，不要提交到仓库。必要配置如下：

| 配置 | 用途 |
| --- | --- |
| `JWT_SECRET` | 应用会话签名 |
| `ADMIN_PASSWORD_HASH` | 管理员密码校验，格式须符合后端实现 |
| `TOKEN_ENCRYPTION_KEY` | 导入令牌的存储加密，格式须符合后端实现 |
| `MICROSOFT_CLIENT_SECRET` | Microsoft 应用授权 |
| `MICROSOFT_CLIENT_ID` / `MICROSOFT_REDIRECT_URI` | 应用标识与回调地址 |
| `APP_ORIGIN` | 实际前端来源地址 |

`ADMIN_PASSWORD` 仅作为开发期替代配置，不能作为正式部署的默认弱口令方案。Microsoft 回调地址需要与自己的应用注册保持一致。

### 启动前后端

在仓库根目录分别启动两个终端：

```sh
# 终端一
npm --workspace worker run dev
```

```sh
# 终端二
npm --workspace frontend run dev
```

[前端 Vite 配置](./frontend/vite.config.ts) 将 `/api` 代理到 `http://localhost:8787`。若改变 Worker 端口，必须同步调整代理目标。前端浏览器地址以 Vite 启动输出为准。

### 验证与构建

```sh
npm run typecheck
npm run build
```

根脚本顺序执行两个 workspace 的任务。Worker 的 `build` 当前是 `tsc --noEmit`，前端 `build` 才会生成静态产物；这不是端到端测试，也不证明真实邮箱同步已经通过验收。

## 部署配置

部署前将仓库内的域名、D1/KV 资源 ID、Microsoft 应用参数替换为自己的值。资源 ID 不是凭据，但不能直接复用其他账户的绑定。

进入 Worker 目录设置生产 Secret，再使用已有部署脚本：

```sh
cd worker
npx wrangler secret put JWT_SECRET
npx wrangler secret put ADMIN_PASSWORD_HASH
npx wrangler secret put TOKEN_ENCRYPTION_KEY
npx wrangler secret put MICROSOFT_CLIENT_SECRET
npm run deploy
```

Pages 的配置位于 [pages/wrangler.toml](./pages/wrangler.toml)：产物目录为 `../frontend/dist`，服务绑定名为 `BACKEND`，指向 Worker 服务。发布 Pages 时保留 [Functions](./pages/functions) 和服务绑定，而不是只上传前端静态文件后假设 API 自动可用。

[Worker 配置](./worker/wrangler.toml) 当前包含每 10 分钟的 Cron 触发器。启用前确认同步范围、Graph 权限、调用频率与实际资源配额。本次没有创建云资源、改动域名或执行云端部署。

## 导入格式

批量导入为每行一个账户：

```text
email----password----client_id----refresh_token
```

密码与 refresh token 都按敏感信息处理。原有设计说明要求后端不保存原始导入行，并在令牌写入 D1 前加密；上线前仍应结合后端代码、部署配置和真实测试核验这一边界。

## 凭据边界

不要在 Issue、日志、截图或示例文件中粘贴真实邮箱密码、访问令牌、刷新令牌或 Secret。换掉数据库并不等于撤销 Microsoft 授权；停用服务时应一并清理不再需要的授权。

本次文档整理没有运行真实邮箱连接、OAuth 回调或生产同步测试；不要把页面、类型检查或构建通过等同于完整业务验收。

## 反馈

通过 [Issues](https://github.com/alanbulan/outlook-mail-panel/issues) 提供经过脱敏的环境、步骤和错误信息。
