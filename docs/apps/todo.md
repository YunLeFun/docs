# 云待办同步 API

云待办提供基于 HTTP + JSON 的增量同步、幂等变更与批量迁移接口，官方服务的客户端通过[云乐坊统一认证中心](/account/auth)换取短效 `at+jwt` 资源令牌，并按服务端签发的主体 UID 隔离本地数据分区。

::: info 当前阶段
在线云同步当前仅面向已登记的第一方客户端（`todo-web`、`todo-android`、`todo-ios`、`todo-macos`、`todo-windows`、`augma-todo-macos`、`life-todo-ios`），第三方应用自助注册尚未开放。个人或家庭如需独立托管实例，可直接使用开源仓库自建部署。
:::

## 下载与连接自建服务

从[云待办官网](https://www.yunle.fun/apps/todo)选择设备对应的版本。Android 安装签名 APK，macOS 打开通用 DMG 后将 YunTodo 拖入「应用程序」，Windows 按处理器选择 x64 或 ARM64 ZIP，完整解压后运行 YunTodo.exe。iOS 通过 TestFlight 安装，外测版本以 Apple 审核进度为准。

1. 管理员按[自建部署指南](https://github.com/YunLeFun/todo/blob/main/docs/self-hosting.md)启动 Docker 单域名实例。将 `PUBLIC_ORIGIN` 设为设备可访问且证书受信任的 HTTPS 地址，保留默认 OAuth 客户端和回调。
2. 用浏览器直接打开自建实例，在账号菜单点击「复制同步服务地址」。仅连接可信实例，地址形如 `https://todo.example.com`，可带端口，不含路径。
3. Android、iOS 和 macOS 在账号与同步设置中打开「同步服务」，粘贴地址并选择「检查并保存」，完全退出应用后重新打开。Android 若仍显示旧地址，可在系统应用信息中停止应用再打开。Windows 在「设置与数据管理」中选择「检查并切换」，立即生效。
4. 核对当前服务后登录该实例的账号。各实例数据独立保留，切换不会自动迁移待办。需要返回时选择「恢复默认服务」并按同样方式生效。

若检查失败，请确认 `/health` 直接返回 `{"ok":true,"mode":"self-hosted"}`。移动端和 macOS 的快速接入要求认证、同步、资源和网页使用相同 HTTPS 地址。下文示例使用官方服务的域名和资源标识。

## 服务入口与在线规范

| 用途 | 地址 |
| --- | --- |
| 应用主页 | <https://www.yunle.fun/apps/todo> |
| Web 客户端 | <https://todo.yunle.fun> |
| 同步 API 基础地址 | `https://todo-api.yunle.fun` |
| 交互式 API 文档（Scalar） | <https://todo-api.yunle.fun/docs> |
| OpenAPI 3.1.0 机器规范 | <https://todo-api.yunle.fun/openapi.json> |
| 统一认证中心 | <https://auth.yunle.fun> |

## 认证与主体隔离

- 客户端通过 OAuth 2.0 授权码 + `S256` PKCE 向 `https://auth.yunle.fun/api/auth/oauth2/authorize` 发起授权，参数中的 `resource` 必须固定为 `https://todo-api.yunle.fun`。
- 常用 Scope：`openid profile offline_access todos:read todos:write`（读取昵称与头像需包含 `profile`）。
- 首次接入或刷新会话时，先请求一次 `GET /v1/todos/sync?cursor=0&limit=1`，读取响应头 **`Yunle-Todo-Subject`** 作为本机数据分区与离线待发送队列的权威 UID。

## 核心接口概览

| 方法与路径 | Scope | 用途 |
| --- | --- | --- |
| `GET /v1/todos/sync` | `todos:read` | 按 `cursor`（64 位整数字符串）和 `limit`（1–100）增量拉取清单、待办与删除墓碑记录 |
| `POST /v1/todos/mutations` | `todos:write` | 基于 `version` 乐观锁与 UUID `mutationId` 幂等提交单条新增、编辑或墓碑删除 |
| `POST /v1/todos/import/preview` | `todos:write` | 只读预检批量迁移记录（每批 1–50 条） |
| `POST /v1/todos/import/apply` | `todos:write` | 同事务 lists-first 写入批量迁移记录 |
| `GET /v1/todos/export` | `todos:read` | 导出当前账号全部存活记录的 JSON 备份快照 |
| `POST /v1/todos/completed/cleanup` | `todos:write` | 按时间预设或全部预览并分批清理已完成待办，释放配额并联动清理附件 |
| `GET /v1/todos/entitlements` | `todos:read` | 获取当前用户的会员状态、待办数量上限与全站共享云盘配额（支持 `?refresh=1`） |
| `POST /v1/todos/tasks/:taskId/attachments/presign` | `todos:write` | 校验图片元信息与共享云盘余额后签发私有 COS 直传预签名 URL |
| `POST /v1/todos/tasks/:taskId/attachments/:attachmentId/commit` | `todos:write` | 服务端核验图片魔数/SHA-256 并转存至私有路径、写回任务 `attachments` 元数据 |
| `GET /v1/todos/attachments/:attachmentId/download-url` | `todos:read` | 获取已提交附件的短时 COS 预签名下载链接（`{ url, expiresAt }`） |

## 普通用户与云乐坊会员权益

- **核心能力永久免费**：离线记录、Web / iOS / Android 多端增量同步、提醒、重复任务、桌面小组件与 JSON 导入导出对全部用户开放。
- **待办总条数上限**：普通用户上限为 **2,000 条**（含已完成、不含已删除；支持一键清理已完成释放名额，清单与分组不设限）；云乐坊会员与自建实例不限。
- **全站共享云盘与附件**：待办文本不计入云盘容量；仅 COS 图片附件占用与云乐坊主站统一的共享云盘空间（普通用户默认 **100 MiB**、会员 **1 GiB** 起，单图 10 MiB / 每任务最多 20 张）。
- **微软 To Do 与 Dot. 墨水屏**：普通用户免费支持 Web 端手动去重导入微软 To Do 与 Dot. 手动推送（60 秒冷却）；会员解锁微软服务端持续托管与附件转存、Dot. 变更自动推送；会员过期后绝不删除已有待办与附件。详见 [云待办会员与普通用户权益规范](https://github.com/YunLeFun/todo/blob/main/docs/membership.md) 与 [云乐坊会员方案](https://www.yunle.fun/pricing)。

完整的请求体字段校验、冲突错误码（`402 task_limit_exceeded` / `quota_exceeded` / `membership_required`、`409 version_conflict` / `mutation_reused` / `list_not_found` / `list_not_empty`、`429 rate_limited`）、PostgreSQL 迁移脚本与 Docker / Cloudflare Workers 自建部署说明，均统一维护在 [YunLeFun/todo](https://github.com/YunLeFun/todo)：

- [API 协议与 OpenAPI 接入指南](https://github.com/YunLeFun/todo/blob/main/docs/api.md)
- [自建部署指南（Docker / Cloudflare Workers + D1）](https://github.com/YunLeFun/todo/blob/main/docs/self-hosting.md)
- [OpenAPI 3.1.0 静态规范文件](https://github.com/YunLeFun/todo/blob/main/docs/openapi.json)
