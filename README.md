# 知间、纸间、制间与指间

- `index.html` 是根目录的开屏首页。
- `AI炒股/` 是金星主题的知间市场观察，包含持仓简报、来源复盘和账本工具。
- `AI读书/` 是地球主题的纸间读书与创作档案，保留自己的 Git 仓库。
- `AI影像/` 是火星主题的制间，支持从角色、剧情和漫画故事板接续到图文稿与短视频。

- `AI模拟/` 是木星主题的指间模拟交易决策档案，进入时选择 Billson 或冰美式，各自与 Codex 独立对弈，保存双方的决策、理由和待揭晓的密文。

### 指间用户数据

更新指间前先确认本轮对应的用户，双方的账本、决策和密钥不得混用。

| 用户 | 账本 | 决策记录 |
| --- | --- | --- |
| Billson | `AI模拟/ledger.json` | `AI模拟/rounds.json` |
| 冰美式 | `AI模拟/users/iced-americano/ledger.json` | `AI模拟/users/iced-americano/rounds.json` |

Billson 延续原来的本金和历史；冰美式与对应的 Codex 均以 ¥100,000 新本金开始。两个账本内部的 `human`、`codex` 只代表该档案内的参赛双方。新用户的规则从第一轮开始适用日内规则，不继承 Billson 的早期约定。身份选择仅用于页面切换和数据归属，并非登录认证；静态托管中的 JSON 本身不具有访问权限隔离。

在根目录执行以下命令，使用 Node.js 22.15 或更新版本。

```sh
npm ci
npm run build
node serve.mjs
```

打开 [本地首页](http://127.0.0.1:4178/)。纸间通过 HTTP 读取书架数据，四个空间的页面都可以从这一个地址访问。预览服务只监听本机，提供根首页和各空间的页面，并从本机私有账本读取知间简报。


Cloudflare Workers Builds 使用仓库根目录，构建命令为 `npm run build`，部署命令为 `npx wrangler deploy`。根目录的 `wrangler.jsonc` 将 `dist/` 声明为静态资产目录。

构建产物包含根首页、四个静态子站和知间的公开快照。三档简报归档后运行 `npm run publish:market`，将本机账本及跟踪清单导出为 `AI炒股/data/snapshot.json`，并把该文件推送至 GitHub `main`。Cloudflare 在下一次构建发布该版本。相同快照会跳过重复提交。

## 在另一台电脑继续

同步 GitHub 的 `main` 后，从仓库根目录打开 Codex。制间的项目技能在 [visual-draft-workspace](.agents/skills/visual-draft-workspace/SKILL.md)，当前状态和下一步在 [制间交接](AI影像/handoff.md)。草稿源文件按作品保存在 `AI影像/drafts/`，网页构建只读取 `AI影像/site/`。
