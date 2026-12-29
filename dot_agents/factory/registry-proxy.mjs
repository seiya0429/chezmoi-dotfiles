// The only way out of the box that installs packages: an HTTPS tunnel to one host, nothing else.
import { createServer } from 'node:http';
import { connect } from 'node:net';
const host = process.argv[2];
const s = createServer((_q, r) => { r.statusCode = 403; r.end(); });
s.on('connect', (q, c, head) => {
  c.on('error', () => {});
  if (q.url !== `${host}:443`) { console.error(`refused ${q.url}`); c.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
  const up = connect(443, host, () => { c.write('HTTP/1.1 200 OK\r\n\r\n'); up.write(head); up.pipe(c); c.pipe(up); });
  up.on('error', () => c.destroy()); up.on('close', () => c.destroy()); c.on('close', () => up.destroy());
  up.setTimeout(30000, () => up.destroy()); // a connection that went silent is closed, so that npm asks again instead of waiting for minutes
});
s.listen(0, '127.0.0.1', () => console.log(s.address().port));
process.stdin.on('end', () => process.exit(0)).resume(); // ends with the program that started it
