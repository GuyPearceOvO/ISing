# ISing：MVP 范围、软件架构与技术栈（v0.1，2026-12-17）

> 立场：合伙人视角，先砍再建。标【不确定】的地方是我没有可靠依据或需要你实测的。

---

## 0. 先说最刺耳的三点

1. **"按音色推荐"是你的差异化，也是目前最没法兑现的承诺。** 对零基础用户唱几句，可靠测出来的只有**音高（音域、舒适音区、音准）**。"音色类型""像哪位歌手"在学术上没有公认的可计算定义：声乐里的声部分类（Fach）要综合音域、舒适音区（tessitura）、换声点和音色，并且主要用于受过训练的古典声音（依据：Richard Miller《The Structure of Singing》等声乐教学文献）。未经训练的人唱歌时发声方式不稳定，同一个人今天和明天测出来的"音色"可能不一样。【不确定】：用 MFCC/频谱特征 + 歌手嵌入做"相似歌手"，在业余录音、手机麦克风、环境噪声下的可信度我没有看到可靠评测，必须先做小实验再决定是否上线。
2. **"多邻国"那套东西（段位、关卡、连续打卡、合唱 PK、AI 示范演唱）对 MVP 全是负担。** 它们解决的是留存，而你现在连"有人愿意测、愿意照着推荐唱"都还没验证。
3. **好消息有依据**：大多数"自认五音不全"的人并不是真的音盲。先天性失歌症（congenital amusia）在人群中的比例一般估计在 1.5%～4%（Kalmus & Fry 1980 约 4%；Peretz & Vuvan 2017 约 1.5%），而"唱不准但能听出来"的 poor-pitch singer 更常见，且多数是**发声控制/音域选错**的问题而不是听觉问题（Pfordresher & Brown 2007, *Music Perception*）。这正是"选对 Key + 针对性练习"能起作用的理论依据，也是产品的真正价值主张。

---

## 1. MVP：只验证一个假设

**核心假设**：零基础用户在"测完音域 → 拿到适合自己 Key 的歌单"之后，**愿意至少再回来练 3 次**。

### MVP 只做 4 件事（Web 应用，手机浏览器可用）

| # | 功能 | 为什么保留 | 刻意不做 |
|---|---|---|---|
| 1 | **声音测试（约 60 秒）**：从舒适音开始滑音到最低/最高，再唱 3 个长音 | 获取音域、舒适音区、音准稳定度 | 不做音色分类 |
| 2 | **声音卡（可分享图片）**：最低音、最高音、舒适音区、"适合的音区标签" + 1 句 AI 说明 | 拉新载体，成本低 | 不写"你像某某歌手"；可以写"适合你音区的歌手"（基于数据库歌曲音域匹配，可解释、不翻车） |
| 3 | **歌单 + 推荐 Key**：从**你手工整理的 100～150 首日中歌**中，按舒适音区匹配，给出 ±半音数 | 产品的核心承诺 | 不托管任何音频/歌词，只跳外链（YouTube/Apple Music），提示"在卡拉 OK 里调 -2" |
| 4 | **每日练习（1 种）**：跟着目标音唱长音/音阶，实时显示音高线 + 命中率；每次自动存一段录音 | 产生"第 1 天 vs 第 N 天"对比数据 | 不拆歌曲关卡、不做段位 |

AI 只做一件：**练习结束后，把客观指标（命中率、平均偏差 cents、稳定度、音域变化）发给 Claude，生成 3 句中文/日文点评 + 下次练什么**。AI 不直接"听"音频打分——让模型基于你算出来的数字说话，可控、便宜、不会胡说。

### 明确推迟（v2 以后再说）
音色/相似歌手、AI 示范演唱（涉及声音合成和版权）、逐句歌曲评分（需要旋律数据，版权最重）、合唱/PK、段位体系、原生 App。

### 成功标准（建议 4 周内，20～50 名测试者）
- 完成声音测试的比例 ≥ 70%
- 拿到歌单后点开至少 1 首外链 ≥ 50%
- **7 天内回来练习 ≥ 3 次的比例 ≥ 20%**（这是生死线；【不确定】阈值是我拍的，参考一般消费类 App 早期留存，你可以先用自己和朋友调）
- 定性：问"推荐的 Key 唱起来是否比原调舒服"——这是最重要的一句访谈

### 先于代码的 1 周验证（强烈建议）
用 Google 表单 + 你自己用免费工具（如 vocalpitchmonitor 类 App）手工给 10 个朋友测音域，人工从 Excel 歌单里挑歌和 Key 发给他们。**如果手工版都没人想要第二次，写代码没有意义。** 这也顺便产出你的第一版歌曲数据表。

---

## 2. 关于平台：为什么 Web 优先

