'use strict';
// Mirrors runtime web game files into android/app/src/main/assets/www/ without bloating git.
// Supports --dry-run, --check, and --dest <dir> (for isolated testing).
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_DEST = path.join(ROOT, 'android/app/src/main/assets/www');

const TOP_LEVEL_FILES = [
 'index.html',
 'style.css',
 'manifest.json',
 'art.js',
 'crossing.js',
 'game.js'
];

const RUNTIME_DATA_FILES = [
 'data/local-data.js',
 'data/quests.json',
 'data/story.json',
 'data/starters-vocab.json',
 'data/vocab-plan.json'
];

const RUNTIME_DIRS = [
 'src',
 'assets/art',
 'assets/voice',
 'assets/fonts',
 'assets/icons'
];

const EXCLUDED_NAMES = new Set([
 '.DS_Store',
 '.art-lock.json',
 '.voice-lock.json'
]);

function walkRuntimeFiles(rootDir, relDir, out){
 const absDir = path.join(rootDir, relDir);
 if(!fs.existsSync(absDir)) return;
 for(const entry of fs.readdirSync(absDir, {withFileTypes: true})){
  if(EXCLUDED_NAMES.has(entry.name)) continue;
  const rel = path.posix.join(relDir, entry.name);
  if(entry.isDirectory()){
   walkRuntimeFiles(rootDir, rel, out);
  } else if(entry.isFile()){
   out.push(rel);
  }
 }
}

function collectRuntimeFiles(rootDir = ROOT){
 const files = [];
 for(const rel of [...TOP_LEVEL_FILES, ...RUNTIME_DATA_FILES]){
  if(fs.existsSync(path.join(rootDir, rel))) files.push(rel);
 }
 for(const dir of RUNTIME_DIRS){
  walkRuntimeFiles(rootDir, dir, files);
 }
 return files.sort();
}

function syncAndroidAssets({rootDir = ROOT, destDir = DEFAULT_DEST, dryRun = false, check = false} = {}){
 const files = collectRuntimeFiles(rootDir);
 let totalBytes = 0;
 const missing = [];
 const stale = [];

 for(const rel of files){
  const srcPath = path.join(rootDir, rel);
  const srcStat = fs.statSync(srcPath);
  totalBytes += srcStat.size;
  if(check){
   const dstPath = path.join(destDir, rel);
   if(!fs.existsSync(dstPath)){
    missing.push(rel);
   } else {
    const dstStat = fs.statSync(dstPath);
    if(dstStat.size !== srcStat.size) stale.push(rel);
   }
  }
 }

 if(check){
  return {ok: missing.length === 0 && stale.length === 0, filesCount: files.length, totalBytes, missing, stale};
 }

 if(dryRun){
  return {ok: true, dryRun: true, filesCount: files.length, totalBytes, destDir, files};
 }

 fs.rmSync(destDir, {recursive: true, force: true});
 fs.mkdirSync(destDir, {recursive: true});

 for(const rel of files){
  const srcPath = path.join(rootDir, rel);
  const dstPath = path.join(destDir, rel);
  fs.mkdirSync(path.dirname(dstPath), {recursive: true});
  fs.copyFileSync(srcPath, dstPath);
 }

 const manifest = {
  syncedAt: new Date().toISOString(),
  filesCount: files.length,
  totalBytes
 };
 fs.writeFileSync(path.join(destDir, '.sync-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
 return {ok: true, filesCount: files.length, totalBytes, destDir};
}

if(require.main === module){
 const args = process.argv.slice(2);
 const dryRun = args.includes('--dry-run');
 const check = args.includes('--check');
 const destIdx = args.indexOf('--dest');
 const destDir = destIdx >= 0 && args[destIdx + 1] ? path.resolve(args[destIdx + 1]) : DEFAULT_DEST;
 const res = syncAndroidAssets({destDir, dryRun, check});
 const mb = (res.totalBytes / (1024 * 1024)).toFixed(2);
 if(check){
  if(!res.ok){
   console.error(`Android assets out of sync: ${res.missing.length} missing, ${res.stale.length} size-mismatched. Run: npm run android:sync`);
   process.exitCode = 1;
  } else {
   console.log(`Android assets OK: ${res.filesCount} files (${mb} MiB)`);
  }
 } else if(dryRun){
  console.log(`Dry-run Android sync: ${res.filesCount} runtime files (${mb} MiB) -> ${res.destDir}`);
 } else {
  console.log(`Synced ${res.filesCount} runtime files (${mb} MiB) -> ${res.destDir}`);
 }
}

module.exports = {collectRuntimeFiles, syncAndroidAssets};
