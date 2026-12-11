// Setup commands: `npm run seed` loads the records; `npm run schedules` installs the clock.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { migrate, pool } from './db.js';
import { Hub } from './hub.js';

const cmd = process.argv[2];
await migrate();
const hub = await Hub.connect();

if (cmd === 'seed') {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const { records } = JSON.parse(readFileSync(path.join(here, '..', 'db', 'seed.json'), 'utf8'));
  for (const r of records) await hub.upsertRecord(r);
  console.log(`Loaded ${records.length} records.`);
} else if (cmd === 'schedules') {
  for (const line of await hub.installSchedules()) console.log(line);
} else {
  console.log('Use: seed | schedules');
}
await pool.end();
process.exit(0);
