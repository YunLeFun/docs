# SDK 概览

云乐坊公共 SDK 与命令行工具统一维护在 [YunLeFun/ylf](https://github.com/YunLeFun/ylf)（MIT 许可），面向已接入或准备适配的应用提供登录、会话、支持中心和推荐作品等基础组件。

::: info 接入边界
安装或引用公共 SDK 不会自动授予第一方应用登记、SSO、云币计费或上架权限。使用认证与账户接口前，仍需按[文档定位](/guide/what-is)与[账号与支付](/account/)完成应用登记与授权。
:::

## SDK 与文档入口

| 能力域 | 适用平台 / 包 | 文档与仓库入口 |
| --- | --- | --- |
| 统一登录 | `@yunlefun/auth`、`YunleAuth`、`fun.yunle:auth`、`Yunle.Auth` | [统一登录 SDK](/account/auth) |
| 跨站 SSO 与服务端会话 | `@yunlefun/sso`、`@yunlefun/server-session`、`@yunlefun/server-session-cloudbase` | [SSO 与登录](/account/sso) |
| 推荐作品目录 | `YunleSupportUI` · `SupportAppsSection`（iOS 16+ / macOS 13+） | [推荐作品接入与目录维护](/sdk/support/recommendations) |
| 原生支持中心容器 | `YunleSupportUI` · `SupportBrowser`（iOS 16+） | [原生支持中心接入](/sdk/support/native-support) |
| 支持反馈客户端与 CLI | `@yunlefun/support-client`、`ylf` | [`support-client`](https://github.com/YunLeFun/ylf/tree/main/packages/support-client) · [`ylf` CLI](https://github.com/YunLeFun/ylf/tree/main/packages/ylf) |

## 文档维护方式

- **单一来源**：SDK 实现指南与 Swift Package 源码、推荐目录 `recommendations.json` 一同维护在 [`YunLeFun/ylf`](https://github.com/YunLeFun/ylf/tree/main/docs/guide)。
- **构建期同步**：本站按清单固定 `ylf` 修订版本拉取白名单 Markdown，校验内容摘要并重写站内互链与仓库源码链接，不手工维护第二份副本。
- **直接编辑源文档**：在同步出的 SDK 指南页面底部点击「在 GitHub 编辑此页」，会直接跳转至 `YunLeFun/ylf` 对应的源文件编辑页。
