# 窗帘通 · 多端应用

基于 **uni-app x（蒸汽模式）+ Vue 3 组合式 API + TypeScript** 的统一客户端，一套代码编译到：

- Web / H5
- 微信小程序
- Android
- iOS
- HarmonyOS NEXT（鸿蒙原生）

> 由旧版 `code/wechat`（uni-app 2 + Vue2 + uView 1.x）迁移而来；旧版本保存在 git tag `wechat-vue2-final`。

## 环境要求

| 项目 | 要求 |
| --- | --- |
| HBuilderX | **5.31+**（uvue 中 `script lang="ts"` 需要；建议最新 5.3.x） |
| Android | 6.0+（蒸汽模式） |
| iOS | 15.0+（蒸汽模式） |
| HarmonyOS | 6.0 / API 20+（蒸汽模式） |
| Node.js | 仅 `npm run typecheck` 需要（Node 18+） |

HBuilderX 是唯一构建入口（uni-app x 不使用 `src/` 或 vue-cli）。首次打开：HBuilderX → 文件 → 导入 → 选择本目录。

## 目录结构

```
app/
├── manifest.json          # uni-app-x 节点 + 蒸汽模式 + TS 默认脚本
├── pages.json             # 路由 / 原生 tabBar / 全局样式
├── main.ts                # Vue 入口
├── App.uvue               # 应用生命周期 + 全局样式
├── pages/                 # 页面（.uvue）
│   ├── home/              # 首页
│   ├── order/             # 订单（占位）
│   ├── profile/           # 我的
│   ├── login/             # 登录（小程序微信登录 / 其他端扫码登录）
│   ├── wallet/            # 钱包明细 / 提现 / 提现记录
│   ├── article/           # 图文详情
│   ├── agreement/         # 用户协议 / 隐私政策
│   └── scan/              # 扫码场景落地页
├── components/            # AppEmpty / AppTabs / LegalView
├── composables/           # useAuth / usePaging
├── core/                  # env / http / storage / jwt / format
├── api/                   # auth / member / wallet / article / config
├── store/                 # user（token + 会员信息）
├── content/               # 协议静态内容
├── static/                # 只保留实际用到的资源
├── types/                 # models / uni / vue / uvue 类型声明
├── tsconfig.json
└── package.json           # 仅 typecheck 工具链，无运行时依赖
```

## 配置

### 接口地址

只改 `core/env.ts`：

```ts
const DEV_API = 'http://localhost:3001'
const PROD_API = 'https://clt.kmolrobot.cn/api'
```

`process.env.NODE_ENV === 'development'` 时走 DEV_API，否则走 PROD_API。

### 小程序 AppID

`manifest.json` → `mp-weixin.appid` 当前为空，需填入你方小程序 AppID 后再上传/真机调试。DCloud AppID 同理（`appid` 字段）。

## 登录策略

| 平台 | 方式 |
| --- | --- |
| 微信小程序 | 微信静默登录（`uni.login` → `loginRegistration`），可补充头像/昵称、绑定手机号 |
| Web / Android / iOS / 鸿蒙 | 展示微信小程序太阳码，由已登录的小程序扫码授权（`createLoginQRUrl` → `QRAuthorize` → `checkLoginQr` 轮询） |

> 手机内 H5（公众号网页）无法自己扫自己的码；公众号 OAuth 登录、手机号 + 短信登录属于后续接入项，接口层已留好 `api/auth.ts` 扩展点。

## 常用命令

```bash
npm install          # 仅安装 typecheck 工具链
npm run typecheck    # tsc --noEmit（只检查 .ts；.uvue 由 HBuilderX 编译）
```

运行 / 发行：HBuilderX 顶部「运行」或「发行」菜单选择目标平台。微信小程序产物在 `unpackage/dist/dev|build/mp-weixin`。

## 相对旧版的清理

已删除：

- uView 1.x（Vue2 选项式，uni-app x 无法编译）
- 全部 uni_modules：z-paging、uni-popup、uni-icons、uni-scss、uni-transition、uni-dateformat、uni-pagination、lsj-upload
- 内嵌插件：uni-data-picker、uni-datetime-picker、lime-signature
- 12 个未引用组件：AutoForm / AutoFormPopup / Call / Copy / Countdown / Evaluate / MiniQR / Signature / SimpleTime / WxMPfollow / pay / PayPopup
- Vuex、socket.io、flyio、core-js、utf8、base64-arraybuffer
- 53 个生成的 API 文件（收敛为 5 个领域模块）
- 自定义 tabBar（改为原生 tabBar）、充值页（下单函数为空）、deploy / upload-code / babel / postcss / jsconfig

运行时依赖：**0**。

## 后续待接

1. 公众号 OAuth / 手机号短信登录（后端需新增会员登录接口）
2. 首页、订单页业务；充值 / 支付（接支付后端后再加）
3. App 图标、启动图、签名证书、鸿蒙签名配置
4. 如需支付、推送、地图等原生能力，按 uni-app x 的 uts 插件方式引入

## 验证状态（2026-11-29）

- `npm run typecheck`（tsc --noEmit）：通过
- H5 构建：通过（HBuilderX 5.34 编译器，11 个页面；`web` / `h5` 路由均为 hash）
- 微信小程序构建：通过（`app.json` 11 个页面；产物不含 uView / uni_modules）
- 浏览器渲染核对：首页、登录、我的、钱包明细、提现、提现记录、用户协议
- App / 鸿蒙：需在 HBuilderX + 对应原生工具链构建（本机为 arm64，HBuilderX Linux 仅提供 x64 包，未做真机编译）

> H5 路由使用 hash 模式，静态托管无需额外 rewrite；如改用 history 模式，需要 nginx 回退到 `index.html`。
