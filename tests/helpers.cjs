'use strict';
// Shared helpers for browser tests: a zero-dependency static file server.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const MIME = {
 '.html': 'text/html; charset=utf-8',
 '.md': 'text/markdown; charset=utf-8',
 '.js': 'text/javascript',
 '.cjs': 'text/javascript',
 '.css': 'text/css',
 '.json': 'application/json',
 '.png': 'image/png',
 '.webp': 'image/webp',
 '.mp3': 'audio/mpeg',
 '.woff2': 'font/woff2',
 '.pdf': 'application/pdf'
};

function serve(rootDir = path.resolve(__dirname, '..'), port = 8793){
 const server = http.createServer((req, res) => {
  try {
   const url = new URL(req.url, 'http://127.0.0.1');
   const name = decodeURIComponent(url.pathname);
   let file = path.join(rootDir, name);
   if(!file.startsWith(rootDir)){ res.writeHead(403); res.end(); return; }
   if(name.endsWith('/')) file = path.join(file, 'index.html');
   const data = fs.readFileSync(file);
   res.writeHead(200, {
    'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': 'no-store'
   });
   res.end(data);
  } catch {
   res.writeHead(404); res.end('not found');
  }
 });
 return new Promise(resolve => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if(require.main === module){
 const port = Number(process.argv[2]) || 8793;
 serve(path.resolve(__dirname, '..'), port).then(() => {
  console.log('月光邮局本地服务：http://127.0.0.1:' + port + '/ （Ctrl+C 停止）');
 });
}

module.exports = {serve};
