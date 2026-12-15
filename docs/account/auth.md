# 统一登录 SDK

已在[云乐坊认证中心](https://auth.yunle.fun/v1/auth/clients)登记的第一方 Web、iOS、macOS 和 Android 应用，可用 OAuth 2.0 授权码和 PKCE（S256）登录。同一用户可以复用浏览器里的登录状态，每个应用单独获得授权。各公共 SDK 汇总见 [SDK 概览](/sdk/)。

如果应用已使用 `@yunlefun/sso` 的 `identity:bootstrap` 或宿主 JSAPI 授权，请按 [SSO 接入指南](/account/sso)处理。两套流程的授权码和回调不能混用。

## 选择 SDK

| 平台 | SDK 与版本 | 登录与回调 |
| --- | --- | --- |
| Web | [`@yunlefun/auth` 0.2.0](https://github.com/YunLeFun/ylf/tree/8a49a7db764832b4c5eba61445d12444602e6ba7/packages/auth) | 从 `@yunlefun/auth/session` 导入 `createBrowserAuthClient`。调用 `login()`，在原标签页的回调路由调用一次 `completeCallback()` |
| iOS / macOS | [SwiftPM · ylf 0.5.0](https://github.com/YunLeFun/ylf/tree/v0.5.0/packages/apple-auth) | `YunleAuth` 管理会话，`YunleAuthBrowser` 打开系统认证窗口，可选 `YunleAccountUI` 展示资料 |
| Android | [`fun.yunle:auth:0.2.0`](https://github.com/YunLeFun/ylf/tree/android-auth-v0.2.0/packages/android-auth) | 用 `YunleAuthBrowser.launch` 发起登录，在 `onCreate` 和 `onNewIntent` 中用 `extractCallbackUri` 提取回调 |

## 登记与配置

- 按**平台和环境**核对 `client_id`、完整 `redirect_uri` 和允许的权限。Web 还需登记 HTTPS Origin。原生包不嵌入客户端密钥。
- 生产环境的 **`issuer`** 为 [`https://auth.yunle.fun/api/auth`](https://auth.yunle.fun/api/auth/.well-known/openid-configuration)。授权、换票和刷新使用相同的 [`resource`](https://www.rfc-editor.org/rfc/rfc8707.html)。平台 API 使用 `https://api.yunle.fun`，[云待办同步](/apps/todo)使用 `https://todo-api.yunle.fun`。
- 按需申请**权限**。登录用 `openid`，读取昵称和头像加 `profile`。上述原生 SDK 持久登录需要 `offline_access`。
- 云文件单独授权，绑定前核对账号一致。业务服务校验令牌签名、有效期、签发者、受众、客户端和权限，另行判断[会员权益](/account/payment)。

## 原生客户端接入

1. 各窗口共用一个 `YunleAuthClient`，启动时调用 `initialize()`。按环境、客户端和资源隔离存储，Apple 使用钥匙串，Android 使用 Keystore 保护凭据。
2. 用户点击登录后调用 `beginSignIn()`，把请求交给[系统浏览器](https://www.rfc-editor.org/rfc/rfc8252.html)。将完整回调与本次尝试的 ID 交给 `completeCallback`，由 SDK 校验地址、`state` 和 `iss`。取消时调用 `cancelSignIn`。
3. 切换账号时使用 Swift 的 `.switchAccount` 或 Kotlin 的 `AuthSignInMode.SwitchAccount`，成功后再切换数据分区。退出本机调用 `signOut()` 并检查返回值。浏览器和其他设备的登录状态独立管理。

### 登录后仍停在浏览器？

先核对回调的域名、端口和路径。同一域名下的 Web、原生和文件回调也要分开。回调页避免加载统计脚本，日志中移除查询参数和令牌。

- **Apple** 的 HTTPS 回调要求 iOS 17.4 或 macOS 14.4 及以上。检查签名包里的 `webcredentials:<域名>` 和站点 `/.well-known/apple-app-site-association` 中的应用标识，见 [Associated Domains](https://developer.apple.com/documentation/xcode/supporting-associated-domains)。
- **Android** 检查 `android:autoVerify`、`/.well-known/assetlinks.json` 中的包名和发布签名指纹，见 [App Links 验证](https://developer.android.com/training/app-links/verify-android-applinks)。

各端协议用例见 [auth-conformance](https://github.com/YunLeFun/ylf/tree/main/packages/auth-conformance)。上线前用实际签名包验证登录、取消、重启恢复、切号和离线退出。
