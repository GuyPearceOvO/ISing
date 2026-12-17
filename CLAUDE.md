# ISing — Claude Code 项目说明

面向零基础用户的唱歌练习 Web 应用：声音测试 → 声音卡 → 歌曲与推荐 Key → 每日练习 → 进步对比。

## 必读
- 范围与架构：`docs/01-MVP与架构.md`（MVP 之外的功能不要实现，除非有新的需求文档）
- 风格：`docs/STYLE_GUIDE.md`（文案语气、颜色 token、目录、单位约定）

## 规则
- 讨论与文档用中文；代码注释用英文；UI 文案走 i18n（zh-CN / ja）。
- 音高内部单位一律为 MIDI 浮点数；变量带单位后缀（Hz / Midi / Cents / Ms）。
- `src/domain/` 只放纯函数，必须有 Vitest 单测。
- 不存储、不抓取歌词、旋律或音频；歌曲只存音域元数据与外链。
- Claude API 只在 Supabase Edge Function 中调用；写相关代码时先用 `claude-api` skill 核对模型与参数。
- 涉及声乐/音频结论时注明依据；不确定就写【不确定】并交给 `vocal-audio-expert`。

## 命令
- `pnpm dev`：本地开发（http://localhost:5173）
- `pnpm dev:phone`：自签名 HTTPS + 局域网访问，给手机测麦克风用
- `pnpm test`：Vitest 单测
- `pnpm lint`：oxlint + TypeScript 类型检查
- `pnpm build`：生产构建
- `pnpm e2e`：尚未配置（SPEC-01 不要求）

## Agents
`.claude/agents/` 下：requirements-analyst、market-analyst、developer、qa-verifier、vocal-audio-expert。
工作流：需求 → (专家审核声乐/音频部分) → 开发 → QA 验证 → 需求方验收。
