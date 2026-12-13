# 素材清单与使用规范

## 已交付

| 资源 | 路径 | 数量/说明 |
|---|---|---|
| Logo | assets/logo/logo.png, logo.webp | 主Logo高清PNG及压缩WebP |
| 网站图标 | assets/logo/icon.png, favicon.ico | 多尺寸ICO |
| 动物卡牌 | assets/cards/animals/ | 48个256×256透明WebP，与题库严格一一对应 |
| 玩家头像 | assets/avatars/ | 8个256×256透明WebP，简化原创矢量 |
| UI图标 | assets/ui/ | 卡背、问号身份、皇冠、是/否/不确定、爆炸、app icon 共8个SVG |
| 音效 | assets/audio/ | click、flip、turn、correct、wrong、round-end 共6个合成短MP3，可选 |
| 原稿 | assets/source/generated/, assets/source/vectors/ | 生成的8张单动物与16动物图集、矢量SVG原稿 |
| 素材清单 | data/animals.json, data/asset-manifest.json | 题库与素材状态 |
| 预览 | references/animal-assets-preview.png, avatar-assets-preview.png | 核查图片，不作为游戏素材 |

**当前美术完成度：**24张为与最初参考风格一致的生成手绘素材；其余24张鸟类、水生及其他动物为本次原创简化矢量插画，可正常用于首版，但视觉细节与手绘素材存在差异。8个头像为简化矢量版，未逐个做正式精细手绘。后续可按 manifest 的 `vector-fallback` 状态替换同名文件，不改ID/题库/规则。无需等待全部精细美术才开始开发。其余两张偏离动物图集要求的生成总览未纳入正式素材。所有素材为本次生成或程序绘制，不直接提取 Stuck On Me 的受版权保护资源；如未来加入第三方素材必须记录其来源及许可，不虚构版权授权保证。

## 文件及渲染

- 统一id英文小写短横线；同一动物只能有一个ID。卡牌透明WebP尺寸256，四周留边，图片无文字/卡框；中文名称由前端读取JSON显示。身份与候选复用同一素材。
- 头像独立于身份卡，不得用隐藏答案来决定头像、动画或资源加载。加载失败显示动物名称和通用占位框，不影响猜测。全部动物图片可预加载；无需为隐藏身份特意请求某个文件。
- 复制运行时资源至 `client/public/assets/`；`assets/source/` 和预览不发布到公网。不要压缩到模糊，也不把整张参考图裁做界面。生产不依赖外网图片。
- 原创SVG回退素材和音效可由 `scripts/build_assets.py` 再生成（可选工具，非游戏运行依赖）。已有生成手绘卡不被该脚本覆盖。不要将字体文件打包给用户或作为游戏素材。
- 用户尚未逐张审核正式动物及头像美术；当前资源为可开发版本，之后可独立替换。音效已生成文件，未进行人工试听验收，开发阶段测试实际播放、音量及静音。
