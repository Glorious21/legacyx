// Serves this folder on a free local port.
const http = require("http"), fs = require("fs"), path = require("path");
const TYPES = { html: "text/html", js: "text/javascript", json: "application/json", jpg: "image/jpeg", png: "image/png", svg: "image/svg+xml", woff2: "font/woff2" };
module.exports = () => new Promise((done) => {
  const server = http.createServer((req, res) => {
    const file = path.join(__dirname, decodeURIComponent(req.url.split("?")[0]));
    if (!file.startsWith(__dirname) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": TYPES[file.split(".").pop()] || "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(file).pipe(res);
  });
  server.listen(0, "127.0.0.1", () => done(server));
});
