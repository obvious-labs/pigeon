import { writeFile } from 'node:fs/promises';
import { vercelConfig } from '../../vercel';

/** Renders vercel.ts to the committed vercel.json manifest. */
const json = JSON.stringify(vercelConfig, null, 2) + '\n';
await writeFile('vercel.json', json);
process.stdout.write('wrote vercel.json\n');
