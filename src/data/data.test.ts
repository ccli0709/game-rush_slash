import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { isChunkReachable, ProjectDataSchema } from '../core/index.ts';

async function loadBuiltInProject() {
  const [stagesRaw, chunksRaw] = await Promise.all([
    fs.readFile(new URL('./stages.json', import.meta.url), 'utf8'),
    fs.readFile(new URL('./chunks.json', import.meta.url), 'utf8'),
  ]);
  return ProjectDataSchema.parse({
    version: 1,
    stages: JSON.parse(stagesRaw),
    chunks: JSON.parse(chunksRaw),
  });
}

describe('Built-in Stages & Chunks Data Integrity', () => {
  it('validates all built-in stages and chunks against ProjectDataSchema', async () => {
    const project = await loadBuiltInProject();

    assert.ok(project.stages.length >= 3, 'Should have at least 3 stages');
    assert.ok(project.chunks.length >= 8, 'Should have at least 8 endless chunks');

    const ids = new Set<string>();
    for (const item of [...project.stages, ...project.chunks]) {
      assert.equal(ids.has(item.id), false, `Duplicate level id: ${item.id}`);
      ids.add(item.id);
    }
  });

  it('covers difficulty tiers 1 to 5 and guarantees reachable chunk transitions', async () => {
    const project = await loadBuiltInProject();
    const difficulties = new Set(project.chunks.map((c) => c.chunkMeta?.difficulty));

    for (let d = 1; d <= 5; d++) {
      assert.equal(difficulties.has(d), true, `Missing chunk for difficulty ${d}`);
    }

    for (const prev of project.chunks) {
      const hasNext = project.chunks.some(
        (next) =>
          prev.chunkMeta !== undefined &&
          next.chunkMeta !== undefined &&
          isChunkReachable(prev.chunkMeta.exitY, next.chunkMeta.entryY),
      );
      assert.equal(hasNext, true, `Chunk ${prev.id} has no reachable successor`);
    }
  });
});
