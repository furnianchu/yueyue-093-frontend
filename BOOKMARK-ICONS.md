# 收藏夹 / 书签里的那枚小图标

你要的是**浏览器收藏夹列表左边那个圆形图标**，不是进站后页头那张大头像。两件事：

| | 位置 | 谁在用 |
|---|---|---|
| 页头圆头像 | `public/avatar.jpg` | 只有打开 `/` 才看到 |
| **书签/标签图标** | `app/icon.png` + `app/apple-icon.png` | 收藏夹、标签页、加主屏、分享卡片 |

截图里那些蓝底圆图是 **QQ 浏览器自己套的圆形遮罩**，中间那小块才是站点给的图标。
所以**站点只要给正方形图，不用自己做圆**；自己做透明圆角反而会被浏览器再裁一次，出黑角。

## 为什么上一轮的 `app/icon.jpg` 不够稳

- JPEG + 原图多半非方形 → 缩到 16/32 会变形
- 没有 `apple-touch-icon` → 安卓/QQ 浏览器加书签时抓不到大图，容易回退成默认蓝底
- 原图好几 MB 的话，每个收藏条目都跟着重

## 落地

```sh
cd ~/site
```
```sh
unzip -o /storage/emulated/0/downloads/bookmark-icons.zip
```
```sh
sh scripts/make-bookmark-icons.sh
```
```sh
git add -A && git commit -m "feat: 收藏夹与标签站点图标" && git push
```

脚本用 ffmpeg 把原图**居中裁方**成两张 PNG：

- `app/icon.png` 256×256 → `<link rel="icon">`（标签 / 收藏夹小图）
- `app/apple-icon.png` 180×180 → `<link rel="apple-touch-icon">`（加主屏 / 书签大图）

这是 Next.js App Router 的**静态文件约定**：放对路径，框架自动往 `<head>` 注入，
不用改 `app/layout.tsx`、不用转 ico、不用装图像库。
脚本会先删掉上一轮那个 `app/icon.jpg`，避免两个 icon link 抢着被浏览器挑中。

> 最省事其实是：把那张 `Image_320934903768403.jpg` **直接发进对话**（像这次截图一样上传），
> 我这边裁好方图 + 压成多尺寸 ico/png，出一个解压即用的包，连 ffmpeg 都不用装。
> 这次上传的是收藏夹列表截图，不是原图，所以我没拿它裁 —— 胶囊里那张太糊，不能当图标源。

## 兜底（只在部署后没生效时）

静态约定没在 Cloudflare Workers / OpenNext 构建里实跑过。若部署后查看源码 `<head>`
没有出现 `rel="icon"` / `rel="apple-touch-icon"`，在 `app/layout.tsx` 的 `metadata` 里显式写：

```ts
export const metadata = {
  // ...原有字段保留
  icons: {
    icon: '/icon.png',
    apple: '/apple-icon.png',
  },
};
```

显式 `icons` 会覆盖文件约定；二选一即可，别两套同时指着不同 URL。
先 `grep -n "icons" app/layout.tsx` 看有没有已有配置把它盖了。

## 验收（有个坑）

1. 部署完浏览器打开站点 → 标签页出现新图。
2. 查看网页源码，搜 `rel="icon"`，应能看到两个 link。
3. **收藏夹旧图标缓存极顽固**：已经存过的书签可能还显示旧蓝底，删掉那条收藏重新加一次，
   或清一下浏览器缓存。不是没生效，是缓存没刷 🐢
4. 把 `app/icon.png` 临时改名推一次，标签应回退成默认图标，不白屏。

页头 `public/avatar.jpg` 与本包互不影响，留着也行、删了也行。
**ascii-full 仓库一个字节不碰。**
