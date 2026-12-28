# 雾绘 MistDraw

[在线创作](https://mist.rxcdjg.cn/) · [试用纸稿](https://mist.rxcdjg.cn/?demo=trace) · [伞下小雨](https://mist.rxcdjg.cn/?demo=umbrella) · [English](docs/README.en.md)

把照片、手绘和文字变成雾窗上的指尖擦痕。拖动图案经过街灯时，笔画里透出的光也会跟着变。

![雾绘编辑器中的黄昏街道和小猫涂鸦](docs/screenshots/editor.png)

## 从一张纸稿开始

1. 打开[雨伞小猫纸稿](https://mist.rxcdjg.cn/?demo=trace)，切换「原图」「线稿」「雾窗」，观察纸纹和阴影的变化。
2. 用「选取主体」圈出要保留的部分。应用后拖动图案，用四角缩放，再添加预设、手绘或文字。
3. 切换窗外背景，也可以上传自己的图片。调整模糊、雾气和水滴，打开雨点拍打或呼气起雾。
4. 导出 PNG，或在浏览器支持时导出动画。想保留各个图层，选择「作品文件 → 保存可编辑作品」。

照片在浏览器内处理。自动推荐根据局部明暗和笔画特征判断，复杂背景可能需要手动圈选。清除浏览器数据会影响本机草稿，请另存重要的 `.mistdraw` 文件。

## 本地运行

在仓库根目录执行以下命令，然后打开 <http://localhost:8080/>。只需 Python 3，无需安装前端依赖。

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

## 代码导航

| 目录 | 职责 |
| --- | --- |
| [src/core](src/core) | 应用入口、玻璃纹理、背景渲染 |
| [src/photo](src/photo) | 照片导入、选区、线稿提取 |
| [src/editor](src/editor) | 图层、手绘、文字和取景 |
| [src/motion](src/motion) | 雨雾、擦拭、声音与预览 |
| [src/io](src/io) | 作品读写、草稿、示例与媒体导出 |

入口为 [index.html](index.html)，经典脚本按页面中的顺序加载。开发使用 `main`，部署文件单独维护在 [esa-pages](https://github.com/WirepullerDX/MistDraw/tree/esa-pages)。

[部署与发布](docs/deploy.md) · [更新记录](CHANGELOG.md)
