'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {collectRuntimeFiles, syncAndroidAssets} = require('../scripts/sync-android-assets.cjs');

// 1. Collect runtime files must include core entry, native-bridge, vocab-plan, art & voice,
//    and exclude lock files, tests, tasks, scripts, and git metadata.
const files = collectRuntimeFiles();
assert.ok(files.includes('index.html'));
assert.ok(files.includes('game.js'));
assert.ok(files.includes('src/native-bridge.js'));
assert.ok(files.includes('src/time-guard.js'));
assert.ok(files.includes('data/local-data.js'));
assert.ok(files.includes('data/vocab-plan.json'));
assert.ok(files.some(f => f.startsWith('assets/art/') && f.endsWith('.webp')));
assert.ok(files.some(f => f.startsWith('assets/voice/en-GB/') && f.endsWith('.mp3')));
assert.ok(!files.some(f => f.includes('.art-lock.json') || f.includes('.voice-lock.json')));
assert.ok(!files.some(f => f.startsWith('tests/') || f.startsWith('tasks/') || f.startsWith('scripts/')));

// 2. Dry-run and real mirror into a temp directory + check pass
const dry = syncAndroidAssets({dryRun: true});
assert.equal(dry.ok, true);
assert.equal(dry.filesCount, files.length);
assert.ok(dry.totalBytes > 1024 * 1024, 'Runtime bundle should contain full offline assets');

const tmpDest = fs.mkdtempSync(path.join(os.tmpdir(), 'moonlight-android-sync-'));
try {
 const synced = syncAndroidAssets({destDir: tmpDest});
 assert.equal(synced.ok, true);
 assert.equal(synced.filesCount, files.length);
 assert.ok(fs.existsSync(path.join(tmpDest, 'index.html')));
 assert.ok(fs.existsSync(path.join(tmpDest, 'src/native-bridge.js')));
 assert.ok(fs.existsSync(path.join(tmpDest, '.sync-manifest.json')));

 const checked = syncAndroidAssets({destDir: tmpDest, check: true});
 assert.equal(checked.ok, true);
 assert.equal(checked.missing.length, 0);
 assert.equal(checked.stale.length, 0);
} finally {
 fs.rmSync(tmpDest, {recursive: true, force: true});
}

// 3. Static sanity check of Android Kotlin shell files matching NativeBridge contract
const root = path.resolve(__dirname, '..');
const bridgeKt = fs.readFileSync(path.join(root, 'android/app/src/main/java/com/moonlightpost/app/MoonlightBridge.kt'), 'utf8');
const activityKt = fs.readFileSync(path.join(root, 'android/app/src/main/java/com/moonlightpost/app/MainActivity.kt'), 'utf8');
const manifestXml = fs.readFileSync(path.join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');

for(const method of ['getRuntimeInfoJson', 'getAudioStateJson', 'getSafeInsetsJson', 'loadState', 'saveState', 'exportReport', 'setOrientationHint', 'startASR', 'speakOfflineTTS']){
 assert.ok(bridgeKt.includes('fun ' + method + '('), 'MoonlightBridge.kt must expose ' + method);
}
assert.ok(activityKt.includes('WebViewAssetLoader'), 'MainActivity.kt must serve local assets via WebViewAssetLoader');
assert.ok(activityKt.includes('addJavascriptInterface(bridge, "MoonlightAndroid")'));
assert.ok(activityKt.includes('notifySafeInsetsChanged()'), 'MainActivity.kt must replay safe_insets after page load');
assert.ok(!manifestXml.includes('android.permission.INTERNET'), 'Offline child privacy baseline must NOT declare INTERNET permission');

const workflowYml = fs.readFileSync(path.join(root, 'android/android-apk.workflow.yml.example'), 'utf8');
assert.ok(workflowYml.includes('workflow_dispatch'), 'Cloud APK workflow template must be manually triggered');
assert.ok(workflowYml.includes('npm run android:sync'), 'Cloud APK workflow template must mirror offline web assets');
assert.ok(workflowYml.includes('assembleDebug'), 'Cloud APK workflow template must build Debug APK');

console.log('PASS: android asset sync (' + files.length + ' files), Kotlin shell contract, and cloud APK workflow verification');
