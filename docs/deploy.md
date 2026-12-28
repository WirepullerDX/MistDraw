# 发布指南

开发和预览使用 `main`。在 ESA Pages 中选择生产分支 `esa-pages`，项目根目录保持默认。该分支的 `esa.jsonc` 指向 `./public`，安装命令与构建命令留空。

## 自动发布

推送到 `main` 时，若变更涉及首页、样式、`assets/`、`src/`、发布脚本或工作流本身，[Publish MistDraw](https://github.com/WirepullerDX/MistDraw/actions/workflows/publish.yml) 会运行。仅修改说明文档时跳过。也可以在 Actions 页选择该工作流，从 `main` 手动运行。

工作流用 GitHub 内置令牌写入 `esa-pages`，无需保存云服务密钥。若部署分支产生新提交，ESA Pages 可通过已配置的 GitHub 集成接收发布。Actions 成功表示同步步骤完成，实际部署情况请查看 ESA 控制台。

## 本地手动发布

从最新且工作区干净的 `main` 执行以下命令。需要 Git、Bash、Python 3、tar 和远端仓库的相应权限。

```sh
# 仅查看发布差异
bash scripts/publish.sh

# 将变化提交至 esa-pages
bash scripts/publish.sh --push
```

脚本在临时工作树中重新生成 `public/`，保留部署分支的其他文件。为兼容已缓存的首页，网页脚本仍按原文件名发布到站点根目录。新增脚本时请使用唯一文件名，并在首页按加载顺序引用。没有差异时跳过提交。

不要把整个开发分支合并到部署分支。对 `public/` 的手工修改会在下次发布时被替换。两个分支均公开，请勿存放凭据。

## 验证和回退

在 ESA 部署记录里确认发布版本，打开首页、`/?demo=trace` 和 `/?demo=umbrella`。检查导出和移动图层，必要时刷新同名资源的缓存。若需要回退，在 `main` 撤销对应的应用改动，再重新发布。
