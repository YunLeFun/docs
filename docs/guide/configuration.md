# 文档维护

本站基于 VitePress，使用云乐坊共享主题。文档源码和贡献入口见 [YunLeFun/docs](https://github.com/YunLeFun/docs)。

## 本地开发

使用 Node.js 24（见仓库根目录 `.node-version`）和 `package.json` 中指定的 pnpm 版本。首次开发先安装依赖：

```bash
pnpm install --frozen-lockfile
pnpm docs:dev
```

## 质量检查

```bash
pnpm check
```

`pnpm check` 与 CI 一致，依次执行 ESLint、TypeScript 类型检查和 VitePress 构建。CI 使用 Ubuntu 24.04、Node.js 24 和锁文件中的依赖，不需要部署密钥。

贡献流程见仓库根目录的 `CONTRIBUTING.md`。

## 内容约定

- 对照实际实现或已发布 SDK 核对参数与示例，区分已实现能力和当前开放范围。
- 不写密钥、部署账号、内部管理操作或未确定的开放日期，示例使用占位值。
- 通用工具安装说明链接到官方文档，避免维护重复副本；[CloudBase 工具入口](/guide/cloudbase-codebuddy)保留供参考。
- 修改页面地址时保留兼容入口或配置重定向，并更新导航与页内链接。

## 目录约定

| 目录 | 内容 |
| --- | --- |
| `guide/` | 开放范围、快速开始、常见问题和维护说明 |
| `app/` | 应用提交、审核、个人工坊、目录接口与 JSAPI |
| `apps/` | 具体应用的使用说明与跨端同步协议 |
| `account/` | 账号、支付、云币、会员和 SSO |
| `sdk/` | SDK 概览与从 `YunLeFun/ylf` 自动同步的 SDK 指南 |

## 外部 SDK 文档同步

SDK 指南（如 `YunleSupportUI` 相关接入文档）的唯一源文件维护在 [YunLeFun/ylf](https://github.com/YunLeFun/ylf/tree/main/docs/guide)，不在本仓库手工维护第二份副本。

- 同步清单：`docs/.vitepress/data/sdk-sources.json` 记录上游仓库、固定 `revision`、文档路径映射与 SHA-256 校验值。
- 本地构建与预览：`pnpm docs:dev` 与 `pnpm docs:build` 会先执行 `pnpm sync:sdk`，按固定修订拉取白名单 Markdown 并缓存至 `docs/.vitepress/cache/sdk-sources/`，同时重写相对链接与「在 GitHub 编辑此页」地址。
- 生成产物：`docs/sdk/support/*.md` 由脚本自动生成并被 `.gitignore` 忽略，不要手工编辑或直接提交。
- 更新同步版本：`pnpm sync:sdk:update` 会解析 `ylf` 最新提交并校验摘要，仅在白名单文档内容实际变化时更新清单；脚本测试通过 `pnpm test:scripts` 运行。
- 自动同步与失败回退：`YunLeFun/ylf` 更新 `docs/guide/**` 时通过 `repository_dispatch` 触发本仓库 `sync-sdk-docs` 工作流（另有每日定时任务兜底）。同步前会执行完整 `pnpm check`，构建或死链校验失败时直接中止，不覆盖已发布站点。

## 配置位置

- VitePress 配置：`docs/.vitepress/config/index.ts`
- 主题扩展：`docs/.vitepress/theme/`
- 静态资源：`docs/public/`
