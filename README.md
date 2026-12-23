<p align="center"><img src="ZhihuPlus-Check/icon128.png" width="80" alt=""></p>

# 知乎+ · 沉浸阅读

让正文回到屏幕中央。知乎+ 是面向知乎桌面网页版的独立第三方浏览器扩展，保留站点原有链接、评论与互动方式。

[下载安装包](https://github.com/care814/ZhihuPlus/releases/latest) · [隐私说明](PRIVACY.md) · [反馈问题](https://github.com/care814/ZhihuPlus/issues)

![推荐页中，专栏文章在悬停时显示折角，标题前标明了内容类型和付费线索](docs/images/feed.png)

## 从推荐到长文

- **浏览推荐**　区分回答和专栏。已有明确盐选来源时显示「盐选」，仅有付费线索时显示「可能需付费」。未提示的帖子也可能需要付费，扩展不会解锁受限内容。
- **整理导航**　将不常用的入口收进「更多服务」。点右边缘的短线可打开侧栏，宽屏下可用图钉固定。
- **浏览搜索结果**　分类、筛选与结果居中对齐，回答和专栏显示类型标签。窄屏可以横向滚动分类，点右边缘的短线查看热搜。
- **展开阅读**　在支持的列表中点击标题或「阅读全文」就地阅读。长文旁显示阅读进度，点「收起」回到原来的位置。
- **查看评论**　支持的评论区先显示三条，再按需展开。编辑、排序和发送由知乎处理。收起有草稿的评论会尽量保留输入框，刷新或离开页面可能丢失草稿。
- **反馈推荐**　首页折角有 8 秒撤销期。倒计时结束后会尝试提交该帖的「不喜欢该内容」，可能影响后续推荐。专栏列表的「本页隐藏」只在本地生效，可随时恢复。三点菜单中的原生操作不经过折角倒计时。

![长文的阅读宽度、段落间距与右侧进度条](docs/images/reading.png)

两张截图均由扩展脚本在本地示例页面上渲染，使用虚构内容。实际界面会随知乎页面、账号和浏览器宽度变化。

## 安装

1. 从 [Releases](https://github.com/care814/ZhihuPlus/releases/latest) 下载随版本发布的扩展 ZIP，解压到固定目录。
2. 在 Chrome 打开 `chrome://extensions`，在 Edge 打开 `edge://extensions`。启用开发者模式，选择「加载已解压的扩展程序」。
3. 选择直接包含 `manifest.json` 的文件夹。如果使用仓库源码，请选 `ZhihuPlus-Check`。
4. 打开或刷新[知乎首页](https://www.zhihu.com/)。点工具栏图标可查看当前页面状态。

手动更新时，用新包替换原目录内容，在扩展管理页点重新加载，再刷新知乎标签页。避免同时启用多个版本。

## 开发与验证

扩展使用 Manifest V3，没有打包编译步骤。直接加载 `ZhihuPlus-Check` 即可开发。发布时只压缩该目录内的扩展文件。

使用 Node.js 和 Playwright 运行本地回归。可用 `TEST_BROWSER` 指定浏览器可执行文件，或用 `PLAYWRIGHT_PATH` 指定已有模块。示例测试使用隔离、断网的浏览器上下文。

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/check-feed.cjs
node tests/check-auto.cjs
node tests/check-session.cjs
node tests/check-controls.cjs
node tests/check-routes.cjs
node tests/check-search.cjs
node tests/check-columns.cjs
node tests/check-performance.cjs
node tests/check-labels.cjs
```

如遇问题，请提供扩展版本、浏览器版本、页面类型和复现步骤。公开截图前请遮盖账号、消息和个人信息。

本项目与知乎官方无隶属关系。项目代码采用 [MIT 许可证](LICENSE)。
