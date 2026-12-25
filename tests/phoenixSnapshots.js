// Real `phoenix` status objects, recorded from the Klipper module (phoenix-for-klipper) running in a simulated
// printer. Each file is one run: [{ label, command_before, status }]. To take newer ones, copy the files over.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function readSnapshots(directory) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((name) => name.endsWith('.json'))
    .flatMap((name) =>
      JSON.parse(readFileSync(join(directory, name), 'utf8')).map(({ label, status }) => ({
        name: `${name}: ${label}`,
        status,
      })),
    );
}
