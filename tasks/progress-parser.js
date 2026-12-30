'use strict';
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.MoonlightProgressParser = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const STATION_THEMES = [
    { match: /启航|基线|归档|整备/, biome: 'post-office', icon: '../assets/art/bird-invitation.webp', badge: '总署启航', color: '#eaba72' },
    { match: /家庭观察|家庭试玩|\bE\d/, biome: 'fullmoon-camp', icon: '../assets/art/red-balloon.webp', badge: '家庭试玩营', color: '#ffe07d' },
    { match: /Phase\s*0|原生壳|覆盖率底座|\bA3\b|统计/, biome: 'clock-tower', icon: '../assets/art/clock.webp', badge: 'Phase 0 原生底座', color: '#8cc7ff' },
    { match: /Phase\s*1|离线语音|语音引擎|\bB3\b|配音/, biome: 'gramophone', icon: '../assets/art/radio.webp', badge: 'Phase 1 离线语音塔', color: '#d7a4ff' },
    { match: /Phase\s*2|美食|家居|\bB2\b|迁移/, biome: 'forest-cabin', icon: '../assets/art/two-apple.webp', badge: 'Phase 2 生活美食渡', color: '#95d97c' },
    { match: /Phase\s*3|画室|运动|交通|\bB1\b|固定规律/, biome: 'windmill-dock', icon: '../assets/art/red-bus.webp', badge: 'Phase 3 画室环岛渡', color: '#f5a962' },
    { match: /Phase\s*4|嘉年华|邮友|收官|第二批|跨日|\bC\d/, biome: 'starlight-cove', icon: '../assets/art/green-book.webp', badge: 'Phase 4 满词嘉年华', color: '#68d89b' },
    { match: /\bA1\b|播放/, biome: 'sound-beacon', icon: '../assets/art/blue-guitar.webp', badge: '声波灯塔', color: '#6fd3c4' },
    { match: /\bA2\b|首答/, biome: 'evidence-pier', icon: '../assets/art/lamp.webp', badge: '首答观测站', color: '#f3c567' },
    { match: /第三批|糖糖来送信|口语|\bD\d/, biome: 'tangtang-relay', icon: '../assets/art/tangtang.webp', badge: '糖糖传声驿', color: '#ff9b85' }
  ];

  const ARCHIVE_ICONS = [
    '../assets/art/river-light.webp',
    '../assets/art/yellow-jacket.webp',
    '../assets/art/pink-dress.webp',
    '../assets/art/bird.webp',
    '../assets/art/footbridge.webp',
    '../assets/art/radio.webp',
    '../assets/art/giraffe.webp',
    '../assets/art/lamp.webp',
    '../assets/art/two-apple.webp',
    '../assets/art/cove-shore.webp',
    '../assets/art/green-book.webp',
    '../assets/art/blue-kite.webp',
    '../assets/art/one-cake.webp',
    '../assets/art/clock.webp',
    '../assets/art/ball.webp',
    '../assets/art/red-bus.webp',
    '../assets/art/red-balloon.webp'
  ];

  function stripMarkdown(text) {
    return String(text || '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .trim();
  }

  function extractFiles(text) {
    const files = [];
    const re = /`([^`]+\.(?:js|cjs|mjs|json|css|html|md|py|webp|mp3))`/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (!files.includes(m[1])) files.push(m[1]);
    }
    return files;
  }

  function parseTaskBody(rawText, done, indent) {
    const text = rawText.trim();
    const files = extractFiles(text);
    const isCheckpoint = /^检查点/.test(text);
    let code = '';
    let deps = '';
    let size = '';
    let summary = text;

    const metaMatch = text.match(/^([A-Z]\d{2}|[A-Z]\d(?:\s*补强)?)\s*[（(]([^）)]+)[）)]\s*(.*)$/);
    const cpMatch = text.match(/^(检查点\s*[A-Z0-9]+)\s*[·:：-]?\s*(.*)$/);
    const namedSubMatch = text.match(/^([^：:（(]{2,18})[（(]([^）)]+)[）)][：:]\s*(.*)$/);

    if (metaMatch) {
      code = metaMatch[1].trim();
      const parts = metaMatch[2].split(/[，,]/).map(s => s.trim()).filter(Boolean);
      if (parts.length >= 2) {
        size = parts[parts.length - 1];
        deps = parts.slice(0, -1).join('、');
      } else if (parts.length === 1) {
        size = parts[0];
      }
      summary = metaMatch[3].trim();
    } else if (cpMatch) {
      code = cpMatch[1].trim();
      size = '检查点';
      summary = cpMatch[2].trim();
    } else if (namedSubMatch) {
      code = namedSubMatch[1].trim();
      size = namedSubMatch[2].trim();
      summary = namedSubMatch[3].trim();
    }

    let note = '';
    const trailingNote = summary.match(/^(.*?)（([^（）]{14,})）[。.]?$/);
    if (trailingNote && trailingNote[1].trim().length >= 8) {
      summary = trailingNote[1].trim();
      note = stripMarkdown(trailingNote[2]);
    }

    return {
      code: code || (isCheckpoint ? '检查点' : ''),
      done: Boolean(done),
      isCheckpoint,
      isSubtask: indent >= 2,
      deps: deps === '无' ? '' : deps,
      size,
      files,
      title: stripMarkdown(summary).replace(/`([^`]+)`/g, '$1'),
      note,
      raw: stripMarkdown(text).replace(/`([^`]+)`/g, '$1')
    };
  }

  function pickStationTheme(title, batchTitle, index) {
    const combined = (title || '') + ' ' + (batchTitle || '');
    for (const theme of STATION_THEMES) {
      if (theme.match.test(combined)) return theme;
    }
    return STATION_THEMES[index % STATION_THEMES.length];
  }

  function parseTodoMarkdown(markdown, options) {
    const opts = options || {};
    const lines = String(markdown || '').split(/\r?\n/);
    let docTitle = opts.fallbackTitle || '进度清单';
    let currentH2 = '';
    let currentH3 = '';
    const stationMap = new Map();
    const stations = [];
    const rules = [];

    function ensureStation(h2, h3) {
      const title = h3 || h2 || '启航准备 · 基线与归档';
      const batch = h3 ? h2 : (h2 || '总署整备');
      const key = batch + '::' + title;
      if (!stationMap.has(key)) {
        const station = {
          id: 'station-' + (stations.length + 1),
          order: stations.length + 1,
          batch: stripMarkdown(batch),
          title: stripMarkdown(title),
          tasks: []
        };
        stationMap.set(key, station);
        stations.push(station);
      }
      return stationMap.get(key);
    }

    for (const line of lines) {
      const h1 = line.match(/^#\s+(.+)$/);
      if (h1) {
        docTitle = stripMarkdown(h1[1]);
        continue;
      }
      const h2 = line.match(/^##\s+(.+)$/);
      if (h2) {
        currentH2 = stripMarkdown(h2[1]);
        currentH3 = '';
        continue;
      }
      const h3 = line.match(/^###\s+(.+)$/);
      if (h3) {
        currentH3 = stripMarkdown(h3[1]);
        continue;
      }

      // 1) Standard markdown checkbox: - [x] / - [ ]
      const mdBox = line.match(/^(\s*)-\s*\[([ xX])\]\s+(.+)$/);
      if (mdBox) {
        const indent = mdBox[1].length;
        const done = mdBox[2].toLowerCase() === 'x';
        const st = ensureStation(currentH2, currentH3);
        st.tasks.push(parseTaskBody(mdBox[3], done, indent));
        continue;
      }

      // 2) Unicode ballot checkbox bullet: - ☑ / - ☐
      const uniBox = line.match(/^(\s*)-\s*([☑☐✅⬜])\s+(.+)$/);
      if (uniBox) {
        const indent = uniBox[1].length;
        const done = uniBox[2] === '☑' || uniBox[2] === '✅';
        const st = ensureStation(currentH2, currentH3);
        st.tasks.push(parseTaskBody(uniBox[3], done, indent));
        continue;
      }

      // 3) Markdown table checkbox row: | ☑ | ID | Task | ... |
      const tblRow = line.match(/^\|\s*([☑☐✅⬜]|\[[ xX]\])\s*\|(.+)\|\s*$/);
      if (tblRow) {
        const marker = tblRow[1].trim();
        const done = marker === '☑' || marker === '✅' || marker.toLowerCase() === '[x]';
        const cols = tblRow[2].split('|').map(c => stripMarkdown(c.trim())).filter(Boolean);
        if (cols.length) {
          let rawCell = cols.join(' · ');
          if (cols.length >= 2 && /^[A-Z0-9～~_-]{1,10}$/i.test(cols[0])) {
            rawCell = cols[0] + '（表格项）' + cols.slice(1).join(' — ');
          }
          const st = ensureStation(currentH2, currentH3);
          st.tasks.push(parseTaskBody(rawCell, done, 0));
        }
        continue;
      }

      // Non-checkbox bullet rules (e.g. "每次实施的共同验收")
      const plainBullet = line.match(/^\s*-\s+(.+)$/);
      if (plainBullet && currentH2) {
        rules.push({
          section: currentH2,
          text: stripMarkdown(plainBullet[1]).replace(/`([^`]+)`/g, '$1')
        });
      }
    }

    let totalTasks = 0;
    let doneTasks = 0;
    let checkpointTotal = 0;
    let checkpointDone = 0;

    stations.forEach((st, idx) => {
      const theme = pickStationTheme(st.title, st.batch, idx);
      st.biome = theme.biome;
      st.icon = theme.icon;
      st.badge = theme.badge;
      st.color = theme.color;
      st.total = st.tasks.length;
      st.done = st.tasks.filter(t => t.done).length;
      st.pending = st.total - st.done;
      st.percent = st.total ? Math.round((st.done / st.total) * 100) : 100;
      st.status = st.done === st.total ? 'completed' : st.done > 0 ? 'in_progress' : 'pending';
      totalTasks += st.total;
      doneTasks += st.done;
      for (const t of st.tasks) {
        if (t.isCheckpoint) {
          checkpointTotal += 1;
          if (t.done) checkpointDone += 1;
        }
      }
    });

    const frontierStation =
      stations.find(s => s.status === 'in_progress') ||
      stations.find(s => s.status === 'pending') ||
      stations[stations.length - 1] ||
      null;

    return {
      title: docTitle,
      totalTasks,
      doneTasks,
      pendingTasks: totalTasks - doneTasks,
      percent: totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 100,
      completedStations: stations.filter(s => s.status === 'completed').length,
      totalStations: stations.length,
      checkpointDone,
      checkpointTotal,
      frontierId: frontierStation ? frontierStation.id : null,
      stations,
      rules
    };
  }

  function parsePlanMarkdown(markdown) {
    const lines = String(markdown || '').split(/\r?\n/);
    let title = '';
    const priorities = [];
    const pillars = [];
    let currentH2 = '';
    let intro = '';
    let inCode = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.trim().startsWith('```')) {
        inCode = !inCode;
        continue;
      }
      if (inCode) continue;

      const h1 = line.match(/^#\s+(.+)$/);
      if (h1 && !title) {
        title = stripMarkdown(h1[1]);
        continue;
      }
      const quote = line.match(/^>\s*(.+)$/);
      if (quote && !intro) {
        intro = stripMarkdown(quote[1]);
        continue;
      }
      const h2 = line.match(/^##\s+(.+)$/);
      if (h2) {
        currentH2 = stripMarkdown(h2[1]);
        const keyMatch = currentH2.match(/^([A-E]|[一二三四五六七八九十]+)\s*[·、.]/);
        if (keyMatch) {
          pillars.push({
            key: keyMatch[1],
            title: currentH2,
            summary: ''
          });
        }
        continue;
      }

      // Extract numbered strategic goals (e.g. "1. **核心运行环境...**") or priority table rows
      const numGoal = line.match(/^(\d+)\.\s+\*\*([^*]+)\*\*/);
      if (numGoal && priorities.length < 4 && /目标|取舍/.test(currentH2)) {
        priorities.push({
          rank: '目标 ' + numGoal[1],
          goal: stripMarkdown(numGoal[2]),
          signal: ''
        });
        continue;
      }
      if (priorities.length && !priorities[priorities.length - 1].signal && /^\s+-\s+/.test(line) && /目标|取舍/.test(currentH2)) {
        priorities[priorities.length - 1].signal = stripMarkdown(line.replace(/^\s+-\s+/, '')).slice(0, 110);
      }

      const priRow = line.match(/^\|\s*(第[一二三])\s*\|\s*([^|]+)\|\s*([^|]+)\|/);
      if (priRow) {
        priorities.push({
          rank: stripMarkdown(priRow[1]),
          goal: stripMarkdown(priRow[2]),
          signal: stripMarkdown(priRow[3])
        });
        continue;
      }

      if (!intro && currentH2 && line.trim() && !line.startsWith('|') && !line.startsWith('#') && !line.startsWith('[') && !line.startsWith('---')) {
        intro = stripMarkdown(line).slice(0, 140);
      }

      if (pillars.length) {
        const last = pillars[pillars.length - 1];
        if (last.title === currentH2 && !last.summary && line.trim() && !line.startsWith('#') && !line.startsWith('|') && !line.startsWith('---')) {
          const cleaned = stripMarkdown(line.replace(/^\s*[-*\d.]+\s*/, '').replace(/`([^`]+)`/g, '$1'));
          if (cleaned.length >= 8) last.summary = cleaned.slice(0, 120);
        }
      }
    }

    return { title, intro, priorities, pillars };
  }

  function decorateArchiveMilestone(slug, parsed, meta, index) {
    let carriedForwardCount = 0;
    for (const st of parsed.stations) {
      for (const t of st.tasks) {
        if (!t.done) {
          t.carriedForward = true;
          carriedForwardCount += 1;
        }
      }
    }
    return {
      id: 'archive-' + slug,
      slug,
      order: index + 1,
      date: meta.date || '',
      title: meta.cleanTitle || parsed.title || slug,
      subtitle: slug,
      icon: ARCHIVE_ICONS[index % ARCHIVE_ICONS.length],
      deliveredTasks: parsed.doneTasks,
      carriedForwardTasks: carriedForwardCount,
      totalTasks: parsed.doneTasks,
      doneTasks: parsed.doneTasks,
      rawListedTasks: parsed.totalTasks,
      percent: 100,
      status: 'archived',
      stations: parsed.stations
    };
  }

  return {
    parseTodoMarkdown,
    parsePlanMarkdown,
    decorateArchiveMilestone,
    stripMarkdown
  };
});
