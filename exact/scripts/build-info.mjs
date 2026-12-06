// Facts fixed when the site is built, for the data module to read (#77): today, the copyright year. A page made at
// build may not read the clock while it renders (Exact refuses it), so the build writes the year here first, as the
// live site's footer took it at build time. build-info.json is generated and git-ignored; setup.sh and the build run this.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
writeFileSync(resolve(import.meta.dir, '../build-info.json'), JSON.stringify({ year: new Date().getFullYear() }) + '\n');
