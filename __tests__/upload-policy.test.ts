import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assetName, plannedAssets, sessionFolder, shotsTaken } from '../src/lib/booth/sessionAssets.ts';
import { checkBoothUpload, checkBrandUpload, checkDelete, checkGif } from '../src/lib/server/uploadPolicy.ts';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const CLIP = 'data:video/webm;base64,AAAA';
const NOW = Date.UTC(2026, 0, 1);
const LAST = 'qp_exp_20260401';
const booth = (body: Record<string, unknown>) => checkBoothUpload({ image: PNG, folder: 'ev1/session_ab12', publicId: 'strip', ...body }, 'ownerA', NOW);

describe('what a photobox may store', () => {
  it('puts each file in its session, in the folder of the Owner', () => {
    assert.deepEqual(booth({ tags: ['qp_exp_20260108'] }), {
      image: PNG, video: false, folder: 'quickpic/ownerA/ev1/session_ab12', name: 'strip', tags: ['qp_exp_20260108', 'qp_s_session_ab12'],
    });
    assert.deepEqual(booth({ publicId: 'shot-50' }), {
      image: PNG, video: false, folder: 'quickpic/ownerA/ev1/session_ab12', name: 'shot-50', tags: [LAST, 'qp_s_session_ab12', 'qp_shots_session_ab12'],
    });
    assert.deepEqual(booth({ publicId: 'live-01', image: CLIP }), {
      image: CLIP, video: true, folder: 'quickpic/ownerA/ev1/session_ab12', name: 'live-01', tags: [LAST, 'qp_s_session_ab12'],
    });
  });
  it('takes every file a photobox sends', () => {
    const session = { id: 'session_ab12', eventId: 'tpl gala/2026', compositeUrl: 'x', rawPhotos: Array(50).fill('x'), livePhotos: [{ photoIndex: 49, gifUrl: 'x' }] };
    for (const { kind, index } of plannedAssets(session)) {
      const file = booth({ folder: sessionFolder(session), publicId: assetName(kind, index), image: kind === 'live' ? CLIP : PNG });
      assert.ok(typeof file !== 'string', `${kind} ${index}: ${file}`);
    }
  });
  it('decides itself when a file goes: tags of the caller don\'t count, and no file stays for ever', () => {
    for (const tags of [undefined, 'qp_exp_20260108', ['qp_exp_99991231'], ['brand', 'frame'], [7, null], Array(500).fill('a')]) {
      const file = booth({ tags });
      assert.ok(typeof file !== 'string');
      assert.deepEqual(file.tags, [LAST, 'qp_s_session_ab12']);
    }
  });
  it('refuses every folder that is not one session', () => {
    for (const folder of [undefined, '', 'session_ab12', '../ownerB', 'a/../b', '/etc', 'a//b', 'a/b/c', 'quickpic/ownerB%2f', '../s', 'e/..', 'e/s\n', ['e', 's']]) {
      assert.equal(booth({ folder }), 'folder', String(folder));
    }
  });
  it('refuses names that no session has', () => {
    for (const publicId of [undefined, '', '../x', 'shot-51', 'shot-1', 'shot-00', 'gif', 'logo', 'strip/x', 'constructor', ['strip']]) assert.equal(booth({ publicId }), 'publicId', String(publicId));
  });
  it('refuses addresses, scripts, other files and big ones', () => {
    for (const image of [undefined, null, {}, 'https://evil.example/x.png', 'file:///etc/passwd', 'data:text/html;base64,AAAA', 'data:image/svg+xml;base64,AAAA', 'ftp://x', `${PNG}\n<x>`, CLIP]) {
      assert.equal(booth({ image }), 'image', String(image));
    }
    assert.equal(booth({ publicId: 'live-01' }), 'image');
    assert.equal(booth({ image: 'data:image/png;base64,' + 'A'.repeat(15 * 1024 * 1024) }), 'size');
  });
  it('makes the GIF of a session from its own shots only', () => {
    const gif = { shotsTag: 'qp_shots_session_ab12', folder: 'quickpic/ownerA/e/session_ab12', name: 'gif', tags: [LAST, 'qp_s_session_ab12'] };
    assert.deepEqual(checkGif({ folder: 'e/session_ab12', shotsTag: 'qp_shots_session_of_another', publicId: 'logo', tags: ['x'] }, 'ownerA', NOW), gif);
    assert.equal(checkGif({ folder: '../x' }, 'ownerA', NOW), 'folder');
  });
});

