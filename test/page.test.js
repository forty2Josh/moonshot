// The scripts only a browser runs still have to parse, and the page has to list files that exist
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url), page = readFileSync(new URL('index.html', root), 'utf8');
const scripts = [...page.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);

test('every script on the page parses', () => {
  assert.ok(scripts.length > 20);
  for (const file of scripts) assert.doesNotThrow(() => new vm.Script(readFileSync(new URL(file, root), 'utf8'), { filename: file }));
});

test('every element the app looks up is on the page', () => {
  const ids = new Set([...page.matchAll(/id="([^"]+)"/g)].map((m) => m[1])), app = readFileSync(new URL('src/app.js', root), 'utf8');
  for (const [, id] of app.matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(ids.has(id), id);
});
