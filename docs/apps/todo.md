# 云待办同步 API

云待办提供基于 HTTP + JSON 的增量同步、幂等变更与批量迁移接口，所有接入客户端通过云乐坊统一认证中心换取短效 `at+jwt` 资源令牌，并按服务端签发的主体 UID 隔离本地数据分区。

::: info 当前阶段
在线云同步当前仅面向已登记的第一方客户端（`todo-web`、`todo-android`、`todo-ios`、`augma-todo-macos`、`life-todo-ios`），第三方应用自助注册尚未开放。个人或家庭如需独立托管实例，可直接使用开源仓库自建部署。
:::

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

完整的请求体字段校验、冲突错误码（`409 version_conflict` / `mutation_reused` / `list_not_found` / `list_not_empty`）、PostgreSQL 迁移脚本与 Docker / Cloudflare Workers 自建部署说明，均统一维护在 [YunLeFun/todo](https://github.com/YunLeFun/todo)：

- [API 协议与 OpenAPI 接入指南](https://github.com/YunLeFun/todo/blob/main/docs/api.md)
- [自建部署指南（Docker / Cloudflare Workers + D1）](https://github.com/YunLeFun/todo/blob/main/docs/self-hosting.md)
- [OpenAPI 3.1.0 静态规范文件](https://github.com/YunLeFun/todo/blob/main/docs/openapi.json)
