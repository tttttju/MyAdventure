'use strict';
(function(global){
 // Unified Web <-> Android Pad (Kotlin WebView JavascriptInterface) bridge contract.
 // Frozen in Wave 0 (P01) so Android shell + Sherpa-ONNX (Phase 1) and Web/Playwright
 // can develop in parallel with zero coupling and deterministic browser fallbacks.
 const PROTOCOL_VERSION = 1;
 const DEFAULT_CAPABILITIES = Object.freeze({
  localAssets: false,
  audioVolume: false,
  offlineASR: false,
  offlineTTS: false,
  nativeStorage: false,
  immersiveUI: false,
  stylus: false
 });

 function safeParseJson(raw, fallback){
  if(raw && typeof raw === 'object') return raw;
  if(typeof raw !== 'string' || !raw.trim()) return fallback;
  try { return JSON.parse(raw); } catch { return fallback; }
 }

 function createBridge(env = {}){
  const win = env.window || (typeof window !== 'undefined' ? window : global);
  const doc = env.document || (typeof document !== 'undefined' ? document : null);
  const getStorage = () => ('localStorage' in env ? env.localStorage : (typeof localStorage !== 'undefined' ? localStorage : null));

  let mockAdapter = env.mockAdapter || null;
  let seq = 0;
  let cachedAudioState = null;
  let cachedInsets = null;
  const listeners = new Map(); // eventType -> Set<fn>
  const backHandlers = [];
  const asrSessions = new Map(); // sessionId -> { onPartial, onResult, onError }
  const ttsSessions = new Map(); // playId -> { onStart, onDone, onError, started }

  function host(){
   if(mockAdapter) return mockAdapter;
   return win?.MoonlightAndroid || null;
  }

  function isNative(){
   return Boolean(host());
  }

  function getRuntimeInfo(){
   const h = host();
   if(!h){
    return {
     protocolVersion: PROTOCOL_VERSION,
     platform: 'web',
     device: 'browser',
     androidApi: 0,
     appVersion: 'web',
     capabilities: {...DEFAULT_CAPABILITIES}
    };
   }
   let parsed = null;
   try {
    parsed = typeof h.getRuntimeInfoJson === 'function'
     ? safeParseJson(h.getRuntimeInfoJson(), null)
     : (typeof h.getRuntimeInfo === 'function' ? h.getRuntimeInfo() : null);
   } catch {}
   const caps = {...DEFAULT_CAPABILITIES, ...(parsed?.capabilities || {})};
   return {
    protocolVersion: Number(parsed?.protocolVersion) || PROTOCOL_VERSION,
    platform: parsed?.platform || 'android',
    device: parsed?.device || 'Android Pad',
    androidApi: Number(parsed?.androidApi) || 0,
    appVersion: parsed?.appVersion || '0.0.0',
    capabilities: caps
   };
  }

  function capabilities(){
   return getRuntimeInfo().capabilities;
  }

  function normalizeAudioState(raw, fallbackSource = 'web_unknown'){
   if(!raw || typeof raw !== 'object'){
    return {muted: false, volume: null, maxVolume: null, volumeRatio: null, source: fallbackSource};
   }
   const volume = Number.isFinite(Number(raw.volume)) ? Number(raw.volume) : null;
   const maxVolume = Number.isFinite(Number(raw.maxVolume)) && Number(raw.maxVolume) > 0 ? Number(raw.maxVolume) : null;
   const ratio = Number.isFinite(Number(raw.volumeRatio))
    ? Math.max(0, Math.min(1, Number(raw.volumeRatio)))
    : (volume !== null && maxVolume !== null ? Math.max(0, Math.min(1, volume / maxVolume)) : null);
   const muted = Boolean(raw.muted || (volume !== null && volume <= 0));
   return {
    muted,
    volume,
    maxVolume,
    volumeRatio: ratio,
    source: raw.source || fallbackSource
   };
  }

  function getAudioState(){
   const h = host();
   if(!h || !capabilities().audioVolume){
    return cachedAudioState || {muted: false, volume: null, maxVolume: null, volumeRatio: null, source: 'web_unknown'};
   }
   try {
    const raw = typeof h.getAudioStateJson === 'function'
     ? safeParseJson(h.getAudioStateJson(), null)
     : (typeof h.getAudioState === 'function' ? h.getAudioState() : null);
    cachedAudioState = normalizeAudioState(raw, 'android');
    return cachedAudioState;
   } catch {
    return cachedAudioState || {muted: false, volume: null, maxVolume: null, volumeRatio: null, source: 'android'};
   }
  }

  function emit(type, payload){
   const set = listeners.get(type);
   if(!set) return;
   for(const fn of [...set]){
    try { fn(payload); } catch {}
   }
  }

  function on(type, fn){
   if(typeof fn !== 'function') return () => {};
   if(!listeners.has(type)) listeners.set(type, new Set());
   listeners.get(type).add(fn);
   return () => { listeners.get(type)?.delete(fn); };
  }

  function applySafeInsets(insets){
   if(!insets || typeof insets !== 'object') return;
   cachedInsets = {
    top: Math.max(0, Number(insets.top) || 0),
    right: Math.max(0, Number(insets.right) || 0),
    bottom: Math.max(0, Number(insets.bottom) || 0),
    left: Math.max(0, Number(insets.left) || 0),
    bezelGuardX: Math.max(0, Number(insets.bezelGuardX) || 0)
   };
   const style = doc?.documentElement?.style;
   if(style){
    style.setProperty('--native-safe-top', cachedInsets.top + 'px');
    style.setProperty('--native-safe-right', cachedInsets.right + 'px');
    style.setProperty('--native-safe-bottom', cachedInsets.bottom + 'px');
    style.setProperty('--native-safe-left', cachedInsets.left + 'px');
    style.setProperty('--native-bezel-guard-x', cachedInsets.bezelGuardX + 'px');
   }
  }

  function getSafeInsets(){
   const h = host();
   if(h && capabilities().immersiveUI){
    try {
     const raw = typeof h.getSafeInsetsJson === 'function'
      ? safeParseJson(h.getSafeInsetsJson(), null)
      : (typeof h.getSafeInsets === 'function' ? h.getSafeInsets() : null);
     if(raw) applySafeInsets(raw);
    } catch {}
   }
   return cachedInsets || {top: 0, right: 0, bottom: 0, left: 0, bezelGuardX: 0};
  }

  const storage = {
   isNativeAvailable(){
    return Boolean(host() && capabilities().nativeStorage);
   },
   loadState(key){
    const k = String(key || '');
    if(!k) return null;
    const h = host();
    if(h && capabilities().nativeStorage && typeof h.loadState === 'function'){
     try {
      const nativeVal = h.loadState(k);
      if(typeof nativeVal === 'string' && nativeVal.length) return nativeVal;
     } catch {}
    }
    try {
     const ls = getStorage();
     return ls ? ls.getItem(k) : null;
    } catch {
     return null;
    }
   },
   saveState(key, value){
    const k = String(key || '');
    const raw = typeof value === 'string' ? value : JSON.stringify(value);
    if(!k) return false;
    let nativeOk = false;
    let localOk = false;
    const h = host();
    if(h && capabilities().nativeStorage && typeof h.saveState === 'function'){
     try { nativeOk = Boolean(h.saveState(k, raw)); } catch { nativeOk = false; }
    }
    try {
     const ls = getStorage();
     if(ls){ ls.setItem(k, raw); localOk = true; }
    } catch { localOk = false; }
    return nativeOk || localOk;
   },
   exportReport(filename, content){
    const name = String(filename || 'moonlight-report.json');
    const raw = typeof content === 'string' ? content : JSON.stringify(content, null, 2);
    const h = host();
    if(h && capabilities().nativeStorage && typeof h.exportReport === 'function'){
     try {
      const res = safeParseJson(h.exportReport(name, raw), {ok: false, reason: 'invalid_response'});
      return {ok: Boolean(res?.ok), path: res?.path || null, reason: res?.reason || null, source: 'android'};
     } catch(err) {
      return {ok: false, path: null, reason: err?.message || 'export_error', source: 'android'};
     }
    }
    return {ok: false, path: null, reason: 'native_unavailable', source: 'web'};
   }
  };

  const asr = {
   isAvailable(){
    return Boolean(host() && capabilities().offlineASR);
   },
   start(options = {}){
    const h = host();
    if(!h || !capabilities().offlineASR || typeof h.startASR !== 'function'){
     return {ok: false, sessionId: null, reason: 'offline_asr_unavailable'};
    }
    seq += 1;
    const sessionId = options.sessionId || ('asr-' + seq);
    const payload = {
     sessionId,
     accent: options.accent || 'en-GB',
     hints: Array.isArray(options.hints) ? options.hints.map(String).filter(Boolean) : [],
     maxDurationMs: Number.isFinite(Number(options.maxDurationMs)) ? Number(options.maxDurationMs) : 6000
    };
    asrSessions.set(sessionId, {
     onPartial: options.onPartial || null,
     onResult: options.onResult || null,
     onError: options.onError || null
    });
    try {
     const res = safeParseJson(h.startASR(JSON.stringify(payload)), {ok: false, reason: 'invalid_response'});
     if(!res?.ok){
      asrSessions.delete(sessionId);
      return {ok: false, sessionId: null, reason: res?.reason || 'start_failed'};
     }
     const resolvedId = res.sessionId || sessionId;
     if(resolvedId !== sessionId){
      const handlers = asrSessions.get(sessionId);
      asrSessions.delete(sessionId);
      if(handlers) asrSessions.set(resolvedId, handlers);
     }
     return {ok: true, sessionId: resolvedId, reason: null};
    } catch(err) {
     asrSessions.delete(sessionId);
     return {ok: false, sessionId: null, reason: err?.message || 'start_throw'};
    }
   },
   stop(sessionId){
    const h = host();
    if(!h || typeof h.stopASR !== 'function') return false;
    try { return Boolean(h.stopASR(String(sessionId || ''))); } catch { return false; }
   },
   cancel(sessionId){
    if(sessionId) asrSessions.delete(sessionId);
    const h = host();
    if(!h || typeof h.cancelASR !== 'function') return false;
    try { return Boolean(h.cancelASR(String(sessionId || ''))); } catch { return false; }
   }
  };

  const tts = {
   isAvailable(){
    return Boolean(host() && capabilities().offlineTTS);
   },
   speak(options = {}){
    const h = host();
    const playId = options.playId || ('ntts-' + (++seq));
    if(!h || !capabilities().offlineTTS || typeof h.speakOfflineTTS !== 'function'){
     return {ok: false, playId, reason: 'offline_tts_unavailable'};
    }
    const payload = {
     playId,
     text: String(options.text || '').trim(),
     accent: options.accent || 'en-GB',
     rate: Math.max(0.65, Math.min(1.25, Number(options.rate) || 0.92))
    };
    if(!payload.text) return {ok: false, playId, reason: 'empty_text'};
    ttsSessions.set(playId, {
     onStart: options.onStart || null,
     onDone: options.onDone || null,
     onError: options.onError || null,
     started: false
    });
    try {
     const res = safeParseJson(h.speakOfflineTTS(JSON.stringify(payload)), {ok: false, reason: 'invalid_response'});
     if(!res?.ok){
      ttsSessions.delete(playId);
      return {ok: false, playId, reason: res?.reason || 'speak_failed'};
     }
     return {ok: true, playId: res.playId || playId, reason: null};
    } catch(err) {
     ttsSessions.delete(playId);
     return {ok: false, playId, reason: err?.message || 'speak_throw'};
    }
   },
   stop(playId){
    if(playId) ttsSessions.delete(playId);
    else ttsSessions.clear();
    const h = host();
    if(!h || typeof h.stopTTS !== 'function') return false;
    try { return Boolean(h.stopTTS(String(playId || ''))); } catch { return false; }
   }
  };

  const ui = {
   registerBackHandler(fn){
    if(typeof fn !== 'function') return () => {};
    backHandlers.push(fn);
    return () => {
     const idx = backHandlers.indexOf(fn);
     if(idx >= 0) backHandlers.splice(idx, 1);
    };
   },
   handleNativeBack(){
    // Execute newest handler first; if any handler returns true, back press is consumed.
    for(let i = backHandlers.length - 1; i >= 0; i--){
     try {
      if(backHandlers[i]() === true) return true;
     } catch {}
    }
    return false;
   },
   setOrientationHint(mode){
    const h = host();
    if(!h || !capabilities().immersiveUI || typeof h.setOrientationHint !== 'function') return false;
    try { return Boolean(h.setOrientationHint(String(mode || 'sensor'))); } catch { return false; }
   },
   getSafeInsets,
   confirmExit(){
    const h = host();
    if(h && typeof h.confirmExit === 'function'){
     try { h.confirmExit(); return true; } catch { return false; }
    }
    return false;
   }
  };

  function _onNativeEvent(type, rawPayload){
   const payload = safeParseJson(rawPayload, rawPayload || {});
   if(type === 'audio_state'){
    cachedAudioState = normalizeAudioState(payload, 'android');
    emit('audio_state', cachedAudioState);
    return true;
   }
   if(type === 'safe_insets'){
    applySafeInsets(payload);
    emit('safe_insets', cachedInsets);
    return true;
   }
   if(type === 'back_pressed'){
    const consumed = ui.handleNativeBack();
    emit('back_pressed', {consumed});
    return consumed;
   }
   if(type === 'app_lifecycle'){
    const rawState = String(payload?.state || '').toLowerCase();
    const state = rawState === 'pause' || rawState === 'resume' ? rawState : 'unknown';
    const elapsedRealtimeMs = Number.isFinite(Number(payload?.elapsedRealtimeMs))
     ? Number(payload.elapsedRealtimeMs)
     : null;
    emit('app_lifecycle', {state, elapsedRealtimeMs});
    return true;
   }
   if(type === 'asr_partial' || type === 'asr_result' || type === 'asr_error'){
    const sid = payload?.sessionId;
    const entry = sid ? asrSessions.get(sid) : null;
    if(type === 'asr_partial'){
     entry?.onPartial?.(payload);
    } else if(type === 'asr_result'){
     asrSessions.delete(sid);
     entry?.onResult?.({...payload, source: 'offline_asr'});
    } else {
     asrSessions.delete(sid);
     entry?.onError?.(payload);
    }
    emit(type, payload);
    return Boolean(entry);
   }
   if(type === 'tts_start' || type === 'tts_done' || type === 'tts_error'){
    const pid = payload?.playId;
    const entry = pid ? ttsSessions.get(pid) : null;
    if(type === 'tts_start'){
     if(entry) entry.started = true;
     entry?.onStart?.(payload);
    } else if(type === 'tts_done'){
     ttsSessions.delete(pid);
     entry?.onDone?.({...payload, started: true, source: 'offline_tts'});
    } else {
     ttsSessions.delete(pid);
     entry?.onError?.({...payload, started: Boolean(entry?.started), source: 'offline_tts'});
    }
    emit(type, payload);
    return Boolean(entry);
   }
   emit(type, payload);
   return false;
  }

  function setMockAdapter(adapter){
   mockAdapter = adapter || null;
   cachedAudioState = null;
   cachedInsets = null;
   if(mockAdapter && doc?.documentElement){
    doc.documentElement.dataset.runtimePlatform = getRuntimeInfo().platform;
    getSafeInsets();
   }
  }

  function clearMockAdapter(){
   mockAdapter = null;
   cachedAudioState = null;
   cachedInsets = null;
   if(doc?.documentElement) doc.documentElement.dataset.runtimePlatform = isNative() ? getRuntimeInfo().platform : 'web';
  }

  // Initialize dataset & safe insets on boot when running inside Android shell.
  if(doc?.documentElement){
   doc.documentElement.dataset.runtimePlatform = getRuntimeInfo().platform;
   if(isNative()) getSafeInsets();
  }

  return {
   PROTOCOL_VERSION,
   isNative,
   getRuntimeInfo,
   capabilities,
   getAudioState,
   on,
   storage,
   asr,
   tts,
   ui,
   _onNativeEvent,
   setMockAdapter,
   clearMockAdapter
  };
 }

 const defaultBridge = createBridge();
 if(typeof module !== 'undefined' && module.exports){
  module.exports = {createBridge, ...defaultBridge};
 }
 global.NativeBridgeFactory = {createBridge};
 global.NativeBridge = defaultBridge;
})(typeof window !== 'undefined' ? window : globalThis);
