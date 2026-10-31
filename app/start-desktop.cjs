const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn, exec } = require('child_process');

const PORT = 1420;
const DIST_DIR = path.resolve(__dirname, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.pdf': 'application/pdf',
};

// Scan computer PDFs helper (same as in vite.config.ts)
const SKIP_DIRS = new Set([
  'appdata', 'node_modules', 'target', 'dist', 'build', 'vendor', 'windows',
  'program files', 'program files (x86)', 'programdata', 'system volume information'
]);

function scanComputerPdfs() {
  const home = process.env.USERPROFILE || process.env.HOME || '';
  const searchRoots = [
    path.join(home, 'Downloads'),
    path.join(home, 'Documents'),
    path.join(home, 'Desktop'),
  ].filter(p => fs.existsSync(p));

  const items = [];
  const maxDepth = 4;

  function walk(currentDir, depth) {
    if (depth > maxDepth || items.length >= 150) return;
    let entries;
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (items.length >= 150) break;
      const full = path.join(currentDir, ent.name);
      if (ent.isDirectory()) {
        if (!ent.name.startsWith('.') && !SKIP_DIRS.has(ent.name.toLowerCase())) {
          walk(full, depth + 1);
        }
      } else if (ent.isFile() && ent.name.toLowerCase().endsWith('.pdf')) {
        try {
          const st = fs.statSync(full);
          items.push({
            path: full,
            title: ent.name.replace(/\.pdf$/i, ''),
            file_size: st.size,
            modified_ms: st.mtimeMs,
            folder: path.basename(currentDir),
          });
        } catch { /* ignore */ }
      }
    }
  }

  for (const root of searchRoots) {
    walk(root, 0);
  }
  return items;
}

const server = http.createServer((req, res) => {
  // Handle /api/scan-pdfs
  if (req.url === '/api/scan-pdfs') {
    try {
      const pdfs = scanComputerPdfs();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(pdfs));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: String(err) }));
    }
    return;
  }

  // Handle /__deniz_local_file
  if (req.url.startsWith('/__deniz_local_file')) {
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      const filePath = u.searchParams.get('path');
      if (!filePath || !fs.existsSync(filePath)) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('File not found');
        return;
      }
      const st = fs.statSync(filePath);
      res.writeHead(200, {
        'Content-Type': 'application/pdf',
        'Content-Length': st.size,
      });
      fs.createReadStream(filePath).pipe(res);
    } catch {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Error reading file');
    }
    return;
  }

  // Static file serving from DIST_DIR
  let parsedUrl;
  try {
    parsedUrl = new URL(req.url, `http://127.0.0.1:${PORT}`);
  } catch {
    parsedUrl = { pathname: '/' };
  }

  let pathname = parsedUrl.pathname;
  if (pathname === '/') pathname = '/index.html';

  let filePath = path.join(DIST_DIR, pathname);

  // Security: Prevent path traversal
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  // If file doesn't exist, fallback to index.html (SPA routing)
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  try {
    const data = fs.readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000',
    });
    res.end(data);
  } catch (readErr) {
    res.writeHead(500);
    res.end('Error loading asset');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Deniz v1.0.5 running on http://127.0.0.1:${PORT}`);

  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const dataDir = path.join(process.env.LOCALAPPDATA || '', 'Deniz', 'edge-profile');

  if (fs.existsSync(edgePath)) {
    console.log('Launching Deniz in native desktop app window...');
    const child = spawn(
      edgePath,
      [
        `--app=http://127.0.0.1:${PORT}`,
        `--user-data-dir=${dataDir}`,
        '--window-size=1440,900',
        '--disable-extensions',
      ],
      { detached: false, stdio: 'ignore' }
    );

    child.on('exit', () => {
      console.log('Deniz desktop window closed. Exiting server.');
      process.exit(0);
    });
  } else {
    console.log('Opening default browser...');
    exec(`start http://127.0.0.1:${PORT}`);
  }
});
