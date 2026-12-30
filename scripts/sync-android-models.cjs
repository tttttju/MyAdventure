'use strict';
// Downloads & verifies Phase 1 Sherpa-ONNX Android AAR + offline Silero VAD,
// Moonshine Base EN int8 ASR, and Kokoro-82M int8 EN (en-GB / en-US) TTS models.
// All large binaries are kept outside Git (.gitignore) for reproducible local/CI APK builds.
// Usage:
//   node scripts/sync-android-models.cjs            # download missing artifacts
//   node scripts/sync-android-models.cjs --check    # verify presence without downloading
//   node scripts/sync-android-models.cjs --dry-run  # print plan & target paths
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const LIBS_DIR = path.join(ROOT, 'android/app/libs');
const MODELS_DIR = path.join(ROOT, 'android/app/src/main/assets/models');

const ARTIFACTS = [
 {
  id: 'sherpa-aar',
  label: 'Sherpa-ONNX Android AAR (v1.13.8)',
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/v1.13.8/sherpa-onnx-1.13.8.aar',
  kind: 'file',
  dest: path.join(LIBS_DIR, 'sherpa-onnx-1.13.8.aar'),
  requiredFiles: [path.join(LIBS_DIR, 'sherpa-onnx-1.13.8.aar')]
 },
 {
  id: 'silero-vad',
  label: 'Silero VAD ONNX (~0.6 MB)',
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx',
  kind: 'file',
  dest: path.join(MODELS_DIR, 'vad/silero_vad.onnx'),
  requiredFiles: [path.join(MODELS_DIR, 'vad/silero_vad.onnx')]
 },
 {
  id: 'moonshine-asr',
  label: 'Moonshine Base EN v2 quantized ASR (~106 MB)',
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-moonshine-base-en-quantized-2026-02-27.tar.bz2',
  kind: 'tar.bz2',
  destDir: path.join(MODELS_DIR, 'asr'),
  requiredFiles: [
   path.join(MODELS_DIR, 'asr/tokens.txt'),
   path.join(MODELS_DIR, 'asr/encoder_model.ort'),
   path.join(MODELS_DIR, 'asr/decoder_model_merged.ort')
  ]
 },
 {
  id: 'kokoro-tts',
  label: 'Kokoro-82M int8 EN v0.19 dual-accent TTS (~98 MB)',
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-int8-en-v0_19.tar.bz2',
  kind: 'tar.bz2',
  destDir: path.join(MODELS_DIR, 'tts'),
  requiredFiles: [
   path.join(MODELS_DIR, 'tts/model.int8.onnx'),
   path.join(MODELS_DIR, 'tts/voices.bin'),
   path.join(MODELS_DIR, 'tts/tokens.txt'),
   path.join(MODELS_DIR, 'tts/espeak-ng-data/phontab')
  ]
 }
];

function isArtifactReady(item){
 return item.requiredFiles.every(f => fs.existsSync(f) && fs.statSync(f).size > 0);
}

function downloadFile(url, outPath){
 fs.mkdirSync(path.dirname(outPath), {recursive: true});
 const tmpPath = outPath + '.part';
 try {
  execFileSync('curl', ['-fL', '--retry', '3', '--retry-delay', '2', '-o', tmpPath, url], {stdio: 'inherit'});
  fs.renameSync(tmpPath, outPath);
 } catch(err) {
  try { fs.rmSync(tmpPath, {force: true}); } catch {}
  throw err;
 }
}

function extractTarBz2StripRoot(archivePath, destDir){
 fs.rmSync(destDir, {recursive: true, force: true});
 fs.mkdirSync(destDir, {recursive: true});
 execFileSync('tar', ['-xjf', archivePath, '--strip-components=1', '-C', destDir], {stdio: 'inherit'});
 // Prune sample audio files not needed at runtime so APK stays lean.
 fs.rmSync(path.join(destDir, 'test_wavs'), {recursive: true, force: true});
}

function checkModels(){
 const results = ARTIFACTS.map(a => ({
  id: a.id,
  label: a.label,
  ready: isArtifactReady(a),
  missing: a.requiredFiles.filter(f => !fs.existsSync(f)).map(f => path.relative(ROOT, f))
 }));
 return {
  ok: results.every(r => r.ready),
  results
 };
}

function syncModels({dryRun = false, check = false} = {}){
 if(check) return checkModels();
 if(dryRun){
  return {
   ok: true,
   dryRun: true,
   artifacts: ARTIFACTS.map(a => ({
    id: a.id,
    label: a.label,
    url: a.url,
    ready: isArtifactReady(a),
    target: path.relative(ROOT, a.dest || a.destDir)
   }))
  };
 }

 const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'moonlight-sherpa-'));
 try {
  for(const item of ARTIFACTS){
   if(isArtifactReady(item)){
    console.log(`[skip] ${item.label} already present`);
    continue;
   }
   console.log(`[download] ${item.label}`);
   if(item.kind === 'file'){
    downloadFile(item.url, item.dest);
   } else if(item.kind === 'tar.bz2'){
    const archivePath = path.join(tmpRoot, item.id + '.tar.bz2');
    downloadFile(item.url, archivePath);
    console.log(`[extract] ${item.id} -> ${path.relative(ROOT, item.destDir)}`);
    extractTarBz2StripRoot(archivePath, item.destDir);
    fs.rmSync(archivePath, {force: true});
   }
  }
 } finally {
  fs.rmSync(tmpRoot, {recursive: true, force: true});
 }

 const manifest = {
  syncedAt: new Date().toISOString(),
  artifacts: ARTIFACTS.map(a => ({id: a.id, url: a.url, ready: isArtifactReady(a)}))
 };
 fs.mkdirSync(MODELS_DIR, {recursive: true});
 fs.writeFileSync(path.join(MODELS_DIR, '.models-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
 return checkModels();
}

if(require.main === module){
 const args = process.argv.slice(2);
 const dryRun = args.includes('--dry-run');
 const check = args.includes('--check');
 const res = syncModels({dryRun, check});
 if(dryRun){
  for(const a of res.artifacts){
   console.log(`${a.ready ? '[ready]' : '[fetch]'} ${a.id}: ${a.label} -> ${a.target}`);
  }
 } else if(check){
  for(const r of res.results){
   console.log(`${r.ready ? 'OK' : 'MISSING'} ${r.id}: ${r.label}${r.missing.length ? ' (missing: ' + r.missing.join(', ') + ')' : ''}`);
  }
  if(!res.ok) process.exitCode = 1;
 } else {
  if(!res.ok){
   console.error('Model sync finished with missing files:', res.results.filter(r => !r.ready));
   process.exitCode = 1;
  } else {
   console.log('All Phase 1 Sherpa-ONNX AAR & offline ASR/TTS models synced and verified.');
  }
 }
}

module.exports = {ARTIFACTS, checkModels, syncModels};
