#!/usr/bin/env node
/**
 * voice-regen.cjs — 配音批量替换驱动脚本（方案 A 执行器，见 tasks/voice-replace-plan.md）
 *
 * 只做本地工作（读清单/台账、归一化、校验），不调用任何网络生成接口。
 * 音频生成由豆包内置 audio_to_audio_plus 在对话中完成，WAV 落在
 * tmp/voice-regen/wav/<accent>/<key>.wav，再由本脚本归一化入库。
 *
 * 用法：
 *   node scripts/voice-regen.cjs plan [--role narrator_en] [--accent en-GB] [--batch 6]
 *       输出下一批待生成条目（含参考音频、提示词），并打印台账对账结果。
 *   node scripts/voice-regen.cjs normalize [--accent en-GB]
 *       把 tmp/voice-regen/wav/ 下所有未归一化的 WAV 按 generate-voice.py 规格转成
 *       mp3 写入 assets/voice/，并更新台账。
 *   node scripts/voice-regen.cjs status
 *       显示 518 条总体进度与失败清单。
 *   node scripts/voice-regen.cjs verify
 *       全量校验：数量、时长(>0.3s)、采样率 24k、单声道。
 *
 * 台账：tmp/voice-regen/progress.json（gitignored）
 *   { "<accent>/<key>": { status, wav, normalized, ref } }
 *   status: pending / generated / normalized / failed
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const TMP = path.join(ROOT, 'tmp', 'voice-regen');
const WAV_DIR = path.join(TMP, 'wav');
const PROGRESS = path.join(TMP, 'progress.json');
const manifest = require(path.join(ROOT, 'scripts', 'voice-manifest.json'));

// ── 与 tasks/voice-replace-plan.md §5 完全一致的参考音频表 ──────────────
// 船长参考是补静音后的 wav（apad 1.8s，由 §5 命令生成到 tmp/voice-regen/ref/）。
const REFS = {
  narrator_en: {
    'en-GB': 'assets/voice/en-GB/guide-load.mp3',
    'en-US': 'assets/voice/en-US/guide-under.mp3',
  },
  frog_en: {
    'en-GB': 'assets/voice/en-GB/bird-letter.mp3',
    'en-US': 'assets/voice/en-US/bird-letter.mp3',
  },
  bird_en: {
    'en-GB': 'assets/voice/en-GB/bird-invited.mp3',
    'en-US': 'assets/voice/en-US/bird-invited.mp3',
  },
  duck_en: {
    'en-GB': 'assets/voice/en-GB/duck-intro-frog.mp3',
    'en-US': 'assets/voice/en-US/duck-intro-frog.mp3',
  },
  bear_en: {
    'en-GB': 'assets/voice/en-GB/bear-intro-frog.mp3',
    'en-US': 'assets/voice/en-US/bear-intro-frog.mp3',
  },
  tangtang_en: {
    'en-GB': 'assets/voice/en-GB/river-night.mp3',
    'en-US': 'assets/voice/en-US/river-night.mp3',
  },
  captain_en: {
    'en-GB': 'tmp/voice-regen/ref/captain-gb.wav',
    'en-US': 'tmp/voice-regen/ref/captain-us.wav',
  },
  tangtang_zh: { zh: 'assets/voice/zh-load.mp3' },
};

const ROLE_DESC = {
  narrator_en: '英文女声旁白',
  tangtang_en: '主角糖糖（六岁女童）',
  tangtang_zh: '糖糖的中文女童声',
  frog_en: '小青蛙',
  bird_en: '小鸟',
  duck_en: '小鸭',
  bear_en: '小熊',
  captain_en: '船长',
};

// 批量推进顺序：narrator_en 最大先跑 → 中文 → 其余按角色
const ROLE_ORDER = [
  'narrator_en', 'tangtang_zh', 'tangtang_en',
  'frog_en', 'bird_en', 'duck_en', 'bear_en', 'captain_en',
];
const ACCENT_ORDER = ['en-GB', 'en-US'];

// ── 台账 ────────────────────────────────────────────────────────────────
function loadProgress() {
  try {
    return JSON.parse(fs.readFileSync(PROGRESS, 'utf8'));
  } catch {
    return {};
  }
}
function saveProgress(p) {
  fs.mkdirSync(path.dirname(PROGRESS), { recursive: true });
  fs.writeFileSync(PROGRESS, JSON.stringify(p, null, 1));
}

// ── 任务展开：每条 manifest 台词 × 口音 → 一个生成单元 ───────────────────
function allJobs() {
  const jobs = [];
  for (const line of manifest.lines) {
    const role = manifest.roles[line.role];
    if (role.lang === 'en') {
      for (const accent of ACCENT_ORDER) jobs.push({ line, accent });
    } else {
      jobs.push({ line, accent: 'zh' });
    }
  }
  return jobs; // 期望 299×2(英) + 80 = 518
}

function destPath(accent, key) {
  return accent === 'zh'
    ? path.join(ROOT, 'assets', 'voice', `${key}.mp3`)
    : path.join(ROOT, 'assets', 'voice', accent, `${key}.mp3`);
}
function wavPath(accent, key) {
  return path.join(WAV_DIR, accent, `${key}.wav`);
}
function jobKey(accent, key) {
  return `${accent}/${key}`;
}

function buildPrompt(line, accent) {
  const desc = ROLE_DESC[line.role] || line.role;
  if (accent === 'zh') {
    return `严格参考 @音频1 中糖糖的中文女童声音色、语速与活泼亲切的语气，用同一个声音清晰地朗读这句话：${line.text} 只输出这一句纯人声，安静干净，无背景音乐和音效。`;
  }
  const accentName = accent === 'en-GB' ? '英式英语' : '美式英语';
  return `严格参考 @音频1 中${desc}的音色、语速与温柔亲切的儿童故事讲述风格，用同一个声音用${accentName}清晰、稍慢地朗读这句话：${line.text} 只输出这一句纯人声，安静干净，无背景音乐和音效。`;
}

// ── 子命令 ──────────────────────────────────────────────────────────────
function cmdPlan(opts) {
  const prog = loadProgress();
  const jobs = allJobs();
  const todo = jobs.filter(({ line, accent }) => {
    const st = prog[jobKey(accent, line.key)]?.status;
    return st !== 'normalized' && st !== 'generated';
  });
  const total = jobs.length;
  const done = jobs.filter(({ line, accent }) => {
    const st = prog[jobKey(accent, line.key)]?.status;
    return st === 'normalized';
  }).length;
  const gen = jobs.filter(({ line, accent }) => {
    const st = prog[jobKey(accent, line.key)]?.status;
    return st === 'generated';
  }).length;
  console.log(`进度: ${done}/${total} 已入库, ${gen} 已生成待归一, ${todo.length} 待生成`);

  // 台账里标记 failed 的清单
  const failed = Object.entries(prog).filter(([, v]) => v.status === 'failed');
  if (failed.length) {
    console.log(`失败待重试 ${failed.length} 条: ${failed.map(([k]) => k).join(', ')}`);
  }

  // 待重试失败项优先，然后按角色/口音顺序输出下一批
  const ordered = [];
  for (const [k] of failed) {
    const [accent, key] = [k.slice(0, k.indexOf('/')), k.slice(k.indexOf('/') + 1)];
    const line = manifest.lines.find((l) => l.key === key);
    if (line) ordered.push({ line, accent });
  }
  for (const role of ROLE_ORDER) {
    for (const accent of role === 'tangtang_zh' ? ['zh'] : ACCENT_ORDER) {
      for (const j of todo) {
        if (j.line.role === role && j.accent === accent) ordered.push(j);
      }
    }
  }
  if (opts.role) {
    const filtered = ordered.filter((j) => j.line.role === opts.role);
    if (filtered.length) ordered.splice(0, ordered.length, ...filtered);
  }
  if (opts.accent) {
    const filtered = ordered.filter((j) => j.accent === opts.accent);
    if (filtered.length) ordered.splice(0, ordered.length, ...filtered);
  }

  const batch = ordered.slice(0, opts.batch || 6);
  if (!batch.length) {
    console.log('全部条目已生成完毕。运行 normalize 入库，或 verify 校验。');
    return;
  }
  console.log(`\n=== 本批 ${batch.length} 条 ===`);
  for (const { line, accent } of batch) {
    const ref = (REFS[line.role] || {})[accent];
    if (!ref) {
      console.error(`缺少参考音频配置: ${line.role}/${accent}`);
      process.exitCode = 1;
      return;
    }
    const label = accent === 'zh' ? 'zh' : accent;
    console.log(`\n[${label}/${line.key}] (${line.role})`);
    console.log(`  参考: ${ref}`);
    console.log(`  prompt: ${buildPrompt(line, accent)}`);
    console.log(`  wav → tmp/voice-regen/wav/${label}/${line.key}.wav`);
  }
}

// 与 generate-voice.py normalize_audio 完全一致的滤镜链
function normalizeOne(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const filter =
    'silenceremove=start_periods=1:start_silence=0.04:start_threshold=-45dB,' +
    'areverse,' +
    'silenceremove=start_periods=1:start_silence=0.06:start_threshold=-45dB,' +
    'areverse,' +
    'loudnorm=I=-16:TP=-1.5:LRA=11';
  execFileSync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-i', src, '-af', filter, '-ar', '24000', '-ac', '1', '-b:a', '96k', dst,
  ]);
}

function cmdNormalize(opts) {
  const prog = loadProgress();
  const jobs = allJobs().filter(({ accent }) => !opts.accent || opts.accent === accent || (opts.accent === 'en' && accent !== 'zh'));
  let n = 0;
  const errors = [];
  for (const { line, accent } of jobs) {
    const k = jobKey(accent, line.key);
    const src = wavPath(accent, line.key);
    const st = prog[k]?.status;
    if (st === 'normalized') continue;
    if (!fs.existsSync(src)) continue;
    const dst = destPath(accent, line.key);
    try {
      normalizeOne(src, dst);
      prog[k] = {
        status: 'normalized',
        wav: path.relative(ROOT, src),
        normalized: true,
        ref: (REFS[line.role] || {})[accent] || '',
      };
      n++;
    } catch (e) {
      prog[k] = { status: 'failed', wav: path.relative(ROOT, src), error: String(e.message || e).slice(0, 200) };
      errors.push(k);
    }
  }
  saveProgress(prog);
  console.log(`本轮入库 ${n} 条${errors.length ? `，失败 ${errors.length}: ${errors.join(', ')}` : ''}`);
}

function cmdStatus() {
  const prog = loadProgress();
  const jobs = allJobs();
  const count = { normalized: 0, generated: 0, failed: 0, pending: 0 };
  const failed = [];
  for (const { line, accent } of jobs) {
    const st = prog[jobKey(accent, line.key)]?.status || 'pending';
    count[st] = (count[st] || 0) + 1;
    if (st === 'failed') failed.push(jobKey(accent, line.key));
  }
  console.log(`总计 ${jobs.length} | 入库 ${count.normalized} | 已生成待归一 ${count.generated} | 失败 ${count.failed} | 待生成 ${count.pending}`);
  if (failed.length) console.log('失败清单: ' + failed.join(', '));
}

function probe(file) {
  const out = execFileSync('ffprobe', [
    '-v', 'error', '-show_entries', 'stream=sample_rate,channels:format=duration',
    '-of', 'json', file,
  ]).toString();
  const j = JSON.parse(out);
  return {
    duration: parseFloat(j.format?.duration || '0'),
    rate: parseInt(j.streams?.[0]?.sample_rate || '0', 10),
    channels: parseInt(j.streams?.[0]?.channels || '0', 10),
  };
}

function cmdVerify() {
  const jobs = allJobs();
  const missing = [], bad = [];
  for (const { line, accent } of jobs) {
    const dst = destPath(accent, line.key);
    if (!fs.existsSync(dst)) { missing.push(jobKey(accent, line.key)); continue; }
    const p = probe(dst);
    if (p.duration < 0.3 || p.rate !== 24000 || p.channels !== 1) {
      bad.push(`${jobKey(accent, line.key)}(${p.duration.toFixed(2)}s/${p.rate}Hz/${p.channels}ch)`);
    }
  }
  console.log(`应到 ${jobs.length} | 缺失 ${missing.length} | 规格异常 ${bad.length}`);
  if (missing.length) console.log('缺失: ' + missing.join(', '));
  if (bad.length) console.log('异常: ' + bad.join(', '));
  if (!missing.length && !bad.length) console.log('PASS: 全部音频到位且规格一致（24kHz/单声道/>0.3s）');
  process.exitCode = missing.length || bad.length ? 1 : 0;
}

// ── 入口 ────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const cmd = args[0] || 'plan';
const opts = {};
for (let i = 1; i < args.length; i++) {
  if (args[i] === '--role') opts.role = args[++i];
  else if (args[i] === '--accent') opts.accent = args[++i];
  else if (args[i] === '--batch') opts.batch = parseInt(args[++i], 10);
}
switch (cmd) {
  case 'plan': cmdPlan(opts); break;
  case 'normalize': cmdNormalize(opts); break;
  case 'status': cmdStatus(); break;
  case 'verify': cmdVerify(); break;
  default:
    console.error('未知命令: ' + cmd + '（可用: plan / normalize / status / verify）');
    process.exitCode = 1;
}
