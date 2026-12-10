# 知间与纸间

- `index.html` 是根目录的开屏首页。
- `AI炒股/` 是知间市场观察，包含持仓简报、来源复盘和账本工具。
- `AI读书/` 是纸间读书与创作档案，保留自己的 Git 仓库。

在根目录执行以下命令，使用 Node.js 22.15 或更新版本。

```sh
npm ci
npm run build
node serve.mjs
```

打开 [本地首页](http://127.0.0.1:4178/)。纸间通过 HTTP 读取书架数据，两个项目的页面都可以从这一个地址访问。预览服务只监听本机，提供根首页和两个项目的构建产物，并从本机私有账本读取知间简报。


Cloudflare Workers Builds 使用仓库根目录，构建命令为 `npm run build`，部署命令为 `npx wrangler deploy`。根目录的 `wrangler.jsonc` 将 `dist/` 声明为静态资产目录。

构建产物包含根首页、两个静态子站和知间的公开快照。三档简报归档后运行 `npm run publish:market`，将本机账本及跟踪清单导出为 `AI炒股/data/snapshot.json`，并把该文件推送至 GitHub `main`。Cloudflare 在下一次构建发布该版本。相同快照会跳过重复提交。
