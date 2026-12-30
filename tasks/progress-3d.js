'use strict';
(function () {
  const Parser = window.MoonlightProgressParser;
  let rawData = window.MoonlightProgressData || {
    current: { title: '进度清单', totalTasks: 0, doneTasks: 0, pendingTasks: 0, percent: 0, stations: [], rules: [] },
    plan: { title: '', intro: '', priorities: [], pillars: [] },
    archives: [],
    grandTotals: { milestonesTotal: 0, milestonesArchived: 0, allTasksTotal: 0, allTasksDone: 0, allTasksPercent: 0 }
  };

  // Mood presets for 3D lighting & sky backdrop
  const MOODS = [
    {
      id: 'moon',
      icon: '🌙',
      label: '满月夜航',
      bgCss: 'radial-gradient(circle at 52% 28%, #1f4745 0%, #0d2021 62%, #071214 100%)',
      skyColor: [0.06, 0.14, 0.15],
      moonDir: [0.42, 0.78, 0.46],
      sunColor: [0.68, 0.82, 0.98],
      ambientTop: [0.22, 0.36, 0.38],
      ambientBot: [0.10, 0.16, 0.14],
      waterDeep: [0.09, 0.27, 0.30],
      waterShallow: [0.22, 0.56, 0.55],
      moonDisc: { x: 0.78, y: 0.18, color: '#fff3c4', glow: 'rgba(255, 236, 170, 0.26)' }
    },
    {
      id: 'dawn',
      icon: '🌅',
      label: '晨曦河谷',
      bgCss: 'radial-gradient(circle at 60% 24%, #5e4b56 0%, #273c41 58%, #142427 100%)',
      skyColor: [0.20, 0.24, 0.27],
      moonDir: [0.58, 0.65, 0.49],
      sunColor: [1.0, 0.84, 0.68],
      ambientTop: [0.42, 0.38, 0.40],
      ambientBot: [0.18, 0.20, 0.17],
      waterDeep: [0.14, 0.36, 0.38],
      waterShallow: [0.36, 0.70, 0.66],
      moonDisc: { x: 0.80, y: 0.20, color: '#ffd49e', glow: 'rgba(255, 190, 128, 0.30)' }
    },
    {
      id: 'lamp',
      icon: '🕯️',
      label: '手作台灯',
      bgCss: 'radial-gradient(circle at 48% 22%, #4c3a28 0%, #241d17 65%, #14100d 100%)',
      skyColor: [0.15, 0.12, 0.09],
      moonDir: [0.25, 0.88, 0.40],
      sunColor: [1.0, 0.88, 0.66],
      ambientTop: [0.40, 0.33, 0.24],
      ambientBot: [0.16, 0.13, 0.10],
      waterDeep: [0.13, 0.32, 0.31],
      waterShallow: [0.32, 0.62, 0.56],
      moonDisc: { x: 0.52, y: 0.14, color: '#ffe5a3', glow: 'rgba(255, 210, 120, 0.32)' }
    }
  ];

  const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = {
    scope: 'current', // 'current' (10 stations) | 'history' (18 milestones)
    simulateFullMoon: false,
    moodIndex: 0,
    motionEnabled: !prefersReducedMotion,
    drawerTab: 'tasks', // 'tasks' | 'plan' | 'all'
    taskFilter: 'all', // 'all' | 'pending' | 'done' | 'checkpoint'
    searchQuery: '',
    selectedIndex: 0,
    hoveredIndex: -1,
    cruising: false,
    followBoat: false,
    cruisePauseTimer: 0,
    boatT: 0,
    boatTargetT: 0,
    syncSource: '离线真源同步',
    nodes: []
  };

  // ==================== 3D MATH HELPERS ====================
  function mat4Perspective(fovRad, aspect, near, far) {
    const f = 1.0 / Math.tan(fovRad / 2);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ]);
  }

  function mat4LookAt(eye, target, up) {
    let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    let len = Math.hypot(zx, zy, zz) || 1;
    zx /= len; zy /= len; zz /= len;
    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    len = Math.hypot(xx, xy, xz) || 1;
    xx /= len; xy /= len; xz /= len;
    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;
    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
      1
    ]);
  }

  function mat4Mul(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] =
          a[0 * 4 + r] * b[c * 4 + 0] +
          a[1 * 4 + r] * b[c * 4 + 1] +
          a[2 * 4 + r] * b[c * 4 + 2] +
          a[3 * 4 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }

  function mat4TranslationRotY(tx, ty, tz, yaw, pitch, roll) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch || 0), sp = Math.sin(pitch || 0);
    const cr = Math.cos(roll || 0), sr = Math.sin(roll || 0);
    return new Float32Array([
      cy * cr + sy * sp * sr, cp * sr, -sy * cr + cy * sp * sr, 0,
      -cy * sr + sy * sp * cr, cp * cr, sy * sr + cy * sp * cr, 0,
      sy * cp, -sp, cy * cp, 0,
      tx, ty, tz, 1
    ]);
  }

  function projectToScreen(x, y, z, vp, width, height) {
    const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
    const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
    const cz = vp[2] * x + vp[6] * y + vp[10] * z + vp[14];
    const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    if (cw <= 0.05) return null;
    const ndcX = cx / cw;
    const ndcY = cy / cw;
    const ndcZ = cz / cw;
    return {
      x: (ndcX * 0.5 + 0.5) * width,
      y: (0.5 - ndcY * 0.5) * height,
      z: ndcZ,
      w: cw
    };
  }

  function hexToRgb(hex) {
    const h = String(hex || '#ecc478').replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  // ==================== WINDING MOONLIGHT RIVER SPLINE ====================
  const ISLAND_R = 13.8;
  const WATER_Y = -0.08;
  const RIVER_SAMPLES = 220;
  const riverTable = [];

  function evalRiverRaw(t) {
    // Flows from upstream north-west (-9.8, -6.5) through S-bends to full-moon harbor (+9.6, +6.2)
    const u = Math.max(0, Math.min(1, t));
    const z = -9.6 + u * 19.2;
    const x = -2.4 * Math.cos(u * Math.PI) + 4.35 * Math.sin(u * Math.PI * 2.15 - 0.35);
    const width = 1.12 + 0.48 * Math.pow(u, 1.4);
    return { x, z, width, t: u };
  }

  (function buildRiverLookup() {
    for (let i = 0; i <= RIVER_SAMPLES; i++) {
      const t = i / RIVER_SAMPLES;
      const p = evalRiverRaw(t);
      const pNext = evalRiverRaw(Math.min(1, t + 0.004));
      const pPrev = evalRiverRaw(Math.max(0, t - 0.004));
      let tx = pNext.x - pPrev.x;
      let tz = pNext.z - pPrev.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len; tz /= len;
      riverTable.push({
        t,
        x: p.x,
        z: p.z,
        width: p.width,
        tx,
        tz,
        nx: -tz,
        nz: tx
      });
    }
  })();

  function sampleRiver(t) {
    const u = Math.max(0, Math.min(1, t));
    const f = u * RIVER_SAMPLES;
    const i0 = Math.min(RIVER_SAMPLES - 1, Math.floor(f));
    const a = f - i0;
    const p0 = riverTable[i0];
    const p1 = riverTable[i0 + 1];
    return {
      t: u,
      x: p0.x + (p1.x - p0.x) * a,
      z: p0.z + (p1.z - p0.z) * a,
      width: p0.width + (p1.width - p0.width) * a,
      tx: p0.tx + (p1.tx - p0.tx) * a,
      tz: p0.tz + (p1.tz - p0.tz) * a,
      nx: p0.nx + (p1.nx - p0.nx) * a,
      nz: p0.nz + (p1.nz - p0.nz) * a
    };
  }

  function nearestRiverInfo(x, z) {
    let bestD2 = Infinity;
    let best = riverTable[0];
    for (let i = 0; i < riverTable.length; i += 2) {
      const p = riverTable[i];
      const dx = x - p.x, dz = z - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = p;
      }
    }
    const idx = Math.round(best.t * RIVER_SAMPLES);
    for (let j = Math.max(0, idx - 2); j <= Math.min(RIVER_SAMPLES, idx + 2); j++) {
      const p = riverTable[j];
      const dx = x - p.x, dz = z - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = p;
      }
    }
    return { dist: Math.sqrt(bestD2), point: best };
  }

  // Terrain heightfield taking into account river channel & flat station plazas
  function terrainHeightAt(x, z, plazas) {
    const r = Math.hypot(x, z);
    const nr = nearestRiverInfo(x, z);
    const w = nr.point.width;

    // Gentle organic hills + upstream mountain ridge
    let hill =
      0.36 +
      0.42 * Math.sin(x * 0.34 + 0.5) * Math.cos(z * 0.31 - 0.3) +
      0.26 * Math.cos((x + z) * 0.45);
    // Upstream north ridge
    const upstreamBoost = Math.max(0, (-z - 3.0) / 9.0);
    hill += upstreamBoost * upstreamBoost * 1.15;
    // Soft rim taper near outer wooden bezel
    const edgeFade = Math.max(0, Math.min(1, (ISLAND_R - 0.35 - r) / 1.8));
    let h = 0.08 + hill * edgeFade;

    // Carve smooth river valley & channel
    const bankSpan = w + 1.45;
    if (nr.dist < bankSpan) {
      const s = nr.dist / bankSpan;
      const smooth = s * s * (3 - 2 * s);
      const bed = -0.62;
      h = bed + (h - bed) * Math.pow(smooth, 1.35);
    }

    // Flatten cozy plazas around each station
    if (plazas) {
      for (let i = 0; i < plazas.length; i++) {
        const p = plazas[i];
        const d = Math.hypot(x - p.x, z - p.z);
        if (d < 2.25) {
          const blend = Math.max(0, Math.min(1, (d - 1.05) / 1.2));
          const s = blend * blend * (3 - 2 * blend);
          h = p.y * (1 - s) + h * s;
        }
      }
    }
    return h;
  }

  function terrainColorAt(x, z, h) {
    const nr = nearestRiverInfo(x, z);
    if (h < WATER_Y + 0.14 || nr.dist < nr.point.width + 0.38) {
      // Warm sandy pebble riverbank
      return [0.64, 0.56, 0.41];
    }
    if (h > 1.25) {
      // Highland sage stone / moss peak
      return [0.30, 0.46, 0.39];
    }
    const variation = 0.5 + 0.5 * Math.sin(x * 0.85) * Math.cos(z * 0.75);
    return [
      0.18 + variation * 0.07,
      0.41 + variation * 0.09,
      0.29 + variation * 0.05
    ];
  }

  // ==================== DATA NORMALIZATION FOR CURRENT & HISTORY SCOPES ====================
  function cloneStationsWithSimulation(stations, simulate) {
    return stations.map(st => {
      const tasks = st.tasks.map(t => (simulate ? { ...t, done: true } : { ...t }));
      const done = tasks.filter(t => t.done).length;
      const total = tasks.length;
      const status = done === total ? 'completed' : done > 0 ? 'in_progress' : 'pending';
      return {
        ...st,
        tasks,
        done,
        total,
        pending: total - done,
        percent: total ? Math.round((done / total) * 100) : 100,
        status
      };
    });
  }

  function buildActiveNodes() {
    if (state.scope === 'current') {
      const stations = cloneStationsWithSimulation(rawData.current.stations || [], state.simulateFullMoon);
      const frontier =
        stations.find(s => s.status === 'in_progress') ||
        stations.find(s => s.status === 'pending') ||
        null;
      return layoutNodesAlongRiver(
        stations.map((st, idx) => ({
          index: idx,
          id: st.id,
          order: idx + 1,
          codeLabel: '第 ' + (idx + 1) + ' 站',
          title: st.badge || st.title,
          fullTitle: st.title,
          subtitle: st.batch,
          biome: st.biome || 'sound-beacon',
          icon: st.icon || '../assets/art/lamp.webp',
          color: st.color || '#ecc478',
          done: st.done,
          total: st.total,
          percent: st.percent,
          status: st.status,
          isFrontier: frontier ? st.id === frontier.id : false,
          tasks: st.tasks,
          archiveLinks: null
        }))
      );
    }

    // 'history' scope: 17 archived milestones + 18th current milestone!
    const archives = rawData.archives || [];
    const curStations = cloneStationsWithSimulation(rawData.current.stations || [], state.simulateFullMoon);
    const curDone = curStations.reduce((s, x) => s + x.done, 0);
    const curTotal = curStations.reduce((s, x) => s + x.total, 0);
    const curStatus = curDone === curTotal ? 'completed' : 'in_progress';
    const curAllTasks = [];
    for (const st of curStations) {
      for (const t of st.tasks) {
        curAllTasks.push({
          ...t,
          code: t.code || st.badge
        });
      }
    }

    const biomes = [
      'post-office', 'forest-cabin', 'windmill-dock', 'clock-tower', 'sound-beacon',
      'gramophone', 'evidence-pier', 'starlight-cove', 'forest-cabin', 'tangtang-relay',
      'clock-tower', 'windmill-dock', 'forest-cabin', 'evidence-pier', 'sound-beacon',
      'starlight-cove', 'gramophone'
    ];

    const list = archives.map((a, idx) => {
      const flatTasks = [];
      for (const st of a.stations || []) {
        for (const t of st.tasks || []) flatTasks.push(t);
      }
      return {
        index: idx,
        id: a.id,
        order: idx + 1,
        codeLabel: 'M' + String(idx + 1).padStart(2, '0'),
        title: a.title.split('·')[0].trim(),
        fullTitle: a.title,
        subtitle: (a.date ? a.date + ' · ' : '') + '已归档里程碑 (' + a.slug + ')',
        biome: biomes[idx % biomes.length],
        icon: a.icon || '../assets/art/lamp.webp',
        color: '#82dfb0',
        done: a.deliveredTasks,
        total: a.deliveredTasks,
        carriedForward: a.carriedForwardTasks || 0,
        percent: 100,
        status: 'completed',
        isFrontier: false,
        tasks: flatTasks,
        archiveLinks: {
          todo: 'archive/' + a.slug + '/todo.md',
          plan: 'archive/' + a.slug + '/plan.md'
        }
      };
    });

    const cleanCurTitle = (rawData.current.title || '本轮活跃计划')
      .replace(/^月光邮局\s*[·•-]\s*/, '')
      .replace(/执行清单$/, '')
      .trim();

    list.push({
      index: list.length,
      id: 'current-round',
      order: list.length + 1,
      codeLabel: 'M' + String(list.length + 1).padStart(2, '0'),
      title: cleanCurTitle.slice(0, 14),
      fullTitle: rawData.current.title || cleanCurTitle,
      subtitle: '当前活跃迭代 · tasks/todo.md',
      biome: 'fullmoon-camp',
      icon: '../assets/art/tangtang.webp',
      color: '#ffbe55',
      done: curDone,
      total: curTotal,
      percent: curTotal ? Math.round((curDone / curTotal) * 100) : 100,
      status: curStatus,
      isFrontier: curStatus !== 'completed',
      tasks: curAllTasks,
      archiveLinks: {
        todo: 'todo.md',
        plan: 'plan.md'
      }
    });

    return layoutNodesAlongRiver(list);
  }

  function layoutNodesAlongRiver(items) {
    const count = items.length;
    return items.map((item, i) => {
      const riverT = count <= 1 ? 0.5 : 0.06 + (i / (count - 1)) * 0.88;
      const rp = sampleRiver(riverT);
      const side = i % 2 === 0 ? 1 : -1;
      const offset = rp.width + 1.48 + (count > 12 ? (i % 3) * 0.22 : 0.15);
      let px = rp.x + rp.nx * side * offset;
      let pz = rp.z + rp.nz * side * offset;
      // Keep comfortably inside circular island bezel
      const dist = Math.hypot(px, pz);
      if (dist > ISLAND_R - 2.1) {
        const s = (ISLAND_R - 2.1) / dist;
        px *= s;
        pz *= s;
      }
      const dockX = rp.x + rp.nx * side * (rp.width + 0.12);
      const dockZ = rp.z + rp.nz * side * (rp.width + 0.12);
      const py = 0.28 + (1 - riverT) * 0.24;
      const facingYaw = Math.atan2(rp.x - px, rp.z - pz);
      return {
        ...item,
        riverT,
        side,
        x: px,
        y: py,
        z: pz,
        dockX,
        dockZ,
        boatX: rp.x + rp.nx * side * (rp.width * 0.36),
        boatZ: rp.z + rp.nz * side * (rp.width * 0.36),
        facingYaw,
        topY: py + 2.35
      };
    });
  }

  // ==================== PROCEDURAL 3D MESH BUILDER ====================
  function createMeshBuilder() {
    const positions = [];
    const normals = [];
    const colors = [];
    const glows = [];
    const indices = [];
    let vertCount = 0;

    function pushVertex(px, py, pz, nx, ny, nz, r, g, b, glow) {
      positions.push(px, py, pz);
      normals.push(nx, ny, nz);
      colors.push(r, g, b);
      glows.push(glow || 0);
      return vertCount++;
    }

    function addQuad(v0, v1, v2, v3, col, glow) {
      const ux = v1[0] - v0[0], uy = v1[1] - v0[1], uz = v1[2] - v0[2];
      const vx = v3[0] - v0[0], vy = v3[1] - v0[1], vz = v3[2] - v0[2];
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      const i0 = pushVertex(v0[0], v0[1], v0[2], nx, ny, nz, col[0], col[1], col[2], glow);
      const i1 = pushVertex(v1[0], v1[1], v1[2], nx, ny, nz, col[0], col[1], col[2], glow);
      const i2 = pushVertex(v2[0], v2[1], v2[2], nx, ny, nz, col[0], col[1], col[2], glow);
      const i3 = pushVertex(v3[0], v3[1], v3[2], nx, ny, nz, col[0], col[1], col[2], glow);
      indices.push(i0, i1, i2, i0, i2, i3);
    }

    function addBox(cx, cy, cz, sx, sy, sz, yaw, col, glow, pitch) {
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const cyaw = Math.cos(yaw || 0), syaw = Math.sin(yaw || 0);
      const cp = Math.cos(pitch || 0), sp = Math.sin(pitch || 0);
      function xf(lx, ly, lz) {
        const y1 = ly * cp - lz * sp;
        const z1 = ly * sp + lz * cp;
        return [
          cx + lx * cyaw + z1 * syaw,
          cy + y1,
          cz - lx * syaw + z1 * cyaw
        ];
      }
      const p000 = xf(-hx, -hy, -hz), p100 = xf(hx, -hy, -hz), p101 = xf(hx, -hy, hz), p001 = xf(-hx, -hy, hz);
      const p010 = xf(-hx, hy, -hz),  p110 = xf(hx, hy, -hz),  p111 = xf(hx, hy, hz),  p011 = xf(-hx, hy, hz);
      addQuad(p010, p011, p111, p110, col, glow); // top
      addQuad(p000, p100, p101, p001, col, glow); // bottom
      addQuad(p001, p101, p111, p011, col, glow); // front
      addQuad(p100, p000, p010, p110, col, glow); // back
      addQuad(p101, p100, p110, p111, col, glow); // right
      addQuad(p000, p001, p011, p010, col, glow); // left
    }

    function addFrustum(cx, baseY, cz, rBot, rTop, height, segs, col, glow, capTop, capBot) {
      const y0 = baseY;
      const y1 = baseY + height;
      const slopeY = (rBot - rTop) / (height || 0.001);
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);
        const nl0 = Math.hypot(c0, slopeY, s0) || 1;
        const nl1 = Math.hypot(c1, slopeY, s1) || 1;
        const v0 = pushVertex(cx + c0 * rBot, y0, cz + s0 * rBot, c0 / nl0, slopeY / nl0, s0 / nl0, col[0], col[1], col[2], glow);
        const v1 = pushVertex(cx + c1 * rBot, y0, cz + s1 * rBot, c1 / nl1, slopeY / nl1, s1 / nl1, col[0], col[1], col[2], glow);
        const v2 = pushVertex(cx + c1 * rTop, y1, cz + s1 * rTop, c1 / nl1, slopeY / nl1, s1 / nl1, col[0], col[1], col[2], glow);
        const v3 = pushVertex(cx + c0 * rTop, y1, cz + s0 * rTop, c0 / nl0, slopeY / nl0, s0 / nl0, col[0], col[1], col[2], glow);
        indices.push(v0, v3, v2, v0, v2, v1);
      }
      if (capTop !== false && rTop > 0.001) {
        const center = pushVertex(cx, y1, cz, 0, 1, 0, col[0], col[1], col[2], glow);
        for (let i = 0; i < segs; i++) {
          const a0 = (i / segs) * Math.PI * 2;
          const a1 = ((i + 1) / segs) * Math.PI * 2;
          const p0 = pushVertex(cx + Math.cos(a0) * rTop, y1, cz + Math.sin(a0) * rTop, 0, 1, 0, col[0], col[1], col[2], glow);
          const p1 = pushVertex(cx + Math.cos(a1) * rTop, y1, cz + Math.sin(a1) * rTop, 0, 1, 0, col[0], col[1], col[2], glow);
          indices.push(center, p0, p1);
        }
      }
      if (capBot && rBot > 0.001) {
        const center = pushVertex(cx, y0, cz, 0, -1, 0, col[0], col[1], col[2], glow);
        for (let i = 0; i < segs; i++) {
          const a0 = (i / segs) * Math.PI * 2;
          const a1 = ((i + 1) / segs) * Math.PI * 2;
          const p0 = pushVertex(cx + Math.cos(a0) * rBot, y0, cz + Math.sin(a0) * rBot, 0, -1, 0, col[0], col[1], col[2], glow);
          const p1 = pushVertex(cx + Math.cos(a1) * rBot, y0, cz + Math.sin(a1) * rBot, 0, -1, 0, col[0], col[1], col[2], glow);
          indices.push(center, p1, p0);
        }
      }
    }

    return {
      pushVertex,
      addQuad,
      addBox,
      addFrustum,
      pushIndex(a, b, c) {
        indices.push(a, b, c);
      },
      build() {
        return {
          positions: new Float32Array(positions),
          normals: new Float32Array(normals),
          colors: new Float32Array(colors),
          glows: new Float32Array(glows),
          indices: vertCount > 65535 ? new Uint32Array(indices) : new Uint16Array(indices),
          isUint32: vertCount > 65535,
          indexCount: indices.length
        };
      }
    };
  }

  // ==================== BUILD 3D DIORAMA WORLD GEOMETRY ====================
  function buildWorldMeshes(nodes) {
    const mb = createMeshBuilder();
    const rotorMb = createMeshBuilder(); // Animated windmill rotors!
    const rotorAnchors = [];

    // 1. Carved Walnut & Antique Brass Turntable Platter
    mb.addFrustum(0, -1.65, 0, ISLAND_R + 0.95, ISLAND_R + 0.72, 0.75, 72, [0.23, 0.15, 0.09], 0, true, true);
    mb.addFrustum(0, -0.90, 0, ISLAND_R + 0.72, ISLAND_R + 0.42, 0.52, 72, [0.33, 0.21, 0.13], 0, true, false);
    // Brass bevel ring
    mb.addFrustum(0, -0.38, 0, ISLAND_R + 0.45, ISLAND_R + 0.18, 0.22, 72, [0.77, 0.61, 0.34], 0.12, true, false);
    // Inner earth rim wall
    mb.addFrustum(0, -0.65, 0, ISLAND_R + 0.05, ISLAND_R, 0.78, 72, [0.28, 0.22, 0.15], 0, false, false);

    // Compass notches on brass rim (N / S / E / W)
    mb.addBox(0, -0.22, -ISLAND_R - 0.30, 0.55, 0.18, 0.35, 0, [0.95, 0.80, 0.46], 0.35);
    mb.addBox(0, -0.24, ISLAND_R + 0.28, 0.32, 0.14, 0.28, 0, [0.72, 0.57, 0.32], 0.1);
    mb.addBox(ISLAND_R + 0.28, -0.24, 0, 0.28, 0.14, 0.32, 0, [0.72, 0.57, 0.32], 0.1);
    mb.addBox(-ISLAND_R - 0.28, -0.24, 0, 0.28, 0.14, 0.32, 0, [0.72, 0.57, 0.32], 0.1);

    // 2. Polar Subdivided Mossy Terrain Heightmap (smooth circular boundary!)
    const RINGS = 44;
    const SEGS = 84;
    const gridIdx = [];
    const eps = 0.18;
    for (let ir = 0; ir <= RINGS; ir++) {
      const row = [];
      const rad = (ir / RINGS) * ISLAND_R;
      for (let is = 0; is < SEGS; is++) {
        const ang = (is / SEGS) * Math.PI * 2;
        const x = Math.cos(ang) * rad;
        const z = Math.sin(ang) * rad;
        const y = terrainHeightAt(x, z, nodes);
        const hx = terrainHeightAt(x + eps, z, nodes) - terrainHeightAt(x - eps, z, nodes);
        const hz = terrainHeightAt(x, z + eps, nodes) - terrainHeightAt(x, z - eps, nodes);
        let nx = -hx / (2 * eps), ny = 1, nz = -hz / (2 * eps);
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        const col = terrainColorAt(x, z, y);
        row.push(mb.pushVertex(x, y, z, nx, ny, nz, col[0], col[1], col[2], 0));
      }
      gridIdx.push(row);
    }
    for (let ir = 0; ir < RINGS; ir++) {
      for (let is = 0; is < SEGS; is++) {
        const nextS = (is + 1) % SEGS;
        const a = gridIdx[ir][is];
        const b = gridIdx[ir][nextS];
        const c = gridIdx[ir + 1][nextS];
        const d = gridIdx[ir + 1][is];
        mb.pushIndex(a, d, c);
        mb.pushIndex(a, c, b);
      }
    }

    // 3. Arched Wooden Moon Footbridge across the center bend (t = 0.50)
    const bp = sampleRiver(0.50);
    const bridgeAngle = Math.atan2(bp.nx, bp.nz);
    const bridgeSpan = (bp.width + 0.55) * 2;
    const archSteps = 9;
    for (let s = 0; s < archSteps; s++) {
      const u = (s + 0.5) / archSteps - 0.5;
      const dist = u * bridgeSpan;
      const archY = WATER_Y + 0.25 + Math.cos(u * Math.PI) * 0.58;
      const bx = bp.x + bp.nx * dist;
      const bz = bp.z + bp.nz * dist;
      mb.addBox(bx, archY, bz, 0.72, 0.09, (bridgeSpan / archSteps) * 0.96, bridgeAngle, [0.58, 0.39, 0.22], 0);
      // Handrail posts
      for (const railSide of [-0.31, 0.31]) {
        const rx = bx + bp.tx * railSide;
        const rz = bz + bp.tz * railSide;
        mb.addBox(rx, archY + 0.22, rz, 0.06, 0.38, 0.06, bridgeAngle, [0.48, 0.31, 0.17], 0);
      }
    }
    // Bridge lantern at apex
    mb.addFrustum(bp.x + bp.tx * 0.34, WATER_Y + 1.18, bp.z + bp.tz * 0.34, 0.09, 0.09, 0.18, 8, [1.0, 0.88, 0.52], 0.95);

    // 4. Build Each Station's Plaza, Wooden Pier, Mooring Bollards & Custom 3D Landmark!
    nodes.forEach((node) => {
      const isLit = node.status === 'completed';
      const isActive = node.status === 'in_progress';
      const glowLevel = isLit ? 0.96 : isActive ? 0.88 : 0.08;
      const lanternColor = isLit ? [1.0, 0.88, 0.50] : isActive ? [1.0, 0.62, 0.25] : [0.34, 0.44, 0.48];
      const accentRgb = hexToRgb(node.color);
      const baseCol = isLit ? [0.92, 0.87, 0.76] : isActive ? [0.90, 0.82, 0.68] : [0.48, 0.54, 0.56];
      const roofCol = isLit
        ? [accentRgb[0] * 0.82, accentRgb[1] * 0.65, accentRgb[2] * 0.48]
        : isActive
          ? [0.85, 0.46, 0.24]
          : [0.30, 0.38, 0.40];

      // Cobblestone & timber circular plaza
      mb.addFrustum(node.x, node.y - 0.18, node.z, 1.18, 1.06, 0.22, 18, [0.54, 0.48, 0.39], 0);
      mb.addFrustum(node.x, node.y + 0.04, node.z, 1.04, 1.00, 0.05, 18, isLit ? [0.78, 0.66, 0.44] : [0.46, 0.46, 0.44], isLit ? 0.12 : 0);

      // Wooden Pier extending from plaza out over the river
      const dx = node.dockX - node.x;
      const dz = node.dockZ - node.z;
      const pierLen = Math.hypot(dx, dz);
      const pierYaw = Math.atan2(dx, dz);
      const midX = (node.x + node.dockX) * 0.5;
      const midZ = (node.z + node.dockZ) * 0.5;
      const pierY = WATER_Y + 0.26;
      mb.addBox(midX, pierY, midZ, 0.58, 0.08, pierLen + 0.3, pierYaw, [0.55, 0.37, 0.21], 0);
      // Pier pilings & dock bollard lamp
      mb.addFrustum(node.dockX, WATER_Y - 0.45, node.dockZ, 0.07, 0.07, 0.82, 8, [0.38, 0.25, 0.14], 0);
      const postX = node.dockX + Math.cos(pierYaw) * 0.22;
      const postZ = node.dockZ - Math.sin(pierYaw) * 0.22;
      mb.addFrustum(postX, pierY + 0.04, postZ, 0.05, 0.04, 0.42, 8, [0.36, 0.24, 0.14], 0);
      mb.addFrustum(postX, pierY + 0.45, postZ, 0.08, 0.07, 0.13, 8, lanternColor, glowLevel);

      const by = node.y + 0.09;
      const biome = node.biome;

      if (biome === 'post-office') {
        // Warm Post Office Lodge + Postbox
        mb.addBox(node.x, by + 0.45, node.z, 1.15, 0.90, 0.95, node.facingYaw, baseCol, 0);
        mb.addFrustum(node.x, by + 0.88, node.z, 0.95, 0.06, 0.68, 4, [0.68, 0.30, 0.22], 0);
        // Glowing windows
        mb.addBox(node.x, by + 0.46, node.z, 1.18, 0.28, 0.48, node.facingYaw, lanternColor, glowLevel);
        // Little red mailbox
        const mx = node.x + Math.sin(node.facingYaw) * 0.72;
        const mz = node.z + Math.cos(node.facingYaw) * 0.72;
        mb.addFrustum(mx, by, mz, 0.04, 0.04, 0.35, 6, [0.35, 0.24, 0.14], 0);
        mb.addBox(mx, by + 0.42, mz, 0.18, 0.22, 0.16, node.facingYaw, [0.82, 0.26, 0.20], 0.15);
        node.topY = by + 1.75;
      } else if (biome === 'clock-tower') {
        // Square Timber Bell & Clock Tower
        mb.addBox(node.x, by + 0.72, node.z, 0.74, 1.44, 0.74, node.facingYaw, baseCol, 0);
        mb.addBox(node.x, by + 1.12, node.z, 0.80, 0.32, 0.42, node.facingYaw, lanternColor, glowLevel);
        mb.addBox(node.x, by + 1.12, node.z, 0.42, 0.32, 0.80, node.facingYaw, lanternColor, glowLevel);
        mb.addFrustum(node.x, by + 1.44, node.z, 0.64, 0.03, 0.78, 4, roofCol, 0);
        node.topY = by + 2.38;
      } else if (biome === 'windmill-dock') {
        // 4-Blade Windmill Lighthouse (symbolizing 4-choice anti-leak matrix!)
        mb.addFrustum(node.x, by, node.z, 0.56, 0.36, 1.45, 12, baseCol, 0);
        mb.addFrustum(node.x, by + 1.45, node.z, 0.42, 0.05, 0.48, 12, roofCol, 0);
        mb.addFrustum(node.x, by + 1.12, node.z, 0.43, 0.40, 0.22, 12, lanternColor, glowLevel);
        const hubX = node.x + Math.sin(node.facingYaw) * 0.42;
        const hubY = by + 1.25;
        const hubZ = node.z + Math.cos(node.facingYaw) * 0.42;
        rotorAnchors.push({ x: hubX, y: hubY, z: hubZ, yaw: node.facingYaw, lit: isLit || isActive });
        node.topY = by + 2.25;
      } else if (biome === 'forest-cabin') {
        // Cozy A-Frame Woodland Cabin + Crate stack
        mb.addBox(node.x, by + 0.38, node.z, 1.05, 0.76, 0.88, node.facingYaw, baseCol, 0);
        mb.addFrustum(node.x, by + 0.74, node.z, 0.88, 0.08, 0.72, 4, [0.34, 0.55, 0.32], 0);
        mb.addBox(node.x, by + 0.38, node.z, 1.08, 0.25, 0.38, node.facingYaw, lanternColor, glowLevel);
        // Fruit crates beside cabin
        mb.addBox(node.x + 0.58, by + 0.14, node.z - 0.35, 0.26, 0.26, 0.26, 0.3, [0.76, 0.52, 0.25], 0);
        mb.addFrustum(node.x + 0.58, by + 0.28, node.z - 0.35, 0.10, 0.08, 0.10, 8, [0.92, 0.28, 0.22], 0.2);
        node.topY = by + 1.68;
      } else if (biome === 'gramophone') {
        // Bilingual Gramophone Pavilion with Golden Horn
        mb.addFrustum(node.x, by, node.z, 0.62, 0.54, 0.78, 8, baseCol, 0);
        mb.addFrustum(node.x, by + 0.78, node.z, 0.68, 0.48, 0.14, 8, [0.46, 0.31, 0.58], 0);
        mb.addFrustum(node.x, by + 0.92, node.z, 0.12, 0.22, 0.42, 12, [0.88, 0.70, 0.30], 0.3);
        mb.addFrustum(node.x, by + 1.32, node.z, 0.22, 0.56, 0.46, 14, lanternColor, glowLevel);
        node.topY = by + 2.02;
      } else if (biome === 'fullmoon-camp') {
        // Full Moon Family Playtest Camp: Expedition Tent + Glowing Campfire!
        const tx = node.x - Math.sin(node.facingYaw) * 0.26;
        const tz = node.z - Math.cos(node.facingYaw) * 0.26;
        mb.addFrustum(tx, by, tz, 0.72, 0.05, 1.08, 6, isLit ? [0.95, 0.76, 0.36] : [0.92, 0.54, 0.28], 0.18);
        const fx = node.x + Math.sin(node.facingYaw) * 0.52;
        const fz = node.z + Math.cos(node.facingYaw) * 0.52;
        mb.addFrustum(fx, by, fz, 0.28, 0.22, 0.10, 8, [0.36, 0.24, 0.14], 0);
        mb.addFrustum(fx, by + 0.08, fz, 0.20, 0.02, 0.42, 7, [1.0, 0.66, 0.22], 0.98);
        // Celebration banner mast
        mb.addFrustum(node.x + 0.52, by, node.z + 0.32, 0.04, 0.03, 1.65, 6, [0.85, 0.68, 0.38], 0);
        mb.addBox(node.x + 0.70, by + 1.48, node.z + 0.32, 0.36, 0.22, 0.04, 0, lanternColor, glowLevel);
        node.topY = by + 1.88;
      } else {
        // Classic Moonlight Striped Lighthouse Tower
        mb.addFrustum(node.x, by, node.z, 0.54, 0.44, 0.58, 14, baseCol, 0);
        mb.addFrustum(node.x, by + 0.58, node.z, 0.44, 0.36, 0.54, 14, roofCol, 0);
        mb.addFrustum(node.x, by + 1.12, node.z, 0.36, 0.31, 0.44, 14, baseCol, 0);
        // Balcony gallery
        mb.addFrustum(node.x, by + 1.54, node.z, 0.44, 0.44, 0.08, 14, [0.32, 0.26, 0.20], 0);
        // Glowing lantern glass chamber
        mb.addFrustum(node.x, by + 1.62, node.z, 0.27, 0.27, 0.36, 12, lanternColor, glowLevel);
        // Copper cupola cap & finial
        mb.addFrustum(node.x, by + 1.98, node.z, 0.34, 0.02, 0.34, 12, roofCol, 0);
        node.topY = by + 2.46;
      }
      node.lanternY = node.topY - 0.55;
    });

    // Build reusable 4-blade rotor mesh centered at origin
    rotorMb.addFrustum(0, -0.06, 0, 0.10, 0.10, 0.14, 8, [0.42, 0.28, 0.15], 0);
    for (let b = 0; b < 4; b++) {
      const ang = (b * Math.PI) / 2;
      const cx = Math.cos(ang) * 0.42;
      const cy = Math.sin(ang) * 0.42;
      rotorMb.addBox(cx, cy, 0.04, b % 2 === 0 ? 0.68 : 0.16, b % 2 === 0 ? 0.16 : 0.68, 0.03, 0, [0.96, 0.90, 0.74], 0.22);
    }

    // 5. Scatter ~115 Handcrafted Felt Pine & Round Woodland Trees across hills
    let seed = 1337;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }

    let treesPlaced = 0;
    for (let attempt = 0; attempt < 900 && treesPlaced < 118; attempt++) {
      const ang = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * (ISLAND_R - 1.15);
      const tx = Math.cos(ang) * rad;
      const tz = Math.sin(ang) * rad;
      const nr = nearestRiverInfo(tx, tz);
      if (nr.dist < nr.point.width + 0.95) continue;
      let tooClose = false;
      for (let i = 0; i < nodes.length; i++) {
        if (Math.hypot(tx - nodes[i].x, tz - nodes[i].z) < 1.62) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const ty = terrainHeightAt(tx, tz, nodes);
      const scale = 0.68 + rand() * 0.62;
      const tint = rand();
      const foliage1 = [0.14 + tint * 0.07, 0.38 + tint * 0.12, 0.28 + tint * 0.06];
      const foliage2 = [0.18 + tint * 0.08, 0.45 + tint * 0.12, 0.32 + tint * 0.06];
      // Trunk
      mb.addFrustum(tx, ty - 0.05, tz, 0.08 * scale, 0.06 * scale, 0.34 * scale, 6, [0.36, 0.24, 0.15], 0);
      if (attempt % 5 === 0) {
        // Cozy round felt deciduous tree
        mb.addFrustum(tx, ty + 0.25 * scale, tz, 0.36 * scale, 0.46 * scale, 0.32 * scale, 8, foliage1, 0);
        mb.addFrustum(tx, ty + 0.57 * scale, tz, 0.46 * scale, 0.14 * scale, 0.36 * scale, 8, foliage2, 0);
      } else {
        // Classic 3-tier Moonlight Forest pine tree
        mb.addFrustum(tx, ty + 0.22 * scale, tz, 0.46 * scale, 0.08 * scale, 0.55 * scale, 7, foliage1, 0);
        mb.addFrustum(tx, ty + 0.55 * scale, tz, 0.36 * scale, 0.06 * scale, 0.48 * scale, 7, foliage2, 0);
        mb.addFrustum(tx, ty + 0.85 * scale, tz, 0.25 * scale, 0.02 * scale, 0.40 * scale, 7, foliage2, 0);
      }
      treesPlaced++;
    }

    return {
      staticMesh: mb.build(),
      rotorMesh: rotorMb.build(),
      rotorAnchors
    };
  }

  // Build Tangtang's 3D Wooden Post Boat mesh centered at (0, 0, 0)
  function buildBoatMesh() {
    const mb = createMeshBuilder();
    // Mahogany hull & bow/stern tapers
    mb.addBox(0, 0.10, 0, 0.52, 0.18, 0.92, 0, [0.56, 0.33, 0.17], 0);
    mb.addFrustum(0, 0.05, 0.56, 0.26, 0.04, 0.20, 4, [0.50, 0.29, 0.15], 0);
    mb.addFrustum(0, 0.05, -0.54, 0.24, 0.06, 0.18, 4, [0.50, 0.29, 0.15], 0);
    // Cream inner deck & brass trim
    mb.addBox(0, 0.20, 0, 0.42, 0.05, 0.80, 0, [0.95, 0.88, 0.72], 0);
    // Mailbag parcel & wooden bench
    mb.addBox(0, 0.28, -0.14, 0.38, 0.12, 0.20, 0, [0.76, 0.56, 0.30], 0);
    mb.addBox(0.05, 0.30, 0.12, 0.24, 0.20, 0.22, 0.25, [0.88, 0.34, 0.26], 0.15);
    // Glowing golden bow lantern post!
    mb.addFrustum(0, 0.20, 0.46, 0.025, 0.025, 0.34, 6, [0.40, 0.28, 0.14], 0);
    mb.addFrustum(0, 0.52, 0.46, 0.075, 0.065, 0.13, 8, [1.0, 0.90, 0.50], 1.0);
    return mb.build();
  }

  // Build River Water Ribbon mesh with riverT & crossU attributes
  function buildWaterRibbon() {
    const positions = [];
    const uvs = [];
    const indices = [];
    const STEPS = 180;
    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS;
      const rp = sampleRiver(t);
      const w = rp.width + 0.32;
      positions.push(rp.x - rp.nx * w, WATER_Y, rp.z - rp.nz * w);
      uvs.push(t, -1);
      positions.push(rp.x, WATER_Y, rp.z);
      uvs.push(t, 0);
      positions.push(rp.x + rp.nx * w, WATER_Y, rp.z + rp.nz * w);
      uvs.push(t, 1);
    }
    for (let i = 0; i < STEPS; i++) {
      const b = i * 3;
      indices.push(b, b + 1, b + 4, b, b + 4, b + 3);
      indices.push(b + 1, b + 2, b + 5, b + 1, b + 5, b + 4);
    }
    return {
      positions: new Float32Array(positions),
      uvs: new Float32Array(uvs),
      indices: new Uint16Array(indices),
      indexCount: indices.length
    };
  }

  // ==================== WEBGL RENDERER (WITH 2D CANVAS FALLBACK) ====================
  const canvas = document.getElementById('dioramaCanvas');
  const stagePanel = document.getElementById('stagePanel');
  const pinLayer = document.getElementById('pinLayer');

  let gl = null;
  try {
    gl = canvas.getContext('webgl', { antialias: true, alpha: true }) ||
         canvas.getContext('experimental-webgl', { antialias: true, alpha: true });
  } catch (_) {
    gl = null;
  }
  const ctx2d = gl ? null : canvas.getContext('2d');
  if (gl) gl.getExtension('OES_element_index_uint');

  // Camera state
  const camera = {
    yaw: 0.54,
    pitch: 0.66,
    radius: 26.8,
    target: [0.3, 0.1, -0.2],
    goalYaw: 0.54,
    goalPitch: 0.66,
    goalRadius: 26.8,
    goalTarget: [0.3, 0.1, -0.2],
    autoRotate: false
  };

  function compileShader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn('Shader compile error:', gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  function createProgram(vsSrc, fsSrc) {
    const vs = compileShader(gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.warn('Program link error:', gl.getProgramInfoLog(p));
      return null;
    }
    return p;
  }

  let glRes = null;
  if (gl) {
    const solidVS = `
      precision mediump float;
      attribute vec3 aPos;
      attribute vec3 aNormal;
      attribute vec3 aColor;
      attribute float aGlow;
      uniform mat4 uVP;
      uniform mat4 uModel;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vColor;
      varying float vGlow;
      void main() {
        vec4 wp = uModel * vec4(aPos, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz) * aNormal);
        vColor = aColor;
        vGlow = aGlow;
        gl_Position = uVP * wp;
      }
    `;

    const solidFS = `
      precision mediump float;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying vec3 vColor;
      varying float vGlow;
      uniform vec3 uMoonDir;
      uniform vec3 uSunColor;
      uniform vec3 uAmbTop;
      uniform vec3 uAmbBot;
      uniform vec3 uEye;
      uniform vec3 uBoatLight;
      uniform vec3 uFocusLight;
      uniform float uTime;
      void main() {
        vec3 N = normalize(vNormal);
        float hemi = N.y * 0.5 + 0.5;
        vec3 ambient = mix(uAmbBot, uAmbTop, hemi);
        float ndl = max(dot(N, normalize(uMoonDir)), 0.0);
        vec3 lit = vColor * (ambient + uSunColor * ndl * 0.78);

        // Warm dynamic glow from Tangtang's post boat lantern
        vec3 toBoat = uBoatLight - vWorldPos;
        float dBoat = length(toBoat);
        float attBoat = 1.0 / (1.0 + 0.28 * dBoat * dBoat);
        lit += vColor * vec3(1.0, 0.78, 0.38) * attBoat * 0.95;

        // Warm dynamic spotlight around selected/frontier lighthouse
        vec3 toFocus = uFocusLight - vWorldPos;
        float dFocus = length(toFocus);
        float attFocus = 1.0 / (1.0 + 0.14 * dFocus * dFocus);
        lit += vColor * vec3(1.0, 0.82, 0.45) * attFocus * 0.65;

        // Subtle rim moonlight
        vec3 V = normalize(uEye - vWorldPos);
        float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        lit += uSunColor * rim * 0.14;

        // Emissive lantern crystal / campfire / beacon glow
        float pulse = 0.92 + 0.08 * sin(uTime * 3.4 + vWorldPos.x);
        vec3 finalCol = mix(lit, vColor * 1.28 * pulse, clamp(vGlow, 0.0, 1.0));
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `;

    const waterVS = `
      precision mediump float;
      attribute vec3 aPos;
      attribute vec2 aUV;
      uniform mat4 uVP;
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec2 vUV;
      void main() {
        vec3 p = aPos;
        p.y += sin(uTime * 2.2 + aUV.x * 26.0 + aUV.y * 3.0) * 0.022;
        vWorldPos = p;
        vUV = aUV;
        gl_Position = uVP * vec4(p, 1.0);
      }
    `;

    const waterFS = `
      precision mediump float;
      varying vec3 vWorldPos;
      varying vec2 vUV;
      uniform float uTime;
      uniform float uProgressT;
      uniform vec3 uWaterDeep;
      uniform vec3 uWaterShallow;
      uniform vec3 uBoatLight;
      void main() {
        float bank = abs(vUV.y);
        vec3 base = mix(uWaterDeep, uWaterShallow, pow(bank, 1.4));

        // Animated water ripples
        float wave = sin(vUV.x * 48.0 - uTime * 2.6 + sin(vUV.y * 5.0)) * 0.5 + 0.5;
        base += vec3(0.08, 0.14, 0.15) * pow(wave, 3.0) * (1.0 - bank * 0.6);

        // Golden illuminated route along completed portion of Moonlight River!
        float litMask = 1.0 - smoothstep(uProgressT - 0.03, uProgressT + 0.035, vUV.x);
        float centerThread = exp(-bank * bank * 6.5);
        base += vec3(0.95, 0.76, 0.34) * litMask * centerThread * (0.34 + 0.12 * sin(uTime * 3.0 - vUV.x * 30.0));

        // Boat lantern reflection on water surface
        float dBoat = length(uBoatLight.xz - vWorldPos.xz);
        float boatGlow = exp(-dBoat * dBoat * 0.55);
        base += vec3(1.0, 0.86, 0.48) * boatGlow * 0.65;

        // Shoreline foam
        float foam = smoothstep(0.84, 0.99, bank);
        base = mix(base, vec3(0.78, 0.90, 0.86), foam * 0.35);

        gl_FragColor = vec4(base, 0.88);
      }
    `;

    const fireflyVS = `
      precision mediump float;
      attribute vec3 aSeed;
      uniform mat4 uVP;
      uniform float uTime;
      varying float vTwinkle;
      void main() {
        float t = uTime * (0.35 + aSeed.z * 0.35) + aSeed.x * 12.0;
        float ang = aSeed.x * 6.28318 + sin(t * 0.7) * 0.35;
        float rad = 1.5 + aSeed.y * 11.2;
        vec3 pos = vec3(
          cos(ang) * rad,
          0.45 + aSeed.z * 2.4 + sin(t * 1.6) * 0.32,
          sin(ang) * rad
        );
        vTwinkle = 0.45 + 0.55 * sin(t * 2.8 + aSeed.y * 9.0);
        gl_Position = uVP * vec4(pos, 1.0);
        gl_PointSize = (3.0 + aSeed.z * 4.5) * (0.7 + 0.5 * vTwinkle);
      }
    `;

    const fireflyFS = `
      precision mediump float;
      varying float vTwinkle;
      void main() {
        vec2 c = gl_PointCoord - vec2(0.5);
        float r = length(c) * 2.0;
        if (r > 1.0) discard;
        float alpha = pow(1.0 - r, 2.0) * vTwinkle;
        gl_FragColor = vec4(1.0, 0.91, 0.56, alpha);
      }
    `;

    const solidProg = createProgram(solidVS, solidFS);
    const waterProg = createProgram(waterVS, waterFS);
    const fireflyProg = createProgram(fireflyVS, fireflyFS);

    function uploadMesh(mesh) {
      const posBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);

      const normBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);

      const colBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, colBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.colors, gl.STATIC_DRAW);

      const glowBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, glowBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.glows, gl.STATIC_DRAW);

      const idxBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

      return {
        posBuf,
        normBuf,
        colBuf,
        glowBuf,
        idxBuf,
        indexCount: mesh.indexCount,
        indexType: mesh.isUint32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT
      };
    }

    const waterData = buildWaterRibbon();
    const wPosBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, wPosBuf);
    gl.bufferData(gl.ARRAY_BUFFER, waterData.positions, gl.STATIC_DRAW);
    const wUvBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, wUvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, waterData.uvs, gl.STATIC_DRAW);
    const wIdxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, wIdxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, waterData.indices, gl.STATIC_DRAW);

    const fireflySeeds = new Float32Array(75 * 3);
    for (let i = 0; i < 75 * 3; i++) {
      fireflySeeds[i] = ((i * 7919 + 104729) % 10000) / 10000;
    }
    const ffBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, ffBuf);
    gl.bufferData(gl.ARRAY_BUFFER, fireflySeeds, gl.STATIC_DRAW);

    glRes = {
      solidProg,
      waterProg,
      fireflyProg,
      uploadMesh,
      worldBufs: null,
      rotorBufs: null,
      rotorAnchors: [],
      boatBufs: uploadMesh(buildBoatMesh()),
      water: { wPosBuf, wUvBuf, wIdxBuf, count: waterData.indexCount },
      fireflies: { buf: ffBuf, count: 75 }
    };
  }

  function rebuild3DWorld() {
    state.nodes = buildActiveNodes();
    const frontierIdx = state.nodes.findIndex(n => n.isFrontier);
    const defaultIdx = frontierIdx >= 0 ? frontierIdx : state.nodes.length - 1;
    if (state.selectedIndex >= state.nodes.length || state.selectedIndex < 0) {
      state.selectedIndex = Math.max(0, defaultIdx);
    }

    if (gl && glRes) {
      const built = buildWorldMeshes(state.nodes);
      if (glRes.worldBufs) {
        gl.deleteBuffer(glRes.worldBufs.posBuf);
        gl.deleteBuffer(glRes.worldBufs.normBuf);
        gl.deleteBuffer(glRes.worldBufs.colBuf);
        gl.deleteBuffer(glRes.worldBufs.glowBuf);
        gl.deleteBuffer(glRes.worldBufs.idxBuf);
      }
      glRes.worldBufs = glRes.uploadMesh(built.staticMesh);
      if (!glRes.rotorBufs) glRes.rotorBufs = glRes.uploadMesh(built.rotorMesh);
      glRes.rotorAnchors = built.rotorAnchors;
    }

    rebuildFloatingPins();
    rebuildScrubberDots();
    updateTopSummary();
    renderInspector();
  }

  // ==================== FLOATING 3D PROJECTED HTML PINS ====================
  let pinElements = [];
  let boatPinEl = null;

  function rebuildFloatingPins() {
    pinLayer.replaceChildren();
    pinElements = state.nodes.map((node, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className =
        'station-pin status-' + node.status +
        (idx === state.selectedIndex ? ' is-selected' : '') +
        (node.isFrontier ? ' is-frontier' : '');
      btn.dataset.index = String(idx);
      const statusIcon = node.status === 'completed' ? '✦' : node.status === 'in_progress' ? '☾' : '○';
      const isFinaleCelebration = state.simulateFullMoon && idx === state.nodes.length - 1 && node.status === 'completed';
      const frontierBadge = node.isFrontier
        ? '<span class="pin-badge-tag">当前前线</span>'
        : isFinaleCelebration
          ? '<span class="pin-badge-tag celeb">满月收官</span>'
          : '';
      btn.innerHTML =
        '<div class="pin-card">' +
          frontierBadge +
          '<span class="pin-avatar"><img src="' + node.icon + '" alt=""></span>' +
          '<span class="pin-short">' + node.codeLabel + '</span>' +
          '<span class="pin-meta">' +
            '<span class="pin-title">' + node.codeLabel + ' · ' + node.title + '</span>' +
            '<span class="pin-count">' + statusIcon + ' ' + node.done + '/' + node.total + ' (' + node.percent + '%)</span>' +
          '</span>' +
        '</div>' +
        '<span class="pin-stem" aria-hidden="true"></span>';

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.cruising = false;
        updateCruiseButton();
        selectStation(idx, { sailBoat: true, focusCam: true });
      });
      btn.addEventListener('mouseenter', () => { state.hoveredIndex = idx; });
      btn.addEventListener('mouseleave', () => { if (state.hoveredIndex === idx) state.hoveredIndex = -1; });
      pinLayer.appendChild(btn);
      return btn;
    });

    pinLayer.classList.toggle('dense-pins', state.nodes.length > 10);
    boatPinEl = document.createElement('div');
    boatPinEl.className = 'boat-pin';
    boatPinEl.innerHTML = '<img src="../assets/art/boat.webp" alt=""><span>糖糖邮船</span>';
    pinLayer.appendChild(boatPinEl);
  }

  function syncPinSelectionClasses() {
    pinElements.forEach((el, idx) => {
      el.classList.toggle('is-selected', idx === state.selectedIndex);
    });
    const dots = document.querySelectorAll('.s-dot');
    dots.forEach((d, idx) => d.classList.toggle('active', idx === state.selectedIndex));
  }

  // ==================== UI UPDATES & INSPECTOR DRAWER ====================
  function updateTopSummary() {
    document.getElementById('tabCurrentCount').textContent = (rawData.current.stations?.length || 0) + ' 站';
    document.getElementById('tabHistoryCount').textContent = ((rawData.archives?.length || 0) + 1) + ' 程';

    const nodes = state.nodes;
    const totalTasks = nodes.reduce((s, n) => s + n.total, 0);
    const doneTasks = nodes.reduce((s, n) => s + n.done, 0);
    const pct = totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 100;
    const litCount = nodes.filter(n => n.status === 'completed').length;

    const circ = 2 * Math.PI * 26;
    const ring = document.getElementById('summaryRingCircle');
    ring.style.strokeDasharray = circ.toFixed(2);
    ring.style.strokeDashoffset = (circ * (1 - pct / 100)).toFixed(2);

    document.getElementById('summaryPct').textContent = pct + '%';
    document.getElementById('syncBadge').textContent = state.simulateFullMoon ? '满月预演中' : state.syncSource;

    const headingEl = document.getElementById('summaryHeading');
    const subEl = document.getElementById('summarySub');
    const pillsEl = document.getElementById('summaryPills');

    if (state.scope === 'current') {
      const cleanHeading = (rawData.current.title || '本轮攻坚航道')
        .replace(/^月光邮局\s*[·•-]\s*/, '')
        .replace(/执行清单$/, '')
        .trim();
      let cpTotal = 0, cpDone = 0;
      for (const n of nodes) {
        for (const t of n.tasks || []) {
          if (t.isCheckpoint) { cpTotal++; if (t.done) cpDone++; }
        }
      }
      headingEl.textContent = cleanHeading;
      subEl.textContent = '已完成 ' + doneTasks + ' / ' + totalTasks + ' 项任务 · 点亮 ' + litCount + ' / ' + nodes.length + ' 座河岸灯塔';
      const pending = totalTasks - doneTasks;
      pillsEl.innerHTML =
        '<span class="mini-stat">检查点 ' + cpDone + '/' + cpTotal + '</span>' +
        '<span class="mini-stat">' + (pending === 0 ? '本轮全部灯塔已点亮 🎉' : '待推进 ' + pending + ' 项') + '</span>' +
        '<span class="mini-stat">已归档历史 ' + (rawData.archives?.length || 0) + ' 轮</span>';
    } else {
      headingEl.textContent = '全项目史诗长河 · ' + nodes.length + ' 轮里程碑全景';
      subEl.textContent = '累计交付 ' + doneTasks + ' / ' + totalTasks + ' 项任务 · 归档 ' + (rawData.archives?.length || 0) + ' 轮历史里程碑';
      pillsEl.innerHTML =
        '<span class="mini-stat">历史已归档 ' + (rawData.grandTotals?.archiveDeliveredTasks || 0) + ' 项 ✦</span>' +
        '<span class="mini-stat">本轮进度 ' + (nodes[nodes.length - 1]?.done || 0) + '/' + (nodes[nodes.length - 1]?.total || 0) + '</span>' +
        '<span class="mini-stat">点击任一灯塔穿越回看</span>';
    }

    document.getElementById('simBanner').hidden = !state.simulateFullMoon;
    document.getElementById('btnSimulate').classList.toggle('active-pill', state.simulateFullMoon);
    document.getElementById('simLabel').textContent = state.simulateFullMoon ? '退出预演' : '满月预演';
  }

  function rebuildScrubberDots() {
    const wrap = document.getElementById('scrubberDots');
    wrap.replaceChildren();
    state.nodes.forEach((node, idx) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className =
        's-dot ' +
        (node.status === 'completed' ? 'done' : node.status === 'in_progress' ? 'in_progress' : '') +
        (idx === state.selectedIndex ? ' active' : '');
      dot.title = node.codeLabel + ' · ' + node.title + ' (' + node.done + '/' + node.total + ')';
      dot.setAttribute('aria-label', dot.title);
      dot.addEventListener('click', () => {
        state.cruising = false;
        updateCruiseButton();
        selectStation(idx, { sailBoat: true, focusCam: true });
      });
      wrap.appendChild(dot);
    });
    updateScrubberLabel();
  }

  function updateScrubberLabel() {
    const node = state.nodes[state.selectedIndex];
    if (!node) return;
    document.getElementById('scrubberCurrentLabel').textContent =
      node.codeLabel + ' · ' + node.title + '（' + node.done + '/' + node.total + '）';
  }

  function setBoatToast(kicker, text, icon) {
    document.getElementById('boatToastKicker').textContent = kicker;
    document.getElementById('boatToastText').textContent = text;
    if (icon) document.getElementById('boatToastImg').src = icon;
  }

  function selectStation(index, opts) {
    if (!state.nodes.length) return;
    const clamped = Math.max(0, Math.min(state.nodes.length - 1, index));
    state.selectedIndex = clamped;
    const node = state.nodes[clamped];
    syncPinSelectionClasses();
    updateScrubberLabel();
    renderInspector();

    const options = opts || {};
    if (options.sailBoat) {
      state.boatTargetT = node.riverT;
      document.getElementById('riverSlider').value = String(Math.round(node.riverT * 1000));
      const statusMsg =
        node.status === 'completed'
          ? '灯塔已全亮（' + node.done + '/' + node.total + '）！所有交付与校验均已落盘。'
          : node.status === 'in_progress'
            ? '当前前线码头（' + node.done + '/' + node.total + '），正等待真人家庭试玩与 7 天延迟复测。'
            : '前方待解锁航段（' + node.done + '/' + node.total + '）。';
      setBoatToast(node.codeLabel + ' · ' + node.title, statusMsg, node.icon);
    }
    if (options.focusCam) {
      state.followBoat = false;
      updateCameraButtons();
      camera.goalTarget = [node.x * 0.72, 0.35, node.z * 0.72];
      camera.goalRadius = Math.min(camera.goalRadius, 18.5);
    }
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderInspector() {
    const node = state.nodes[state.selectedIndex];
    if (!node) return;

    const hero = document.getElementById('stationHero');
    const statusText =
      node.status === 'completed'
        ? (state.scope === 'history' && node.id !== 'current-round' ? '✦ 已归档交付' : '✦ 灯塔已点亮')
        : node.status === 'in_progress'
          ? '☾ 当前建设前线'
          : '○ 待启动';

    const linkHtml = node.archiveLinks
      ? ' · <a href="' + escapeHtml(node.archiveLinks.todo) + '" target="_blank" rel="noopener" style="color:#175646;font-weight:800">查看源清单 ↗</a>'
      : '';

    const subDisplay = node.subtitle && node.subtitle !== node.fullTitle
      ? escapeHtml(node.subtitle)
      : escapeHtml('河道第 ' + node.order + ' 航段 · 共 ' + node.total + ' 项任务');

    hero.innerHTML =
      '<div class="hero-top">' +
        '<div class="hero-emblem"><img src="' + escapeHtml(node.icon) + '" alt=""></div>' +
        '<div class="hero-titles">' +
          '<div class="hero-kicker">' +
            '<span>' + escapeHtml(node.codeLabel) + '</span>' +
            '<span class="status-pill ' + node.status + '">' + statusText + '</span>' +
          '</div>' +
          '<h2>' + escapeHtml(node.fullTitle) + '</h2>' +
          '<small>' + subDisplay + linkHtml + '</small>' +
        '</div>' +
      '</div>' +
      '<div class="hero-bar-wrap">' +
        '<div class="hero-bar"><div class="hero-bar-fill ' + node.status + '" style="width:' + Math.max(4, node.percent) + '%"></div></div>' +
        '<span class="hero-bar-label">' + node.done + ' / ' + node.total + ' (' + node.percent + '%)</span>' +
      '</div>';

    const filterRow = document.getElementById('taskFilterRow');
    filterRow.hidden = state.drawerTab !== 'tasks';

    const scroll = document.getElementById('drawerScroll');
    scroll.replaceChildren();

    if (state.drawerTab === 'tasks') {
      const q = state.searchQuery.trim().toLowerCase();
      const filtered = (node.tasks || []).filter(t => {
        if (state.taskFilter === 'pending' && (t.done || t.carriedForward)) return false;
        if (state.taskFilter === 'done' && !t.done) return false;
        if (state.taskFilter === 'checkpoint' && !t.isCheckpoint) return false;
        if (q) {
          const hay = ((t.code || '') + ' ' + (t.title || '') + ' ' + (t.note || '') + ' ' + (t.files || []).join(' ')).toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      if (!filtered.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-hint';
        empty.textContent = '当前筛选条件下没有匹配的任务项';
        scroll.appendChild(empty);
        return;
      }

      for (const t of filtered) {
        const card = document.createElement('article');
        card.className =
          'task-card' +
          (!t.done && !t.carriedForward ? ' is-pending' : '') +
          (t.isCheckpoint ? ' is-checkpoint' : '') +
          (t.isSubtask ? ' is-subtask' : '');

        const checkClass = t.done ? 'done' : t.carriedForward ? 'carried' : 'pending';
        const checkSymbol = t.done ? '✓' : t.carriedForward ? '↪' : '○';

        let tagsHtml = '';
        if (t.code) tagsHtml += '<span class="t-code">' + escapeHtml(t.code) + '</span>';
        if (t.size) tagsHtml += '<span class="t-meta">' + escapeHtml(t.size) + '</span>';
        if (t.deps) tagsHtml += '<span class="t-meta">前置: ' + escapeHtml(t.deps) + '</span>';
        if (t.carriedForward) tagsHtml += '<span class="t-carried">顺延至后续轮次</span>';

        const filesHtml = (t.files && t.files.length)
          ? '<div class="file-list">' + t.files.map(f => '<span class="file-chip">' + escapeHtml(f) + '</span>').join('') + '</div>'
          : '';
        const noteHtml = t.note ? '<p class="task-note">' + escapeHtml(t.note) + '</p>' : '';

        card.innerHTML =
          '<span class="task-check ' + checkClass + '" aria-hidden="true">' + checkSymbol + '</span>' +
          '<div class="task-body">' +
            (tagsHtml ? '<div class="task-tags">' + tagsHtml + '</div>' : '') +
            '<p class="task-title">' + escapeHtml(t.title || t.raw) + '</p>' +
            filesHtml +
            noteHtml +
          '</div>';
        scroll.appendChild(card);
      }
    } else if (state.drawerTab === 'plan') {
      const plan = rawData.plan || {};
      const introBox = document.createElement('div');
      introBox.className = 'plan-box';
      introBox.innerHTML =
        '<h3>📜 ' + escapeHtml(plan.title || '本轮实施蓝图') + '</h3>' +
        '<p>' + escapeHtml(plan.intro || '先用已有 8 章 24 趟航程验证真实听辨与口语迁移，再决定是否扩词扩章。') + '</p>';
      scroll.appendChild(introBox);

      if (plan.priorities && plan.priorities.length) {
        const priBox = document.createElement('div');
        priBox.className = 'plan-box';
        priBox.innerHTML = '<h3>🎯 核心验证优先级（来自 plan.md）</h3>';
        for (const p of plan.priorities) {
          const row = document.createElement('div');
          row.className = 'priority-item';
          row.innerHTML =
            '<span class="p-rank">' + escapeHtml(p.rank) + '</span>' +
            '<div><strong style="font-size:13px;color:#1d352b">' + escapeHtml(p.goal) + '</strong>' +
            '<p style="margin-top:2px">' + escapeHtml(p.signal) + '</p></div>';
          priBox.appendChild(row);
        }
        scroll.appendChild(priBox);
      }

      if (plan.pillars && plan.pillars.length) {
        const pilBox = document.createElement('div');
        pilBox.className = 'plan-box';
        pilBox.innerHTML = '<h3>🧭 方案章节脉络（来自 plan.md）</h3>';
        for (const pil of plan.pillars) {
          const row = document.createElement('div');
          row.className = 'priority-item';
          row.innerHTML =
            '<span class="p-rank">' + escapeHtml(pil.key) + '</span>' +
            '<div><strong style="font-size:13px;color:#1d352b">' + escapeHtml(pil.title) + '</strong>' +
            '<p style="margin-top:2px">' + escapeHtml(pil.summary) + '</p></div>';
          pilBox.appendChild(row);
        }
        scroll.appendChild(pilBox);
      }
    } else {
      // 'all' stations overview list for quick jumping
      state.nodes.forEach((n, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'station-row-btn' + (idx === state.selectedIndex ? ' selected' : '');
        const badge = n.status === 'completed' ? '✦ ' + n.done + '/' + n.total : '☾ ' + n.done + '/' + n.total;
        btn.innerHTML =
          '<img src="' + escapeHtml(n.icon) + '" alt="">' +
          '<div class="station-row-info">' +
            '<strong>' + escapeHtml(n.codeLabel + ' · ' + n.fullTitle) + '</strong>' +
            '<small>' + escapeHtml(n.subtitle) + '</small>' +
          '</div>' +
          '<span class="status-pill ' + n.status + '">' + badge + '</span>';
        btn.addEventListener('click', () => {
          state.drawerTab = 'tasks';
          syncDrawerTabs();
          selectStation(idx, { sailBoat: true, focusCam: true });
        });
        scroll.appendChild(btn);
      });
    }
  }

  function syncDrawerTabs() {
    document.querySelectorAll('.d-tab').forEach(btn => {
      const active = btn.dataset.dtab === state.drawerTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
  }

  // ==================== INTERACTION: ORBIT, ZOOM, PICKING, CRUISE ====================
  let dragMode = null;
  let dragStart = [0, 0];
  let dragMoved = 0;
  let lastPinchDist = 0;
  let lastScreenProjections = [];

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    dragMode = e.button === 2 || e.shiftKey ? 'pan' : 'orbit';
    dragStart = [e.clientX, e.clientY];
    dragMoved = 0;
    camera.autoRotate = false;
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragMode) return;
    const dx = e.clientX - dragStart[0];
    const dy = e.clientY - dragStart[1];
    dragStart = [e.clientX, e.clientY];
    dragMoved += Math.hypot(dx, dy);

    if (dragMode === 'orbit') {
      camera.goalYaw -= dx * 0.0075;
      camera.goalPitch = Math.max(0.24, Math.min(1.28, camera.goalPitch + dy * 0.0065));
    } else if (dragMode === 'pan') {
      state.followBoat = false;
      updateCameraButtons();
      const panScale = camera.radius * 0.0014;
      const cy = Math.cos(camera.yaw), sy = Math.sin(camera.yaw);
      camera.goalTarget[0] -= (cy * dx - sy * dy) * panScale;
      camera.goalTarget[2] -= (sy * dx + cy * dy) * panScale;
      camera.goalTarget[0] = Math.max(-10, Math.min(10, camera.goalTarget[0]));
      camera.goalTarget[2] = Math.max(-10, Math.min(10, camera.goalTarget[2]));
    }
  });

  function endPointer(e) {
    if (!dragMode) return;
    const wasClick = dragMoved < 6;
    dragMode = null;
    if (wasClick) {
      // Hit-test 3D projected lighthouse bases on canvas!
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      let hitIdx = -1;
      let bestDist = 42;
      for (let i = 0; i < lastScreenProjections.length; i++) {
        const sp = lastScreenProjections[i];
        if (!sp) continue;
        const d = Math.hypot(mx - sp.baseX, my - sp.baseY);
        if (d < bestDist) {
          bestDist = d;
          hitIdx = i;
        }
      }
      if (hitIdx >= 0) {
        state.cruising = false;
        updateCruiseButton();
        selectStation(hitIdx, { sailBoat: true, focusCam: true });
      }
    }
  }

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', () => { dragMode = null; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    camera.goalRadius = Math.max(9.5, Math.min(36, camera.goalRadius + e.deltaY * 0.018));
  }, { passive: false });

  canvas.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      dragMode = null;
      lastPinchDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
    }
  }, { passive: true });

  canvas.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2 && lastPinchDist > 0) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const delta = lastPinchDist - dist;
      lastPinchDist = dist;
      camera.goalRadius = Math.max(9.5, Math.min(36, camera.goalRadius + delta * 0.05));
    }
  }, { passive: true });

  // Toolbar & Controls Wiring
  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextScope = btn.dataset.scope;
      if (nextScope === state.scope) return;
      state.scope = nextScope;
      state.cruising = false;
      updateCruiseButton();
      document.querySelectorAll('.mode-btn').forEach(b => {
        const active = b.dataset.scope === state.scope;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      state.selectedIndex = 999; // snap to frontier / latest
      rebuild3DWorld();
      const node = state.nodes[state.selectedIndex];
      if (node) {
        state.boatTargetT = node.riverT;
        document.getElementById('riverSlider').value = String(Math.round(node.riverT * 1000));
      }
      resetOverviewCamera();
    });
  });

  function updateCruiseButton() {
    const btn = document.getElementById('btnCruise');
    const lbl = document.getElementById('cruiseLabel');
    btn.classList.toggle('active-pill', state.cruising);
    lbl.textContent = state.cruising ? '巡航中 · 暂停' : '乘船巡航';
  }

  document.getElementById('btnCruise').addEventListener('click', () => {
    state.cruising = !state.cruising;
    if (state.cruising) {
      state.followBoat = true;
      if (state.boatT >= 0.92) state.boatT = 0.04;
      state.selectedIndex = 0;
      camera.goalRadius = 17.5;
      camera.goalPitch = 0.52;
      setBoatToast('⛵ 巡礼启航', '糖糖驾驶小邮船从月光河源头出发，依次巡阅沿河每座里程碑灯塔！', '../assets/art/boat.webp');
    }
    updateCruiseButton();
    updateCameraButtons();
  });

  document.getElementById('btnSimulate').addEventListener('click', () => {
    state.simulateFullMoon = !state.simulateFullMoon;
    rebuild3DWorld();
    const totalCount = state.nodes.reduce((s, n) => s + n.total, 0);
    if (state.simulateFullMoon) {
      setBoatToast('🌕 满月收官预演', '已模拟全部 ' + state.nodes.length + ' 座河岸灯塔（共 ' + totalCount + ' 项任务）满月全亮效果！', '../assets/art/red-balloon.webp');
    } else {
      const doneCount = state.nodes.reduce((s, n) => s + n.done, 0);
      setBoatToast('🧭 已恢复真实进度', '回到 tasks/todo.md 当前真实进度（已完成 ' + doneCount + '/' + totalCount + ' 项）。', '../assets/art/tangtang.webp');
    }
  });

  document.getElementById('btnExitSim').addEventListener('click', () => {
    state.simulateFullMoon = false;
    rebuild3DWorld();
  });

  document.getElementById('btnMood').addEventListener('click', () => {
    state.moodIndex = (state.moodIndex + 1) % MOODS.length;
    const mood = MOODS[state.moodIndex];
    document.getElementById('moodIcon').textContent = mood.icon;
    document.getElementById('moodLabel').textContent = mood.label;
    stagePanel.style.background = mood.bgCss;
  });

  function resetOverviewCamera() {
    state.followBoat = false;
    const isNarrow = (stagePanel.clientWidth || 800) < 620;
    camera.goalTarget = [0.3, 0.1, -0.2];
    camera.goalRadius = isNarrow ? 32.5 : 26.8;
    camera.goalPitch = isNarrow ? 0.74 : 0.66;
    camera.goalYaw = 0.54;
    updateCameraButtons();
  }

  function updateCameraButtons() {
    document.getElementById('btnCamBoat').classList.toggle('active', state.followBoat);
    document.getElementById('btnMotion').classList.toggle('active', state.motionEnabled);
  }

  document.getElementById('btnCamOverview').addEventListener('click', resetOverviewCamera);
  document.getElementById('btnCamFrontier').addEventListener('click', () => {
    const idx = state.nodes.findIndex(n => n.isFrontier);
    selectStation(idx >= 0 ? idx : state.nodes.length - 1, { sailBoat: true, focusCam: true });
  });
  document.getElementById('btnCamBoat').addEventListener('click', () => {
    state.followBoat = !state.followBoat;
    if (state.followBoat) camera.goalRadius = Math.min(camera.goalRadius, 17.5);
    updateCameraButtons();
  });
  document.getElementById('btnZoomIn').addEventListener('click', () => {
    camera.goalRadius = Math.max(9.5, camera.goalRadius - 3.2);
  });
  document.getElementById('btnZoomOut').addEventListener('click', () => {
    camera.goalRadius = Math.min(36, camera.goalRadius + 3.2);
  });
  document.getElementById('btnMotion').addEventListener('click', () => {
    state.motionEnabled = !state.motionEnabled;
    updateCameraButtons();
  });

  document.getElementById('btnPrevStation').addEventListener('click', () => {
    state.cruising = false;
    updateCruiseButton();
    selectStation(state.selectedIndex - 1, { sailBoat: true, focusCam: true });
  });
  document.getElementById('btnNextStation').addEventListener('click', () => {
    state.cruising = false;
    updateCruiseButton();
    selectStation(state.selectedIndex + 1, { sailBoat: true, focusCam: true });
  });

  document.getElementById('riverSlider').addEventListener('input', (e) => {
    state.cruising = false;
    updateCruiseButton();
    const t = Number(e.target.value) / 1000;
    state.boatT = t;
    state.boatTargetT = t;
    // Highlight nearest station along river
    let nearest = 0;
    let best = Infinity;
    state.nodes.forEach((n, idx) => {
      const d = Math.abs(n.riverT - t);
      if (d < best) { best = d; nearest = idx; }
    });
    if (nearest !== state.selectedIndex) {
      selectStation(nearest, { sailBoat: false, focusCam: false });
    }
  });

  document.querySelectorAll('.d-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      state.drawerTab = btn.dataset.dtab;
      syncDrawerTabs();
      renderInspector();
    });
  });

  document.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      state.taskFilter = chip.dataset.filter;
      document.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c === chip));
      renderInspector();
    });
  });

  document.getElementById('taskSearch').addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderInspector();
  });

  document.getElementById('drawerHandle').addEventListener('click', () => {
    const drawer = document.getElementById('inspectorDrawer');
    const collapsed = drawer.classList.toggle('collapsed');
    document.getElementById('drawerHandle').setAttribute('aria-expanded', String(!collapsed));
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      state.cruising = false;
      updateCruiseButton();
      selectStation(state.selectedIndex - 1, { sailBoat: true, focusCam: true });
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      state.cruising = false;
      updateCruiseButton();
      selectStation(state.selectedIndex + 1, { sailBoat: true, focusCam: true });
    } else if (e.key === ' ') {
      e.preventDefault();
      document.getElementById('btnCruise').click();
    } else if (e.key === 'r' || e.key === 'R') {
      resetOverviewCamera();
    }
  });

  // ==================== LIVE MARKDOWN RELOAD & DRAG-DROP ====================
  function applyLiveTodoMarkdown(mdText, sourceLabel) {
    if (!Parser) return;
    const parsed = Parser.parseTodoMarkdown(mdText);
    if (!parsed.stations.length) return;
    rawData = {
      ...rawData,
      current: parsed
    };
    state.syncSource = sourceLabel;
    rebuild3DWorld();
    const frontierIdx = state.nodes.findIndex(n => n.isFrontier);
    selectStation(frontierIdx >= 0 ? frontierIdx : state.nodes.length - 1, { sailBoat: true, focusCam: false });
  }

  // Auto live-fetch ./todo.md & ./plan.md when served over HTTP(S)
  if (location.protocol === 'http:' || location.protocol === 'https:') {
    Promise.all([
      fetch('./todo.md', { cache: 'no-store' }).then(r => (r.ok ? r.text() : null)).catch(() => null),
      fetch('./plan.md', { cache: 'no-store' }).then(r => (r.ok ? r.text() : null)).catch(() => null)
    ]).then(([todoText, planText]) => {
      if (planText && Parser) {
        rawData.plan = Parser.parsePlanMarkdown(planText);
      }
      if (todoText && Parser) {
        applyLiveTodoMarkdown(todoText, '实时读取 todo.md');
      }
    });
  }

  // File input & Drag-and-drop todo.md preview
  function handleDroppedFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      applyLiveTodoMarkdown(String(reader.result || ''), '已载入 ' + file.name);
      setBoatToast('📬 清单投递成功', '已即时解析 ' + file.name + ' 并刷新沿河灯塔状态！', '../assets/art/bird-invitation.webp');
    };
    reader.readAsText(file, 'utf-8');
  }

  document.getElementById('mdFileInput').addEventListener('change', (e) => {
    handleDroppedFile(e.target.files?.[0]);
    e.target.value = '';
  });

  const dropOverlay = document.getElementById('dropOverlay');
  window.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropOverlay.hidden = false;
  });
  window.addEventListener('dragleave', (e) => {
    if (e.relatedTarget === null) dropOverlay.hidden = true;
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dropOverlay.hidden = true;
    const file = e.dataTransfer?.files?.[0];
    if (file) handleDroppedFile(file);
  });

  // ==================== MAIN 60FPS RENDER LOOP ====================
  let lastTime = performance.now();

  function getProgressRiverT() {
    if (!state.nodes.length) return 1;
    const frontier = state.nodes.find(n => n.isFrontier);
    if (frontier) return frontier.riverT;
    const allDone = state.nodes.every(n => n.status === 'completed');
    return allDone ? 1.0 : state.nodes[0].riverT;
  }

  function renderCanvas2DFallback(vp, width, height, mood, boatSample, boatYaw, nowSec) {
    if (!ctx2d) return;
    ctx2d.clearRect(0, 0, width, height);

    // Moon glow disc
    const mx = width * mood.moonDisc.x;
    const my = height * mood.moonDisc.y;
    const grad = ctx2d.createRadialGradient(mx, my, 8, mx, my, 90);
    grad.addColorStop(0, mood.moonDisc.color);
    grad.addColorStop(0.35, mood.moonDisc.glow);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx2d.fillStyle = grad;
    ctx2d.beginPath();
    ctx2d.arc(mx, my, 90, 0, Math.PI * 2);
    ctx2d.fill();

    // Draw circular island platter in 3D projection
    const ringPts = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const p = projectToScreen(Math.cos(a) * ISLAND_R, 0, Math.sin(a) * ISLAND_R, vp, width, height);
      if (p) ringPts.push(p);
    }
    if (ringPts.length > 3) {
      ctx2d.fillStyle = '#244a38';
      ctx2d.strokeStyle = '#c9a059';
      ctx2d.lineWidth = 4;
      ctx2d.beginPath();
      ringPts.forEach((p, i) => (i === 0 ? ctx2d.moveTo(p.x, p.y) : ctx2d.lineTo(p.x, p.y)));
      ctx2d.closePath();
      ctx2d.fill();
      ctx2d.stroke();
    }

    // Draw winding Moonlight River
    ctx2d.lineCap = 'round';
    ctx2d.strokeStyle = '#337d7a';
    ctx2d.lineWidth = 18;
    ctx2d.beginPath();
    for (let i = 0; i <= 80; i++) {
      const rp = sampleRiver(i / 80);
      const sp = projectToScreen(rp.x, WATER_Y, rp.z, vp, width, height);
      if (sp) (i === 0 ? ctx2d.moveTo(sp.x, sp.y) : ctx2d.lineTo(sp.x, sp.y));
    }
    ctx2d.stroke();

    // Draw 3D lighthouse columns sorted back-to-front
    const items = state.nodes.map((n, idx) => {
      const b = projectToScreen(n.x, n.y, n.z, vp, width, height);
      const t = projectToScreen(n.x, n.topY, n.z, vp, width, height);
      return { n, idx, b, t, depth: b ? b.w : 999 };
    }).sort((a, b) => b.depth - a.depth);

    for (const it of items) {
      if (!it.b || !it.t) continue;
      ctx2d.fillStyle = it.n.status === 'completed' ? '#f5ecd8' : '#7a8a8c';
      ctx2d.fillRect(it.b.x - 8, it.t.y, 16, Math.max(12, it.b.y - it.t.y));
      ctx2d.fillStyle = it.n.status === 'completed' ? '#ffd970' : '#ff9a3c';
      ctx2d.beginPath();
      ctx2d.arc(it.t.x, it.t.y + 4, 7 + Math.sin(nowSec * 3) * 1.2, 0, Math.PI * 2);
      ctx2d.fill();
    }

    // Draw boat
    const bp = projectToScreen(boatSample.x, WATER_Y + 0.25, boatSample.z, vp, width, height);
    if (bp) {
      ctx2d.fillStyle = '#a85d2e';
      ctx2d.beginPath();
      ctx2d.ellipse(bp.x, bp.y, 14, 7, boatYaw, 0, Math.PI * 2);
      ctx2d.fill();
    }
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const nowSec = state.motionEnabled ? now * 0.001 : 0;

    // Resize canvas cleanly to devicePixelRatio
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = stagePanel.clientWidth || 800;
    const cssH = stagePanel.clientHeight || 600;
    const targetW = Math.max(1, Math.round(cssW * dpr));
    const targetH = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    // Advance boat cruise or point-to-point sailing
    if (state.cruising) {
      state.boatT += dt * 0.075;
      if (state.boatT >= 0.95) {
        state.boatT = 0.95;
        state.cruising = false;
        updateCruiseButton();
        setBoatToast('🎉 巡河抵达终点', '已完成月光河全程巡礼！点击任意灯塔可单独查看任务清单。', '../assets/art/tangtang.webp');
      }
      state.boatTargetT = state.boatT;
      document.getElementById('riverSlider').value = String(Math.round(state.boatT * 1000));

      let nearest = 0, best = Infinity;
      state.nodes.forEach((n, idx) => {
        const d = Math.abs(n.riverT - state.boatT);
        if (d < best) { best = d; nearest = idx; }
      });
      if (nearest !== state.selectedIndex) {
        selectStation(nearest, { sailBoat: false, focusCam: false });
        const cur = state.nodes[nearest];
        if (cur) setBoatToast('⛵ 途经 ' + cur.codeLabel + ' · ' + cur.title, '完成度 ' + cur.done + '/' + cur.total + ' (' + cur.percent + '%) — ' + cur.fullTitle, cur.icon);
      }
    } else {
      const diff = state.boatTargetT - state.boatT;
      if (Math.abs(diff) > 0.0005) {
        const step = Math.sign(diff) * Math.min(Math.abs(diff), dt * 0.28 + Math.abs(diff) * 2.4 * dt);
        state.boatT += step;
        document.getElementById('riverSlider').value = String(Math.round(state.boatT * 1000));
      } else {
        state.boatT = state.boatTargetT;
      }
    }

    const boatSample = sampleRiver(state.boatT);
    const boatYaw = Math.atan2(boatSample.tx, boatSample.tz);
    const boatBob = state.motionEnabled ? Math.sin(nowSec * 3.1) * 0.035 : 0;
    const boatRoll = state.motionEnabled ? Math.sin(nowSec * 2.3) * 0.05 : 0;

    if (state.followBoat) {
      camera.goalTarget[0] = boatSample.x * 0.85;
      camera.goalTarget[1] = 0.2;
      camera.goalTarget[2] = boatSample.z * 0.85;
    } else if (state.motionEnabled && !dragMode && camera.autoRotate) {
      camera.goalYaw += dt * 0.06;
    }

    // Smoothly damp camera parameters
    const damp = 1 - Math.exp(-dt * 8.5);
    camera.yaw += (camera.goalYaw - camera.yaw) * damp;
    camera.pitch += (camera.goalPitch - camera.pitch) * damp;
    camera.radius += (camera.goalRadius - camera.radius) * damp;
    for (let k = 0; k < 3; k++) {
      camera.target[k] += (camera.goalTarget[k] - camera.target[k]) * damp;
    }

    const eye = [
      camera.target[0] + Math.sin(camera.yaw) * Math.cos(camera.pitch) * camera.radius,
      camera.target[1] + Math.sin(camera.pitch) * camera.radius,
      camera.target[2] + Math.cos(camera.yaw) * Math.cos(camera.pitch) * camera.radius
    ];

    const proj = mat4Perspective(42 * (Math.PI / 180), cssW / Math.max(1, cssH), 0.5, 110.0);
    const view = mat4LookAt(eye, camera.target, [0, 1, 0]);
    const vp = mat4Mul(proj, view);
    const mood = MOODS[state.moodIndex];
    const selectedNode = state.nodes[state.selectedIndex] || state.nodes[0];

    if (gl && glRes && glRes.solidProg && glRes.worldBufs) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);

      // 1. Draw Solid Terrain, Platter, Lighthouses, Trees & Boat
      const sp = glRes.solidProg;
      gl.useProgram(sp);
      gl.uniformMatrix4fv(gl.getUniformLocation(sp, 'uVP'), false, vp);
      gl.uniform3fv(gl.getUniformLocation(sp, 'uMoonDir'), mood.moonDir);
      gl.uniform3fv(gl.getUniformLocation(sp, 'uSunColor'), mood.sunColor);
      gl.uniform3fv(gl.getUniformLocation(sp, 'uAmbTop'), mood.ambientTop);
      gl.uniform3fv(gl.getUniformLocation(sp, 'uAmbBot'), mood.ambientBot);
      gl.uniform3fv(gl.getUniformLocation(sp, 'uEye'), eye);
      gl.uniform3f(gl.getUniformLocation(sp, 'uBoatLight'), boatSample.x, WATER_Y + 0.65, boatSample.z);
      gl.uniform3f(
        gl.getUniformLocation(sp, 'uFocusLight'),
        selectedNode ? selectedNode.x : 0,
        selectedNode ? selectedNode.lanternY : 1.5,
        selectedNode ? selectedNode.z : 0
      );
      gl.uniform1f(gl.getUniformLocation(sp, 'uTime'), nowSec);

      function drawSolidMesh(bufs, modelMat) {
        gl.uniformMatrix4fv(gl.getUniformLocation(sp, 'uModel'), false, modelMat);
        const locPos = gl.getAttribLocation(sp, 'aPos');
        const locNorm = gl.getAttribLocation(sp, 'aNormal');
        const locCol = gl.getAttribLocation(sp, 'aColor');
        const locGlow = gl.getAttribLocation(sp, 'aGlow');

        gl.bindBuffer(gl.ARRAY_BUFFER, bufs.posBuf);
        gl.enableVertexAttribArray(locPos);
        gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, bufs.normBuf);
        gl.enableVertexAttribArray(locNorm);
        gl.vertexAttribPointer(locNorm, 3, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, bufs.colBuf);
        gl.enableVertexAttribArray(locCol);
        gl.vertexAttribPointer(locCol, 3, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, bufs.glowBuf);
        gl.enableVertexAttribArray(locGlow);
        gl.vertexAttribPointer(locGlow, 1, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bufs.idxBuf);
        gl.drawElements(gl.TRIANGLES, bufs.indexCount, bufs.indexType, 0);
      }

      const identity = mat4TranslationRotY(0, 0, 0, 0, 0, 0);
      drawSolidMesh(glRes.worldBufs, identity);

      // Spinning 4-blade Windmill Rotors
      for (const r of glRes.rotorAnchors) {
        const spin = r.lit && state.motionEnabled ? nowSec * 1.15 : 0.4;
        drawSolidMesh(glRes.rotorBufs, mat4TranslationRotY(r.x, r.y, r.z, r.yaw, 0, spin));
      }

      // Tangtang's Post Boat sailing along the river
      const boatModel = mat4TranslationRotY(boatSample.x, WATER_Y + 0.04 + boatBob, boatSample.z, boatYaw, 0, boatRoll);
      drawSolidMesh(glRes.boatBufs, boatModel);

      // 2. Draw Translucent Shimmering Moonlight River Water
      if (glRes.waterProg) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        const wp = glRes.waterProg;
        gl.useProgram(wp);
        gl.uniformMatrix4fv(gl.getUniformLocation(wp, 'uVP'), false, vp);
        gl.uniform1f(gl.getUniformLocation(wp, 'uTime'), nowSec);
        gl.uniform1f(gl.getUniformLocation(wp, 'uProgressT'), getProgressRiverT());
        gl.uniform3fv(gl.getUniformLocation(wp, 'uWaterDeep'), mood.waterDeep);
        gl.uniform3fv(gl.getUniformLocation(wp, 'uWaterShallow'), mood.waterShallow);
        gl.uniform3f(gl.getUniformLocation(wp, 'uBoatLight'), boatSample.x, WATER_Y + 0.65, boatSample.z);

        const wLocPos = gl.getAttribLocation(wp, 'aPos');
        const wLocUv = gl.getAttribLocation(wp, 'aUV');
        gl.bindBuffer(gl.ARRAY_BUFFER, glRes.water.wPosBuf);
        gl.enableVertexAttribArray(wLocPos);
        gl.vertexAttribPointer(wLocPos, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, glRes.water.wUvBuf);
        gl.enableVertexAttribArray(wLocUv);
        gl.vertexAttribPointer(wLocUv, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, glRes.water.wIdxBuf);
        gl.drawElements(gl.TRIANGLES, glRes.water.count, gl.UNSIGNED_SHORT, 0);
      }

      // 3. Draw Drifting Forest Fireflies (Additive Glow)
      if (state.motionEnabled && glRes.fireflyProg) {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.depthMask(false);
        const fp = glRes.fireflyProg;
        gl.useProgram(fp);
        gl.uniformMatrix4fv(gl.getUniformLocation(fp, 'uVP'), false, vp);
        gl.uniform1f(gl.getUniformLocation(fp, 'uTime'), nowSec);
        const fLoc = gl.getAttribLocation(fp, 'aSeed');
        gl.bindBuffer(gl.ARRAY_BUFFER, glRes.fireflies.buf);
        gl.enableVertexAttribArray(fLoc);
        gl.vertexAttribPointer(fLoc, 3, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.POINTS, 0, glRes.fireflies.count);
        gl.depthMask(true);
      }
    } else {
      renderCanvas2DFallback(vp, canvas.width, canvas.height, mood, boatSample, boatYaw, nowSec);
    }

    // 4. Project 3D Station Anchors & Boat Position onto Floating HTML Medallion Pins (with edge clamp & anti-overlap)!
    const rawProjs = state.nodes.map((node, idx) => {
      const topProj = projectToScreen(node.x, node.topY + 0.15, node.z, vp, cssW, cssH);
      const baseProj = projectToScreen(node.x, node.y + 0.7, node.z, vp, cssW, cssH);
      if (!topProj || topProj.x < -60 || topProj.x > cssW + 60 || topProj.y < -40 || topProj.y > cssH + 40) {
        return null;
      }
      const padX = state.nodes.length > 10 ? 58 : (cssW < 560 ? 58 : 126);
      const clampedX = Math.max(padX, Math.min(cssW - padX, topProj.x));
      const clampedY = Math.max(46, Math.min(cssH - 86, topProj.y));
      return {
        idx,
        x: clampedX,
        y: clampedY,
        w: topProj.w,
        baseX: baseProj ? baseProj.x : clampedX,
        baseY: baseProj ? baseProj.y : clampedY
      };
    });

    // Gentle 2-pass vertical separation so nearby pins don't occlude each other
    const activeProjs = rawProjs.filter(Boolean).sort((a, b) => a.y - b.y);
    const minDx = state.nodes.length > 10 || cssW < 560 ? 78 : 138;
    const minDy = cssW < 560 ? 30 : 38;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < activeProjs.length; i++) {
        for (let j = i + 1; j < activeProjs.length; j++) {
          const a = activeProjs[i], b = activeProjs[j];
          if (Math.abs(a.x - b.x) < minDx && Math.abs(b.y - a.y) < minDy) {
            const push = (minDy - (b.y - a.y)) * 0.5;
            a.y = Math.max(42, a.y - push);
            b.y = Math.min(cssH - 82, b.y + push);
          }
        }
      }
    }

    lastScreenProjections = state.nodes.map((_, idx) => {
      const sp = rawProjs[idx];
      const pinEl = pinElements[idx];
      if (!sp) {
        if (pinEl) pinEl.style.display = 'none';
        return null;
      }
      if (pinEl) {
        pinEl.style.display = 'flex';
        const depthScale = Math.max(0.76, Math.min(1.06, 21.5 / sp.w));
        const isFocus = idx === state.selectedIndex || idx === state.hoveredIndex;
        pinEl.style.transform =
          'translate3d(' + sp.x.toFixed(1) + 'px,' + sp.y.toFixed(1) + 'px,0) translate(-50%,-100%) scale(' + depthScale.toFixed(3) + ')';
        pinEl.style.zIndex = String(isFocus ? 920 : Math.max(1, Math.round(500 - sp.w * 10)));
      }
      return sp;
    });

    if (boatPinEl) {
      const bp = projectToScreen(boatSample.x, WATER_Y + 0.92 + boatBob, boatSample.z, vp, cssW, cssH);
      if (bp && bp.x > -40 && bp.x < cssW + 40 && bp.y > -40 && bp.y < cssH + 40) {
        boatPinEl.style.display = 'flex';
        boatPinEl.style.transform = 'translate3d(' + bp.x.toFixed(1) + 'px,' + bp.y.toFixed(1) + 'px,0) translate(-50%,-100%)';
      } else {
        boatPinEl.style.display = 'none';
      }
    }

    requestAnimationFrame(frame);
  }

  // ==================== BOOTSTRAP ====================
  stagePanel.style.background = MOODS[0].bgCss;
  if ((stagePanel.clientWidth || window.innerWidth) < 620) {
    camera.radius = camera.goalRadius = 32.5;
    camera.pitch = camera.goalPitch = 0.74;
  }
  state.selectedIndex = 999; // auto-focus frontier
  rebuild3DWorld();
  const startNode = state.nodes[state.selectedIndex] || state.nodes[0];
  if (startNode) {
    state.boatT = startNode.riverT;
    state.boatTargetT = startNode.riverT;
    document.getElementById('riverSlider').value = String(Math.round(startNode.riverT * 1000));
  }
  updateCameraButtons();
  requestAnimationFrame(frame);
})();
