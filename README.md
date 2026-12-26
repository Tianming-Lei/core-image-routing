# 主模型图片路由

## 2026.12.27.1 按需重看图库和 QQ 图片

- 查看已收藏图片时可先用 `gallery_list` 或 `gallery_search` 取编号。`gallery_view` 的 `id` 接受完整编号或唯一的前 8 至 16 位。短编号匹配多张时拒绝打开。查看动作不会发送、收藏或改写旧描述。
- 重看聊天原图时传本会话完整的 `mediaRef`，通常自收到起有效 24 小时。引用失效后，已经收藏的图片仍可按图库编号查看。关闭原图权限或归档后不能靠短编号绕过限制。
- 启用原图查看并选用下方指定的硅基流动 Qwen3.5-4B 配置时，每次主动查看会向云端发送这张图片的采样画面与固定问题，主模型收到本次观察文字。仅在允许上传时启用。云端临时故障可回退至已配置的本机 4B。其他识图配置保留原有临时画面方式。
- `focus` 可选外观 `appearance`、运动 `motion`、文字 `text` 或布局 `layout`。动图最多取 5 帧，含首尾。透明度与简单色块的位置可在本机核对，未采样的动作和复杂运动仍可能看漏。
- 可在已安装依赖的 WhaleLife 根目录运行 `node <解压目录>/test-gallery.mjs`。测试使用临时图库和模拟的模型响应。

## 2026.12.26.5 识图修复

图库查看支持当前会话尚未过期的临时图片引用。仍检查会话归属、原图访问权限和参数冲突。

云端出现临时故障时，本机 4B 可以使用剩余等待时间，缓解模型冷启动超时。

## 2026.12.26.4 云端识图与本地接管

**安装只更新代码。** 已有主模型、本地识图和账号设置保持原样。云端模式会把所选图片、视频采样帧及问题发送给硅基流动。若另行启用看屏，截图也会发送。仅处理允许上传的内容，使用前请核对[官方价格](https://www.siliconflow.cn/pricing)。补丁不查询实时价格。

### 配置自动接管

在鲸鱼的模型服务中配置并启用以下两条 OpenAI 兼容连接，类型为 chat 或 custom，不使用代理。下表第一列是需要精确匹配的模型 ID，显示名可自定。密钥只填在云端服务设置中。不要覆盖已有的其他模型。

| 模型 ID | 模型 | 服务地址 |
|---|---|---|
| `model_sf_qwen35vl4b` | `Qwen/Qwen3.5-4B` | https://api.siliconflow.cn/v1 |
| `model_qwen35vl4b` | `qwen3.5:4b` | http://127.0.0.1:11434/v1 |

云端模型参数建议设为 `{"enable_thinking":false,"temperature":0}`。本机先启动 Ollama 并确认已安装支持视觉的 `qwen3.5:4b`。本地服务也可配置为 localhost 的同一端口。其他模型 ID 保留原有调用方式，不触发自动接管。

- 图库 0.1.4 在设置中手动选择上表的云端识图模型并保存。自动描述与向量检索分别设置。本补丁不会重新处理旧图或变更向量配置。

单图云端请求最多等待 150 秒。超时、限流、部分服务端错误或临时断连时才尝试本机一次，本地最多 100 秒，云端与本地合计最多 230 秒，包含显存互斥排队时间。本地请求不携带云端密钥，模型空闲保留 12 秒。取消、鉴权失败或参数错误不会触发接管。多图和上层任务还受各自总时限约束。

在解压目录使用 Node.js 24 运行 `node --test test-vision-fallback.mjs` 可离线验证切换策略，无需账号、外网或本机模型。本次验证使用 WhaleLife 0.1.16。请按下方说明安装，重载相关插件后生效。

## 2026.12.26.3 识图与媒体维护

图库 0.1.4 的 gallery_view 对图库 ID 和临时 mediaRef 都按时间顺序提供最多四帧 PNG 预览，保留原始文件、会话隔离和原图权限。超过工具单图大小限制的静态图片也会生成缩小预览。

在「图库 → 设置」点击「选用视听理解的本地模型」，核对模型后保存。再到「导入与预处理 → 检查并修复索引」，确认待处理数量和模型后提交。跳过已归档及已有有效索引的图片，保留已有描述。缺少描述的图片交给所选识图服务，检索文本交给现有向量服务。使用云端向量服务会发送文本并可能产生费用。识图模型与向量模型各自独立。

适配安装了图库及其依赖的 WhaleLife。可在鲸鱼源码根目录用 Node.js 24 运行 node 补丁目录/test-gallery.mjs。测试使用隔离图库和合成数据。

安装不会写入账号、模型 ID、收藏夹 ID 或图库数据。修改前备份本地配置。QQ 文字包与 B 站卡片包共享 QQ 主文件，按安装顺序反向卸载。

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
| gallery-page.js | plugins/gallery/src/page.js |
| gpu-lease.ts | plugins/gallery/src/gpu-lease.ts |
| models.ts | plugins/gallery/src/models.ts |
| network.ts | plugins/gallery/src/network.ts |
| vision-fallback.ts | plugins/gallery/src/vision-fallback.ts |
