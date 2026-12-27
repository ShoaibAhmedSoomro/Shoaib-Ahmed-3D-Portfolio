// Run: node scripts/check-fetch-file.mjs (Node 22.18 or newer)
import assert from "node:assert";
import { createServer } from "node:http";
import { fetchFile } from "../src/utils/fetchFile.ts";

const asked = {};
const server = createServer((req, res) => {
  const n = (asked[req.url] = (asked[req.url] ?? 0) + 1);
  if (req.url === "/silent" && n === 1) return; // never answers
  if (req.url === "/half" && n === 1) return res.write("ha"); // stops partway
  if (req.url === "/dropped" && n === 1) return req.socket.destroy();
  if (req.url === "/dead") return;
  if (req.url === "/slow") {
    // Slower in total than the limit, but never quiet.
    let i = 0;
    const timer = setInterval(() => (i++ < 8 ? res.write("x") : (clearInterval(timer), res.end())), 100);
    return;
  }
  res.end("whole");
}).listen(0);
const at = (path) => `http://localhost:${server.address().port}${path}`;
const get = async (path) => (await fetchFile(at(path), 400)).text();

for (const path of ["/silent", "/half", "/dropped"]) {
  assert.equal(await get(path), "whole", path);
  assert.equal(asked[path], 2, path);
}
// Arriving slowly is not stuck, so it may not be restarted.
assert.equal(await get("/slow"), "xxxxxxxx");
assert.equal(asked["/slow"], 1);
await assert.rejects(get("/dead"));
assert.equal(asked["/dead"], 4);
console.log("fetchFile: all checks passed");
server.closeAllConnections();
server.close();
