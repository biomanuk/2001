// Runs the Hub's workflows and activities. One process; restart it any time.

import { NativeConnection, Worker } from '@temporalio/worker';
import { fileURLToPath } from 'node:url';
import { createActivities, type Deps } from './activities.js';
import { ClaudeBrain } from './brain.js';
import { GmailMailer } from './gmail.js';
import { HttpLedger } from './ledger.js';
import { TelegramNotifier } from './notify.js';
import { migrate } from './db.js';

export const TASK_QUEUE = 'clementine-hub';

export async function runWorker(deps?: Deps, address = process.env.TEMPORAL_ADDRESS ?? 'localhost:7233') {
  await migrate();
  const connection = await NativeConnection.connect({ address });
  const worker = await Worker.create({
    connection,
    namespace: process.env.TEMPORAL_NAMESPACE ?? 'default',
    taskQueue: TASK_QUEUE,
    workflowsPath: fileURLToPath(new URL('./workflows.ts', import.meta.url)),
    activities: createActivities(deps ?? {
      brain: new ClaudeBrain(), mailer: new GmailMailer(), ledger: new HttpLedger(), notifier: new TelegramNotifier(),
    }),
  });
  return { worker, connection };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { worker } = await runWorker();
  console.log(`Hub worker running on ${TASK_QUEUE}. Mail mode: ${process.env.HUB_MAIL === 'live' ? 'LIVE' : 'dry run'}`);
  await worker.run();
}