describe('what the dashboard may store', () => {
  it('keeps frames apart from logos and backgrounds, each for the Roles that use them', () => {
    assert.deepEqual(checkBrandUpload({ image: PNG, folder: 'quickpic_frames' }, 'ownerA'), {
      image: PNG, video: false, folder: 'quickpic_brand/ownerA/quickpic_frames', tags: ['frame'], pages: ['frames'],
    });
    assert.deepEqual(checkBrandUpload({ image: PNG, publicId: 'strip', tags: ['qp_exp_20200101'] }, 'ownerA'), {
      image: PNG, video: false, folder: 'quickpic_brand/ownerA', tags: ['brand'], pages: ['photobox', 'sharing'],
    });
  });
  it('takes pictures only, and no other folder', () => {
    assert.equal(checkBrandUpload({ image: CLIP, resourceType: 'video' }, 'ownerA'), 'image');
    for (const folder of ['../ownerB', 'e/session_ab12', 'quickpic', 7, ['x']]) assert.equal(checkBrandUpload({ image: PNG, folder }, 'ownerA'), 'folder', String(folder));
  });
});

describe('delete policy', () => {
  const ID = 'session_0123456789abcdef0123456789abcdef';
  const files = (body: Record<string, unknown>, owner = 'ownerA') => {
    const found = checkDelete(body, owner);
    assert.ok(typeof found !== 'string', `refused: ${found}`);
    return found.map((f) => f.publicId);
  };

  it('names every file the photobox uploaded, and only those', () => {
    const session = {
      id: ID,
      eventId: 'tpl gala/2026',
      compositeUrl: 'data:strip',
      rawPhotos: ['data:a', '', 'data:c'],
      livePhotos: [{ photoIndex: 0, gifUrl: 'blob:a' }, { photoIndex: 3, gifUrl: 'blob:d' }],
    };
    const found = checkDelete({ id: session.id, eventId: session.eventId, shots: shotsTaken(session) }, 'ownerA');
    assert.ok(typeof found !== 'string');
    for (const { kind, index } of [...plannedAssets(session), { kind: 'gif' as const, index: undefined }]) {
      const publicId = `quickpic/ownerA/${sessionFolder(session)}/${assetName(kind, index)}`;
      assert.deepEqual(found.filter((f) => f.publicId === publicId), [{ publicId, video: kind === 'live' }], publicId);
    }
    assert.equal(found.length, 2 + 2 * 4);
    assert.ok(found.every((f) => f.publicId.startsWith(`quickpic/ownerA/tpl_gala_2026/${ID}/`)));
  });
  it('stays inside the Owner\'s folder whatever the event is called', () => {
    for (const eventId of ['../ownerB', '..', '.', '/', '', '*', '%2e%2e%2f', 'a/../../ownerB/e', '\\..\\ownerB', 'x'.repeat(500)]) {
      for (const id of files({ id: ID, eventId, shots: 1 })) assert.match(id, new RegExp(`^quickpic/ownerA/[A-Za-z0-9_-]{1,80}/${ID}/[a-z0-9-]+$`), eventId);
    }
  });
  it('refuses ids that are not one session', () => {
    for (const id of [undefined, null, '', ' ', '.', '..', '*', '%', 'a/b', '../ownerB/e/s', `${ID}/..`, `${ID}*`, `${ID}\n`, 'x'.repeat(81), 7, [ID], { id: ID }]) {
      assert.equal(checkDelete({ id, eventId: 'e', shots: 1 }, 'ownerA'), 'id', JSON.stringify(id));
    }
    assert.equal(checkDelete({ id: ID, eventId: ['..'], shots: 1 }, 'ownerA'), 'eventId');
  });
  it('refuses a missing or odd Owner instead of deleting for everyone', () => {
    for (const owner of ['', '.', '..', 'a/b', '*', 'ownerA/e']) assert.equal(checkDelete({ id: ID, eventId: 'e', shots: 1 }, owner), 'owner', owner);
  });
  it('takes a sensible number of photos', () => {
    for (const shots of [undefined, null, -1, 1.5, 51, 1e9, NaN, Infinity, '3', [3]]) assert.equal(checkDelete({ id: ID, shots }, 'ownerA'), 'shots', String(shots));
    assert.equal(files({ id: ID, shots: 0 }).length, 2);
    assert.equal(files({ id: ID, shots: 50 }).length, 102);
  });
});
