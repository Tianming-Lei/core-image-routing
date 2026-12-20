# 主模型图片路由

## 2026.12.20.2 更新与卸载

安装后请保留本目录和鲸鱼 backups 下的安装记录。双击本包的 **卸载补丁.bat**，按编号选择匹配的安装记录，输入大写 YES 确认。自定义目录使用 PowerShell 运行 `.\remove-module.ps1 -Root '鲸鱼目录' -ComfyRoot 'ComfyUI目录'`。先关闭对应程序和守护任务，保留脚本供校验。多个包共享文件时按安装的逆序恢复。恢复前会再次备份，发现未知修改即停止。合集按整次安装还原。没有安装记录时不能自动还原手工覆盖的文件。

新增主干心跳超时复核和 recover 动作，仅恢复仍处于失败状态且启用的插件。自动巡检需配套 whalelife-monitor。此项改动需重启鲸鱼。


每回合尝试主模型，拒图后当轮降级。工具图交给视觉插件，图片描述分批处理，保留取消信号。图库临时查看不新增素材。安装后重启核心，配套更新 vision-plugin 和 studio-image。可在鲸鱼根目录执行 node --test tests/channel-image-session.test.ts。diffs 对应 originals 中的历史基线。

## 安装与恢复

2026.12.20 社区修改版，源自 [WhaleLife](https://github.com/iinukami/whalelife)。请保留许可与来源说明。对照版本为 core 0.1.16、gallery 0.1.4、vision 0.5.0、QQ 0.26.0、群聊 0.6.10、Studio 0.2.26。其他版本先手工合并。旧版本可在 before-20261220 标签查看。

下载本仓库 main 或 zip 分支内的模块压缩包，完整解压。在目录中打开 Windows PowerShell。先预检，再停止受影响的程序并应用。默认目录为 D:\whalelife 和 D:\ComfyUI。可用 -Root 和 -ComfyRoot 指定目标，启动器内置路径需另行核对。

```powershell
.\apply.ps1 -DryRun
.\apply.ps1
.\verify.ps1
```

manifest.json 列出源文件、安装位置和已知版本哈希。发现未知版本会停止，不要绕过检查。脚本会备份改动文件到鲸鱼根目录下的 backups 并输出路径。需要回滚时先停止相关程序，再运行 .\apply.ps1 -Restore '对应备份目录'。多模块按安装逆序恢复。校验只能检查一致性，不能证明文件来源。安装后重新启动对应进程。

## 对应文件

| 仓库文件 | 安装位置 |
|---|---|
| core-index.ts | core/index.ts |
| core-model-http.ts | core/model-http.ts |
| core-session.ts | core/session.ts |
| gallery-index.ts | plugins/gallery/src/index.ts |
| channel-image-session.test.ts | tests/channel-image-session.test.ts |
| plugin-process.ts | core/plugin-process.ts |
| runtime.ts | core/runtime.ts |
