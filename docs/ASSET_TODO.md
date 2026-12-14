# V1.0 美术与声音复核 · 2026-12-14

采用原准备包文件。48 张牌及 8 张头像均为 256×256 透明 WebP。逐张检查透明包围框，最长边均 224 px，四边最小留白 16 px，无触边。对照 [动物预览](../references/animal-assets-preview.png)、[头像预览](../references/avatar-assets-preview.png) 与题库，未发现明确错配或主体裁断。矢量与手绘在阴影、线条、比例上差异可见。小尺寸下海洋动物轮廓相近，保留中文名。

## 待统一的 24 张牌

以下均为 assets/cards/animals/ 下同名 .webp。按识别难度安排，当前全部可玩，不声明已经统一手绘。

| 批次 | 名称和 ID | 重制重点 |
|---|---|---|
| 1 | 鲨鱼 shark、海豚 dolphin、鲸鱼 whale、海豹 seal | 区分背鳍、吻部、喷水与鳍足 |
| 2 | 鸡 chicken、鸭 duck、鹅 goose、鸵鸟 ostrich | 保留鸡冠、扁嘴、颈长与长腿差别 |
| 3 | 企鹅 penguin、鹦鹉 parrot、猫头鹰 owl、老鹰 eagle | 眼圈、喙和翼色，缩小后检查轮廓 |
| 4 | 章鱼 octopus、海马 seahorse、水母 jellyfish、螃蟹 crab | 触手、卷尾、伞形与双钳完整留边 |
| 5 | 乌龟 turtle、鳄鱼 crocodile、蛇 snake、青蛙 frog、变色龙 chameleon | 保留背甲、口鼻、足、盘身与卷尾 |
| 6 | 蝴蝶 butterfly、蜜蜂 bee、蜗牛 snail | 翅纹、腹纹、螺壳在小屏仍可辨 |

## 头像与替换步骤

assets/avatars/avatar-01.webp 至 avatar-08.webp 均待统一，依次保留短发、黄帽、黑框眼镜、珊瑚蝴蝶结、紫衣、绿帽、圆框眼镜、绿衣蝴蝶结等区别。只用原创或已授权素材。Logo、favicon、卡背、问号、皇冠和其余 UI 图标本轮保留。

1. 原稿放在 assets/source，不发布。等尺寸透明文件先替换 assets 对应路径，同步复制到 client/public/assets。不要改变卡 ID、头像 ID 或文件路径。
2. 完成重制后更新 data/asset-manifest.json 与此清单，并同步调整准备包脚本中对原始 24/24 数量的基线检查。运行 npm run build 检查公开清单与两个目录逐字节相同。
3. 重跑 npm run test:e2e，在 667×375 真机复核识别度、裁切、名称及误触。浏览器模拟不能替代真机。

## 音效

六个 MP3 的程序测量与触发测试见审阅报告。待实机试听音量、连续翻牌与切后台恢复后的听感，不增加音乐。
