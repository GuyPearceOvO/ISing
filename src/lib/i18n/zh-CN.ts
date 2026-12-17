// UI copy (zh-CN). SPEC-01 ships Chinese only; keys are kept flat so ja can be added later.
import type { MicErrorKind } from '../../audio/mic'
import type { VoiceAnimal } from '../../domain/voice/animal'

export const zhCN = {
  // App shell / routes (SPEC-02)
  homeTitle: 'ISing',
  homeSubtitle: '先花 60 秒测一下你的音域',
  homeStartTest: '开始声音测试',
  homeLatestTitle: '上次测试结果',
  homeViewResult: '查看详细结果',
  homeRetest: '重新测试',
  testTitle: '声音测试',
  resultTitle: '测试结果',

  // Voice test flow (SPEC-02)
  voiceTest: {
    progress: (current: number, total: number) => `第 ${current}/${total} 段`,
    segments: {
      'low-glide': {
        title: '① 低音滑音（10 秒）',
        instruction: '倒数 3、2、1 时先别出声。然后从一个舒服的声音开始，慢慢往低滑，滑到不能再低为止。',
      },
      'high-glide': {
        title: '② 高音滑音（10 秒）',
        instruction: '倒数 3、2、1 时先别出声。然后从一个舒服的声音开始，慢慢往高滑。可以用假声，不要喊，觉得不舒服就停。',
      },
      sustain: {
        title: '③ 3 个长音（每个唱 3 秒）',
        instruction: '每个音先听 1 秒参考音，倒数 3、2、1 后跟着唱住 3 秒，然后休息 2 秒换口气。一共 3 个音。',
      },
    },
    startSegment: '开始这段',
    skip: '跳过这段',
    sustainBlocked: '需要先完成上面的滑音测试',
    redoLowGlide: '重来①',
    redoHighGlide: '重来②',
    retry: '重来这段',
    next: '下一段',
    finish: '完成',
    recording: '正在录…',
    secondsLeft: (seconds: number) => `还剩 ${seconds} 秒`,
    noteProgress: (note: number, total: number) => `第 ${note}/${total} 个音`,
    stageRest: '休息一下，换口气',
    stageListen: '听参考音',
    stageCountdown: '准备',
    stageCountdownSilent: '准备，先别出声',
    quality: {
      noisy: '周围好像有点吵：倒数时也听到了声音。可以换个安静点的地方，再录一次这段。',
      quiet: '声音有点小，不少声音没被收到。可以离手机近一点，或者唱大声一点，再录一次这段。',
      sparse: '这段能用的声音不到 3 成。可以从头唱到尾，再录一次这段。',
    },
    qualityCanContinue: '也可以直接进入下一段。',
    stageSing: '唱住',
    segmentDone: '这段录好了。可以进入下一段，也可以重来。',
    finishedTitle: '测试完成',
    finishedRecorded: (frameCount: number) => `已录好（${frameCount} 帧）`,
    finishedSkipped: '已跳过',
    viewResult: '查看结果',
  },

  // Voice test result (SPEC-02)
  result: {
    noResult: '还没有测试结果。',
    testedAt: (date: Date) =>
      `测试时间：${new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date)}`,
    startTest: '开始声音测试',
    retest: '重新测试',
    rangeInsufficient: '这次没有测到足够的声音（两段滑音加起来至少要唱 1 秒），请再测一次。',
    rangeLine: (low: string, high: string) => `最低 ${low} / 最高 ${high}`,
    comfortLine: (low: string, high: string, span: string) => `舒适 ${low}–${high}（${span}）`,
    // Counts piano keys including both ends, so A3–C#4 reads "5 个键", matching the strip below.
    span: (semitones: number) => {
      const keys = semitones + 1
      return semitones >= 12 ? `钢琴上共 ${keys} 个键，${Math.floor(semitones / 12)} 个八度以上` : `钢琴上共 ${keys} 个键`
    },
    // Fixed template, not AI-generated (SPEC-02 P1).
    summary: (low: string, high: string) => `你的舒适音区大约在 ${low}–${high}。下一步我们会按这个范围给你挑歌和调。`,
    legendRange: '可用音域',
    legendComfort: '舒适音区',
    fallbackSkipped: '③ 长音这次跳过了，舒适音区先按音域中间的一半估算。',
    fallbackUnstable: '3 个长音这次都还没达到稳定标准，舒适音区先按音域中间的一半估算。',
    notesTitle: '长音稳定度',
    noteStable: '✓ 稳定',
    noteWobble: '↕ 音高有波动',
    noteSharp: '↑ 比参考音高',
    noteFlat: '↓ 比参考音低',
    noteSparse: '有效声音不到一半',
    noteInsufficient: '数据不足，请再唱一次',
    noteDetails: (stdCents: number, offsetCents: number) =>
      `波动 ${stdCents} cents · 平均${offsetCents > 0 ? '偏高' : offsetCents < 0 ? '偏低' : '偏离'} ${Math.abs(offsetCents)} cents`,
  },

  // Voice animal (SPEC-03). ja names for later: クジラ / クマ / シカ / ネコ / イルカ / ヒバリ.
  animal: {
    title: (name: string) => `你的声音小动物：${name}`,
    note: '按你最舒服的音高分的趣味标签，不是专业声部。',
    animals: {
      whale: { emoji: '🐋', name: '鲸鱼', description: '低沉、有共鸣' },
      bear: { emoji: '🐻', name: '熊', description: '厚实、温暖' },
      deer: { emoji: '🦌', name: '鹿', description: '柔和、稳' },
      cat: { emoji: '🐱', name: '猫', description: '灵活、亲切' },
      dolphin: { emoji: '🐬', name: '海豚', description: '明亮、轻快' },
      lark: { emoji: '🐦', name: '云雀', description: '清亮、高飞' },
    } satisfies Record<VoiceAnimal, { emoji: string; name: string; description: string }>,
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
  toneTesterTitle: '参考音试听',
  toneTesterHint: '声音测试第③段用的参考音。先点下面的「开始」打开麦克风再试听，更接近测试时的情况。',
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
