import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { versionnerModule, versionnerPage } from '../scripts/versionner.mjs';

const site = new URL('../site/', import.meta.url);
test('chaque module du site est demandé avec la version publiée', async () => {
  for (const f of (await readdir(site)).filter((x) => x.endsWith('.js'))) {
    const code = await readFile(new URL(f, site), 'utf8');
    const sortie = versionnerModule(code, 'abc');
    assert.equal(/['"]\.\/[\w-]+\.js['"]/.test(sortie), false, f);
    assert.equal(sortie.split('?v=abc').length, code.split(/'\.\/[\w-]+\.js'/).length, f);
  }
  const page = versionnerPage(await readFile(new URL('index.html', site), 'utf8'), 'abc');
  assert.match(page, /src="app\.js\?v=abc"/);
  assert.match(page, /href="style\.css\?v=abc"/);
});
