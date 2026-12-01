#!/bin/sh
# 生成「浏览器收藏夹 / 书签 / 标签页」用的正方形站点图标
# 依赖 ffmpeg；Termux 没装就先: pkg install ffmpeg
set -eu
SRC="${1:-/storage/emulated/0/Pictures/QQ/Image_320934903768403.jpg}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
[ -f "$SRC" ] || { echo "找不到原图: $SRC"; echo "可把路径当参数传进来: sh scripts/make-bookmark-icons.sh /你的/图.jpg"; exit 1; }
command -v ffmpeg >/dev/null || { echo "缺 ffmpeg，先跑: pkg install ffmpeg"; exit 1; }
mkdir -p app public
# 上一轮那个非方形 jpg 会和新的 png 抢 <link rel=icon>，先清掉
rm -f app/icon.jpg app/icon.jpeg app/apple-icon.jpg
# 先放大铺满再居中裁方：原图不论横竖，主体都不被压扁
ffmpeg -loglevel error -y -i "$SRC" \
  -vf "scale=256:256:force_original_aspect_ratio=increase,crop=256:256" \
  -frames:v 1 app/icon.png
ffmpeg -loglevel error -y -i "$SRC" \
  -vf "scale=180:180:force_original_aspect_ratio=increase,crop=180:180" \
  -frames:v 1 app/apple-icon.png
echo "OK -> app/icon.png (256)  app/apple-icon.png (180)"
echo "页头那张 public/avatar.jpg 不受影响，可留可删"
