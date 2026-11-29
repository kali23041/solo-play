const test = require('node:test'), assert = require('node:assert'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const sdk = require('../lib/sdk');
const data = crypto.randomBytes(400000), sha1 = crypto.createHash('sha1').update(data).digest('hex');
const pkg = { size: data.length, sha1, url: 'a.zip' };
const serve = async fn => {
  const ranges = [];
  const s = http.createServer((q, r) => {
    const from = +(q.headers.range || '').replace(/\D/g, '') || 0;
    ranges.push(from);
    r.writeHead(from ? 206 : 200); r.end(data.subarray(from));
  }).listen(0);
  try { await fn(`http://127.0.0.1:${s.address().port}/a.zip`, ranges); } finally { s.closeAllConnections(); s.close(); }
};
const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sp-')), 'a.zip');

test('downloads and verifies', () => serve(async u => { const f = tmp(); await sdk.download(u, f, pkg, () => {}); assert.deepEqual(fs.readFileSync(f), data); }));
test('resumes a partial download', () => serve(async (u, ranges) => {
  const f = tmp(); fs.writeFileSync(f + '.part', data.subarray(0, 1000));
  await sdk.download(u, f, pkg, () => {});
  assert.deepEqual(ranges, [1000]); assert.deepEqual(fs.readFileSync(f), data);
}));
test('rejects a corrupt download', () => serve(async u => {
  const f = tmp();
  await assert.rejects(sdk.download(u, f, { ...pkg, sha1: 'bad' }, () => {}), /damaged/);
  assert.ok(!fs.existsSync(f));
}));
