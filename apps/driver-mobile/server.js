/**
 * Driver Mobile App Preview Server (Android Viewport Simulator)
 * Port: 3001
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3001;

const server = http.createServer((req, res) => {
  const filePath = path.join(__dirname, 'public', req.url === '/' ? 'index.html' : req.url);
  fs.readFile(filePath, (err, content) => {
    if (err) {
      // Fallback to index.html
      const fallback = path.join(__dirname, 'public', 'index.html');
      fs.readFile(fallback, (err2, content2) => {
        if (err2) {
          res.writeHead(404);
          res.end('Not Found');
        } else {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' });
          res.end(content2);
        }
      });
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime = ext === '.css' ? 'text/css' : (ext === '.js' ? 'application/javascript' : 'text/html');
    res.writeHead(200, { 'Content-Type': `${mime}; charset=UTF-8` });
    res.end(content);
  });
});

server.listen(PORT, () => {
  console.log(`================================================================`);
  console.log(`Driver Mobile Android App (Simulator / Preview)`);
  console.log(`Running at: http://localhost:${PORT}`);
  console.log(`Connected to Operations Server at http://localhost:3000`);
  console.log(`================================================================`);
});
