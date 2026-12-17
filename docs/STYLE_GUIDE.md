# ISing 统一风格指南 v0.1

## A. 产品语气（文案）
- 对象是"自认没天赋的人"：**永远描述进步与可调整的东西，不评判天赋**。
  - ✅ "这首歌降 2 个半音会更舒服" ❌ "你唱不上去"
  - ✅ "今天命中率 62%，比上次 +8%" ❌ "音准很差"
- 客观数字 + 一句建议。不用"完美/天籁"等夸张词。
- 声乐说法要可证实；不确定时写"可能""通常"，不做医学判断（嗓子疼→建议休息/就医，不诊断）。
- 语言：zh-CN 与 ja 同时提供；术语表统一（见 E）。

## B. 视觉设计
- 关键词：**温暖、鼓励、干净**，像练习本而非游戏厅。
- 色彩（Tailwind token，定义在 `tailwind.config` 中，禁止在组件里写死 hex）：
  - `primary` 珊瑚橙 #FF7A59（行动按钮）
  - `accent` 青绿 #2BB3A3（命中/进步）
  - `warn` 琥珀 #F5A524（偏离提示，**不用红色**表示唱错）
  - `ink` #1F2937 文字；`surface` #FFFBF7 背景；暗色模式成对定义
- 音高可视化颜色固定：目标音 = 灰色带；实时音高线 = `primary`；命中区间 = `accent` 半透明。
- 字体：系统字体栈；中文 "PingFang SC / Noto Sans SC"，日文 "Hiragino Sans / Noto Sans JP"。数字用等宽数字（`tabular-nums`）。
- 间距 4px 基准（Tailwind 默认），圆角 `rounded-2xl` 卡片 / `rounded-full` 主按钮。
- 移动优先：设计宽度 390px；主按钮在拇指区（屏幕下 1/3）；可点击区域 ≥ 44px。
- 无障碍：对比度 ≥ 4.5:1；颜色之外必须有文字/图标区分（命中 ✓ / 偏高 ↑ / 偏低 ↓）。
- 组件只用 shadcn/ui + 自建 `components/ui`，不引入第二套组件库。

## C. 代码规范
- TypeScript `strict: true`，禁止 `any`（必要时 `unknown` + 类型守卫）。
- 目录：
  ```
  src/
    app/          路由与页面
    components/   UI 组件（ui/ 为基础组件）
    features/     按功能：voice-test/ recommend/ practice/ progress/
    domain/       纯逻辑：music/ voice/ recommend/（禁止 import React、fetch）
    audio/        麦克风、worklet、录音
    lib/          supabase 客户端、i18n、工具
  supabase/       migrations/ functions/
  analysis/       Python 离线分析（librosa）
  ```
- 命名：组件 `PascalCase.tsx`；其余 `kebab-case.ts`；函数/变量 `camelCase`；常量 `UPPER_SNAKE`；数据库 `snake_case`。
- **音乐单位约定（最重要）**：内部一律用 **MIDI 数（浮点）** 表示音高，Hz 只在音频层出现，cents 只用于差值。变量名带单位后缀：`freqHz`、`pitchMidi`、`errorCents`、`durationMs`。
- 领域函数必须纯函数 + Vitest 单测；音频相关用录好的 WAV 夹具测试。
- 错误处理：麦克风权限、无声、噪声过大都要有用户可读的提示，不允许静默失败。
- Git：Conventional Commits（`feat: / fix: / docs: / test: / refactor:`）；分支 `feat/xxx`；main 永远可部署。
- 密钥：只放 `.env.local` 和 Supabase secrets，**Claude API Key 绝不进前端**。
- 隐私：录音存私有桶，RLS 限本人访问；提供删除我的数据按钮。

## D. AI 提示词规范
- 提示词放在 `supabase/functions/ai-feedback/prompts/` 中，带版本号。
- 输入只给结构化指标 JSON；输出要求 JSON `{summary, tip, nextExercise}`，前端校验后再显示。
- 系统提示中写明 A 节语气规则与"不做医学诊断"。

## E. 术语表（zh / ja）
| 概念 | 中文 | 日本語 |
|---|---|---|
| 音域 | 音域 | 音域 |
| 舒适音区 | 舒适音区 | 歌いやすい音域 |
| 推荐 Key | 推荐调 | おすすめキー |
| 音准命中率 | 命中率 | 音程正確率 |
| 声音卡 | 声音卡 | ボイスカード |
| 半音 | 半音 | 半音 |