| 选项 | 优点 | 对你的问题 |
|---|---|---|
| **Web（React + Vite，可装成 PWA）** ✅推荐 | 一套代码，手机/电脑都能用；分享链接即用，无审核；麦克风+Web Audio 成熟 | iOS Safari 音频有坑（见下），需要真机测 |
| Expo / React Native | 接近原生体验 | 实时音高检测要原生模块，零经验很难调；上架审核与费用 |
| Flutter | 性能好 | 要学 Dart，音频插件生态不如 Web 稳 |
| 原生 iOS/Android | 音频最稳 | 两套代码，不现实 |

**风险提示（已查）**：iOS/Safari 的麦克风和音频输入有历史 bug，且个别 iOS 版本出现过 Safari 音频输入失效、PWA 模式下 MediaRecorder 行为不一致的报告（见 Apple Developer Forums 与 WebKit Bugzilla 相关条目）。对策：第一周就做一个"麦克风+音高检测"的最小页面，先在你自己的 Android 手机（Chrome）上跑通，再借一台 iPhone 测一次（你本人用 Android，但日本 iPhone 用户占比高，且 iOS 才是风险所在），两边都通过再继续。**这是整个技术栈最大的单点风险，必须先打掉。**

验证成功后，若需要上架，可用 Capacitor 把同一份 Web 代码包成 App，不用重写。

---

## 3. 软件架构

```
┌──────────────────────── 浏览器（React + TS） ────────────────────────┐
│  UI 层（页面/组件，Tailwind）                                        │
│     │                                                                │
│  领域层 domain/（纯 TS，无 UI、无 IO，可单元测试）                   │
│     ├─ music/   音名⇄频率⇄MIDI、cents 计算、移调                      │
│     ├─ voice/   音域/舒适音区估计、音准统计                           │
│     └─ recommend/ 歌曲匹配与 Key 计算                                │
│     │                                                                │
│  音频层 audio/                                                       │
│     ├─ mic.ts        getUserMedia（关回声消除/降噪/AGC）               │
│     ├─ pitch.worklet AudioWorklet 取帧 → pitchy(McLeod) → Hz+清晰度  │
│     └─ recorder.ts   MediaRecorder 录音（对比用）                     │
└──────────────┬───────────────────────────────────────────────────────┘
               │ HTTPS
┌──────────────▼──────────── 后端（Supabase） ─────────────────────────┐
│  Auth（邮箱魔法链接/Google）  Postgres（用户、测试结果、练习记录）    │
│  Storage（录音文件，私有桶）  Edge Function: /ai-feedback → Claude API │
│  歌曲表 songs（手工维护，CSV 导入）                                  │
└──────────────────────────────────────────────────────────────────────┘
```

**关键设计原则**
- **音高检测在本地做**：实时、免费、录音不必上传即可得到分数，隐私友好。
- **AI 只吃数字不吃音频**：Edge Function 收到 `{range, hitRate, meanCentsError, stability, history}`，调用 Claude 生成点评。API Key 只放在服务端。
- **领域层与 UI 分离**：音乐/推荐逻辑是产品核心，写成纯函数 + 单测，以后换 RN/原生也能复用。

### 核心算法（MVP 版，可解释）
- **音高**：pitchy（McLeod Pitch Method，JS，无依赖），只采纳 clarity ≥ 0.9 的帧；用中值滤波去跳变。离线对比/校准时用 Python librosa 的 `pyin` 作为"参考答案"。CREPE/torchcrepe 精度更高但模型大、要 GPU 或 TF.js，MVP 不必。
- **音域**：取有效帧音高的 5%～95% 分位数作为可用音域（去掉偶然的破音/气声），10%～90% 或长音段中位数作为**舒适音区**。【不确定】分位数阈值需要用你和朋友的录音调。
- **音准**：对每个目标音，计算 |实际 − 目标| 的 cents；≤ 50 cents 记为命中（半个半音），可设"宽松 ±75 / 标准 ±50 / 严格 ±25"。
- **推荐 Key**：每首歌存"主歌/副歌的最低音、最高音、高频音区（tessitura）"。对 shift ∈ [−6, +6] 半音，计算移调后歌曲音区落在用户舒适音区内的比例，惩罚超出可用音域的音，取得分最高的 shift。男女跨八度也在这里处理（±12）。
- **歌曲数据**：你手工录入（音名，不含旋律和歌词），这在版权上风险最低。【不确定】音域等"事实数据"在日本/中国通常不构成著作权保护对象，但如果商业化请咨询专业人士；歌词和旋律文件一律不存。

### 数据模型（初版）
- `profiles(id, display_name, locale, created_at)`
- `voice_tests(id, user_id, low_midi, high_midi, comfort_low_midi, comfort_high_midi, stability, created_at)`
- `songs(id, title, artist, language, gender_hint, low_midi, high_midi, tess_low_midi, tess_high_midi, difficulty, link_url)`
- `practice_sessions(id, user_id, exercise_type, hit_rate, mean_cents_err, recording_path, ai_feedback, created_at)`

