import { copyFile, cp, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

const root = import.meta.dirname;
const output = join(root, 'dist');

await rm(output, { recursive: true, force: true });
await mkdir(output);
await copyFile(join(root, 'index.html'), join(output, 'index.html'));

for (const site of ['AI炒股/dist', 'AI读书/website/dist']) {
  await cp(join(root, site), join(output, site), { recursive: true });
}

await cp(join(root, 'AI影像/site'), join(output, 'AI影像'), { recursive: true });

await cp(join(root, 'AI模拟'), join(output, 'AI模拟'), { recursive: true });

console.log('dist/：已汇总首页和四个子站的静态构建产物。');
