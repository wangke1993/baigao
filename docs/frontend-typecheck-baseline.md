# 前端 type-check 基线（vue-tsc 3 工具链）

> 2026-09-12 完成「vue-tsc 0.35.2 → 3.3.11 + typescript 4.7.4 → 5.9.3 + @vue/tsconfig 0.1.3 → 0.9.1」升级、配置层收口并实测冻结。**未改动任何业务代码**，只动依赖与 tsconfig。
> 适用命令：`cd code/frontend && yarn type-check`

## 一、工具链与命令（升级前 → 升级后）

| 项 | 升级前 | 升级后 |
|---|---|---|
| `vue-tsc` | 0.35.2（2022 Volar） | **3.3.11** |
| `typescript` | 4.7.4 | **5.9.3** |
| `@vue/tsconfig` | 0.1.3（`tsconfig.web.json`/`tsconfig.node.json`） | **0.9.1**（`tsconfig.dom.json`；`tsconfig.node.json` 已删除） |
| 命令 | `vue-tsc --noEmit -p tsconfig.vitest.json --composite false` | **`vue-tsc -b tsconfig.vitest.json`** |
| 增量 | 无 | 有（`node_modules/.tmp/*.tsbuildinfo`，被 `.gitignore` 的 `node_modules` 覆盖） |
| `paths` | `baseUrl: "."` + `"@/*": ["src/*"]` | 去 `baseUrl` + 相对写法 `"@/*": ["./src/*"]` |
| 模块解析 | `moduleResolution: node` | `bundler` + **`resolvePackageJsonExports: false`**（见 §四） |
| 产物 | — | 实测**不向 `src/` 写 `.js/.d.ts`** |

**Vue 版本未动（仍 3.2.37）**：`@vue/tsconfig@0.9.1` 官方要求 Vue ≥3.4，但本项目 133 文件实测**跑通且错误集合正常**，故不引入 Vue 升级风险。

**版本边界（实测）**：`typescript@7.0.2` 不可用（vue-tsc 3.3.11 启动即 `ERR_PACKAGE_PATH_NOT_EXPORTED`）；`6.0.3` 可用但需去掉 `baseUrl`。

## 二、实测数据（8 核 / 7.9GB，node 24.21.0，本机直跑；src 133 文件）

| 场景 | 耗时 | 进程树峰值 RSS |
|---|---|---|
| 冷跑（先 `rm -rf node_modules/.tmp`） | **8.7s** | **696 MB** |
| 热跑（无改动） | **5.4s** | 585 MB |

> 旧工具链未在本机重跑：同一套 0.35.2/TS4.7 工具链在窗帘通前端（399 文件）需 >6GB 堆且跑不完（6144 堆 89s OOM、RSS 6.2–6.35GB+swap），本机 7.9GB 内存下重跑有打崩宿主风险。

## 三、新错误基线（「零新增」以此为判据）

- **3 条 / 2 文件**（配置层收口**前**为 75 条 / 14 文件，见 §四）
- 全部为 `TS7053`：`src/views/menu/Index.vue`（2 条）、`src/views/role/components/EditRole.vue`（1 条）——「用 `any` 索引 `{1:string;2:string;3:string}`」的既有写法问题
- `src/api` 零错误

## 四、根因与配置层收口（**本次已落地**）

新基座把 `moduleResolution` 从 `node` 换成 `bundler` 后开始**尊重包的 `exports` 字段**，由此暴露一个连锁塌缩：

1. `pinia-plugin-persist@1.0.0` 的 `exports` **没有 `types` 条件**（`"types": "./dist"` 指向目录，bundler 解析下不采用）→ 声明文件 `dist/index.d.ts` 未被加载（TS7016）；
2. 该声明里对 pinia 的类型增强 `declare module 'pinia' { interface DefineStoreOptionsBase<S, Store> { persist?: PersistOptions } }` 因此失效；
3. store 定义里多出的 `persist` 属性成为"未知属性"（TS2353）→ **`defineStore({ id, state, actions, persist })` 的对象重载全部不可适用** → 调用结果退化为 `StoreDefinition<string, {}, {}, {}>`；
4. 消费端访问任何 state/action 都是 `TS2339`，actions 内 `this` 也只剩 actions（TS2339/TS2551）。

**修法（一行配置，写在 `tsconfig.app.json`）**：

```json
"resolvePackageJsonExports": false
```

即回到旧链路（`moduleResolution: node`）的解析行为，让 `"types": "./dist"` 目录回退生效——这正是 `@vue/tsconfig` README 记载的迁移期 workaround。

**实测效果**：错误 **75 → 3 条**，文件 **14 → 2 个**，耗时/内存不变（8.7s / 698MB）。同类问题在同源项目（窗帘通、520）均已复现并同一行修掉。

> 次级观察（供参考，不是根因）：单独把 `defineStore({ id, … })` 改成 `defineStore('id', { … })`（两参重载）也能让本文件错误 20 → 2、总数 75 → 47，但**不解决 TS7016/TS2353**，属绕过而非修复；根因解法仍是上面那行。

## 五、待跟进（不在本次范围）

1. **3 条 `TS7053`**：`menu/Index.vue`、`role/components/EditRole.vue` 用 `any` 索引固定键对象；补类型或改索引签名即可。
2. **长期解**：`pinia-plugin-persist@1.0.0` 已无维护、`exports` 缺 `types` 条件；建议后续升级 / 打补丁（补 `exports.types`）或换维护中的 fork，然后即可移除 `resolvePackageJsonExports: false` 这行兜底。
3. `element-plus/global` 全局模板类型仍未启用（旧配置写在 solution 根上、对 referenced project 从未生效）。
4. 可选：`typescript@6.0.3` 落地（去 `baseUrl` 后可用）。

## 六、后端（本次仅测量，无升级动作）

后端已是 `typescript@5.9.3` + NestJS 11.2.1，无需升级。纯类型检查命令与实测：

```bash
cd code/backend && npx tsc --noEmit -p tsconfig.json
```

| 项目 | 耗时 | 峰值 RSS | 错误 |
|---|---|---|---|
| 柏高后端 | **5.8s** | 503 MB | **0** |
| （对照）520 后端 | 25.4s | 957 MB | 0 |

## 七、回滚

```bash
cd code/frontend
yarn add -D vue-tsc@0.35.2 typescript@4.7.2 @vue/tsconfig@0.1.3
git checkout HEAD~1 -- tsconfig.app.json tsconfig.vitest.json tsconfig.config.json package.json yarn.lock
```

## 附录：新基线 2 个出错文件

- `src/views/menu/Index.vue`
- `src/views/role/components/EditRole.vue`
