// UI copy (zh-CN). SPEC-01 ships Chinese only; keys are kept flat so ja can be added later.
import type { MicErrorKind } from '../../audio/mic'

export const zhCN = {
  // App shell / routes (SPEC-02)
  homeTitle: 'ISing',
  homeSubtitle: '先花 60 秒测一下你的音域',
  homeStartTest: '开始声音测试',
  testTitle: '声音测试',
  resultTitle: '测试结果',
  placeholderNote: '这一页还在开发中。',
  backHome: '回到首页',

  // Voice test flow (SPEC-02)
  voiceTest: {
    progress: (current: number, total: number) => `第 ${current}/${total} 段`,
    segments: {
      'low-glide': {
        title: '低音滑音（10 秒）',
        instruction: '从一个舒服的声音开始，慢慢往低滑，滑到不能再低为止。',
      },
      'high-glide': {
        title: '高音滑音（10 秒）',
        instruction: '从一个舒服的声音开始，慢慢往高滑。可以用假声，不要喊，觉得不舒服就停。',
      },
      sustain: {
        title: '3 个长音（每个 5 秒）',
        instruction: '每个音开始前会先准备 1 秒，然后用舒服的音量把一个音唱住 5 秒。一共 3 个。',
      },
    },
    startSegment: '开始这段',
    skip: '跳过这段',
    retry: '重来这段',
    next: '下一段',
    finish: '完成',
    recording: '正在录…',
    secondsLeft: (seconds: number) => `还剩 ${seconds} 秒`,
    preparing: (note: number, total: number) => `准备第 ${note}/${total} 个长音…`,
    singNote: (note: number, total: number) => `第 ${note}/${total} 个长音：唱住`,
    segmentDone: '这段录好了。可以进入下一段，也可以重来。',
    finishedTitle: '测试完成',
    finishedRecorded: (frameCount: number) => `已录好（${frameCount} 帧）`,
    finishedSkipped: '已跳过',
    viewResult: '查看结果',
  },

  // Pitch probe (SPEC-01, now at /debug)
  appTitle: '音高探针',
  appSubtitle: '唱一个音，看看它在哪里',
  start: '开始',
  starting: '正在打开麦克风…',
  stop: '停止',
  noPitch: '—',
  noPitchHint: '请唱一个长音',
  idleHint: '点下面的「开始」，允许使用麦克风',
  cents: 'cents',
  inTune: '很准',
  sharp: '偏高',
  flat: '偏低',
  graphTitle: '音高曲线（最近 8 秒）',
  rangeTitle: '本次最低音 / 最高音',
  rangeLow: '最低',
  rangeHigh: '最高',
  rangeEmpty: '还没有有效的声音，唱一段滑音试试',
  reset: '重置',
  debugTitle: '调试信息',
  debugSampleRate: '采样率',
  debugFrameLength: '帧长',
  debugFps: '每秒处理帧数',
  debugUa: '浏览器',
  errors: {
    insecure: '麦克风只能在 HTTPS 页面里使用。请用 https:// 开头的地址打开本页。',
    unsupported: '这个浏览器不支持麦克风录音。请用最新版 Chrome（Android）或 Safari（iPhone）打开。',
    denied: '没有拿到麦克风权限。请在浏览器地址栏左侧的权限设置里允许麦克风，然后再点「开始」。',
    'no-device': '没有找到麦克风。请确认设备有可用的麦克风。',
    busy: '麦克风好像正被其他应用使用。关掉通话或录音应用后再试一次。',
    ended: '麦克风被中断了（可能来电或切换了设备）。再点一次「开始」即可继续。',
    unknown: '打开麦克风时出了点问题。刷新页面后再试一次。',
  } satisfies Record<MicErrorKind, string>,
} as const