---

## 4. 技术栈（定版建议）

| 层 | 选择 | 理由 |
|---|---|---|
| 语言 | **TypeScript**（strict） | 前后端一套语言；类型帮新手少踩坑 |
| 前端框架 | **React 19 + Vite** | 资料最多，Claude 写得最熟；比 Next.js 少一层概念 |
| 样式 | **Tailwind CSS + shadcn/ui** | 现成组件，风格容易统一 |
| 路由/状态 | React Router；状态用 Zustand（轻） | |
| 音频 | Web Audio API + AudioWorklet + **pitchy** | 见上 |
| 图表 | 原生 Canvas 画实时音高线；历史趋势用 Recharts | |
| 分享卡 | `html-to-image` 生成 PNG | |
| i18n | i18next（zh / ja 两种语言起步） | 你的目标市场 |
| 后端 | **Supabase**（Auth + Postgres + Storage + Edge Functions） | 免费档够 MVP；不用自己管服务器 |
| AI | **Claude API**：点评用 Haiku 5.5（`claude-haiku-5-5`，便宜快），复杂问答以后再用 Sonnet 5.5 | 成本可控；按调用前的价格页再核对 |
| 部署 | Vercel 或 Cloudflare Pages（前端）+ Supabase | 免费、git push 即部署 |
| 测试 | Vitest（领域层单测）+ Playwright（关键流程 E2E，用假麦克风音频注入） | |
| 质量 | ESLint + Prettier + husky pre-commit | |
| 离线分析 | Python + librosa（pyin）+ Jupyter | 校准算法、做音色实验 |

**预算估计（MVP）**：域名约 ¥1,500/年；Supabase/Vercel 免费档；Claude API 每次点评约几百 token，50 人 × 30 次级别每月应在数美元以内【不确定：以当时价格页为准】。

---

## 5. 开发顺序（每步可独立验收）

1. **技术探针（1 周）**：手机浏览器上实时显示音高线，与 librosa pyin 对比误差。→ 不通过就重选平台。
2. 声音测试 + 声音卡（本地，无登录）
3. 歌曲表 + 推荐 Key（CSV 导入，100 首）
4. 练习页 + 本地保存
5. Supabase 登录/存档/录音
6. AI 点评 Edge Function
7. 找 20～50 人内测，按第 1 节的指标判断

---

## 6. 可用的 Claude Code 插件/Skills（已在插件目录检索）

| 插件 | 用途 | 建议 |
|---|---|---|
| **frontend-design**（Anthropic 官方） | 生成风格统一、不"AI 味"的前端 UI | ✅ 装 |
| **supabase**（Supabase 官方） | 建表、RLS、Edge Function、Postgres 最佳实践 + MCP | ✅ 装（到第 5 步时） |
| **playwright**（Microsoft） | 浏览器自动化/E2E 测试 | ✅ 装（QA agent 使用） |
| **code-review**（Anthropic 官方） | 多 agent PR 审查 | ✅ 装；另外 Claude Code 自带 `/code-review`、`/security-review`、`/simplify` |
| Product Management（Anthropic 官方） | 写 spec、竞品简报、研究整理 | 可选，配合需求/市场 agent |
| Leeward PM Toolkit（社区/合作方） | 市场规模、JTBD、pre-mortem 等 | 可选，内容多，按需 |
| Skills for React/React Native Engineers（社区） | React 规范类 skill | 可选，社区质量需自行判断 |

内置可直接用：`claude-api` skill（写 Claude 调用代码时自动参考最新模型和参数）、`/init`（生成 CLAUDE.md）、`dataviz`（做进步图表时）。

没有找到专门做"音频/音高检测"的现成 skill——这部分由下面的 `vocal-audio-expert` agent 承担。

---

## 7. 参考
- pitchy：https://github.com/ianprime0509/pitchy ／ https://npmjs.com/package/pitchy
- pitchfinder（备选，含 YIN 等多算法）：https://npmjs.com/package/pitchfinder
- iOS Safari 音频输入问题报告：https://developer.apple.com/forums/thread/802555 ；PWA 下 MediaRecorder：https://developer.apple.com/forums/thread/797987 ；PWA iOS 限制综述：https://www.magicbell.com/blog/pwa-ios-limitations-safari-support-complete-guide
- Pfordresher, P. Q., & Brown, S. (2007). Poor-pitch singing in the absence of "tone deafness". *Music Perception*, 25(2).
- Peretz, I., & Vuvan, D. T. (2017). Prevalence of congenital amusia. *European Journal of Human Genetics*.
- Miller, R. (1986). *The Structure of Singing*.
