# SPEC-01：手机浏览器实时音高探针（pitch probe）

> 交给 Claude Code 执行。讨论语言中文；代码、文件名、命令用英文。
> 有疑问先问 GU，不要擅自扩大范围。

## 1. 本次目标（一句话）
做一个最简单的网页：打开后允许麦克风，你唱歌时屏幕上实时显示**当前音名（如 A3）、频率（Hz）和一条滚动的音高曲线**，并且先在 GU 的 Android 手机（Chrome）上跑通，iPhone Safari 作为第二测试设备。

> 为什么先做这个：整个产品都依赖"在手机浏览器里准确听出音高"。如果这一步在手机上不行，后面的方案就要换，所以先用最小代价验证它。GU 用的是 Android，所以先在 Android Chrome 上验证；但日本的 iPhone 用户很多，而 iOS Safari 的音频历来问题更多，所以 iPhone 至少要借一台测一次（朋友的就行），不通过不算本步完成。

## 2. 技术栈和限制
- **纯前端网页，不要后端、不要登录、不要数据库。**
- TypeScript（带类型的 JavaScript）+ React（做界面的库）+ Vite（开发服务器和打包工具）。
- 样式：Tailwind CSS（用 class 名直接写样式的工具）。本次不装 shadcn/ui。
- 音高检测：npm 包 `pitchy`（实现了 McLeod 音高检测算法）。
- 麦克风：浏览器自带的 `getUserMedia`（申请麦克风权限的接口）+ Web Audio API（浏览器里处理音频的接口）。
  - 申请麦克风时关闭 `echoCancellation`、`noiseSuppression`、`autoGainControl`（这些是给通话用的处理，会扭曲歌声）。
  - 本次可以先用 `AnalyserNode` + `requestAnimationFrame` 取音频数据（最简单）；不要求 AudioWorklet。
- 手机浏览器只允许在 **HTTPS** 或 `localhost` 下用麦克风。手机测试用以下任一方式：
  - `vite --host` + 安装 `@vitejs/plugin-basic-ssl`（给本地开发服务器加自签名 HTTPS 证书），手机连同一 Wi-Fi 访问；或
  - 部署到 Vercel / Cloudflare Pages 的免费预览地址。
- 包管理器：pnpm。Node.js 用当前 LTS 版本。
- 遵守 `docs/STYLE_GUIDE.md` 的单位约定：内部音高用 MIDI 浮点数，变量带单位后缀（`freqHz`、`pitchMidi`、`errorCents`）。

## 3. 功能清单（按优先级）
| 优先级 | 功能 |
|---|---|
| P0 | "开始"按钮 → 申请麦克风 → 开始检测；"停止"按钮释放麦克风 |
| P0 | 实时显示：音名 + 八度（如 `A3`）、频率（1 位小数 Hz）、偏离最近半音的 cents（-50 ~ +50） |
| P0 | 只在清晰度 clarity ≥ 0.9 且音量足够时显示音高；否则显示"—" |
| P1 | Canvas 滚动音高曲线：横轴最近 8 秒，纵轴 C2–C6，画出半音网格线和 C 音标签 |
| P1 | 本次测试中的最低音 / 最高音（有效帧的 5% / 95% 分位数）和"重置"按钮 |
| P2 | 页面底部显示调试信息：采样率、帧长、每秒处理帧数、浏览器 UA |

**这次不做**：登录、保存数据、录音文件、歌曲推荐、练习关卡、AI 点评、PWA 安装、多语言、shadcn/ui、后端。

## 4. 验收标准
| 功能 | 怎么算做完 |
|---|---|
| 麦克风 | 在 Android Chrome（必须）和 iPhone Safari（借机测一次）上点"开始"能弹出权限并开始检测；拒绝权限时显示中文提示，不白屏 |
| 音高准确 | 用在线音叉/调音器 App 外放 A4=440Hz、A3=220Hz、C4≈261.6Hz：显示音名正确，误差在 ±10 cents 内 |
| 真人 | GU 唱一个长音，音名稳定不乱跳（1 秒内跳到其他半音的次数 ≤ 2） |
| 静音 | 不出声时显示"—"，曲线不画点 |
| 曲线 | 滑音（从低滑到高）时曲线连续上升，延迟肉眼不可察（目标 < 100ms） |
| 最低/最高音 | 唱一次滑音后显示合理的最低/最高音，"重置"后清空 |
| 单元测试 | `src/domain/music/` 中的 Hz↔MIDI↔音名、cents 计算有 Vitest 测试且全部通过（例：440Hz→MIDI 69→A4；261.63Hz→C4） |
| 停止 | 点"停止"后浏览器地址栏的麦克风指示消失 |

## 5. 开发步骤（每步做完都能运行验证）
1. **初始化**：`pnpm create vite ising --template react-ts`，加 Tailwind、Vitest。验证：`pnpm dev` 打开能看到页面，`pnpm test` 能跑。
2. **音乐换算函数** `src/domain/music/pitch.ts`：`hzToMidi`、`midiToHz`、`midiToNoteName`、`centsBetween`，先写测试再实现。验证：`pnpm test` 全绿。
3. **麦克风接入** `src/audio/mic.ts`：开始/停止，控制台打印音量。验证：电脑浏览器能看到数字随声音变化。
4. **接入 pitchy** `src/audio/pitch-detector.ts`：每帧输出 `{ freqHz, clarity }`，页面显示音名/Hz/cents。验证：外放 440Hz 显示 A4。
5. **滚动曲线** `src/components/PitchGraph.tsx`（Canvas）。验证：滑音时曲线连续。
6. **最低/最高音统计 + 重置**。验证：按验收表。
7. **手机 HTTPS 测试**：配置 basic-ssl 或部署预览地址，先在 GU 的 Android 手机上逐条过验收表，再借一台 iPhone 至少测"麦克风"和"音高准确"两条，把结果写进 `docs/qa/spec-01-result.md`（每条：通过/不通过 + 手机型号/系统版本/浏览器）。

## 6. 完成后请交回给我（Claude 聊天端）
- `docs/qa/spec-01-result.md` 的内容
- 任何报错的完整文字（不要只截图）
- 你主观感觉：长音时数字跳不跳、延迟明不明显
