# 主模型图路由（core-image-routing）

主模型能不能看图，按模型记住结论：能看就原图直连；被上游拒绝过才降级成文字描述。
接口预留 `services.pluginService(name)`，描述器优先用视觉插件（本机视觉模型），渠道兜底。

> 上游与依赖 ｜ 上游 WhaleLife 主库：https://github.com/iinukami/whalelife （core 在主库仓库内）
## 文件

| 文件 | 装到 | 作用 |
|---|---|---|
| `core-session.ts` | `core\session.ts` | 能力记忆 `imageCapability`（provider\|model → yes/no，换模型自动重探）；`toolPictures` 工具图降级；`pictureDescription` 优先级：视觉插件 describeImages → 渠道 describeImages；已知 no 时发请求前就降级（省掉必然失败的 400） |
| `core-index.ts` | `core\index.ts` | `services.pluginService(name)`：核心按名字取其它插件公开的服务（访问器，运行时再查，不快照） |
| `core-model-http.ts` | `core\model-http.ts` | 硅基流动错误体识别（顶层 code/message）；`ModelImageInputUnsupportedError` 分类 |
| `gallery-index.ts` | `plugins\gallery\src\index.ts` | 图库服务 `readOffer`（媒体引用按会话校验取原图）——视觉侧互认的基础 |
| `originals\` / `diffs\` | 本仓库 | core-model-http / core-session 的官方原版 + diff（插件升级后对照移植） |

## 判定逻辑

```
请求带图 → 该 provider|model 没被拒过 → 原图直连
  ├ 成功 → 记 yes（以后都直连）
  └ 上游报"不支持图片输入" → 记 no → 本轮改用文字描述重试
已知 no → 发请求前就先描述（不再多一次 400）
描述器：视觉插件 describeImages（本机视觉模型）→ 渠道 describeImages（QQ）→ 报错
```

接多模态模型时零改动：模型 id 变了 key 就变，自动重新按"直接看图"探测。

## 怎么装

覆盖 4 个文件后**重启 WhaleLife**（core 只在重启生效）；`gallery-index.ts` 装完重载 gallery。
配套：[vision-plugin]（describeImages / 互认）、[studio-image]（gallery readOffer）。

## License

MIT
