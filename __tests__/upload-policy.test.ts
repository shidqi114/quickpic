import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assetName, plannedAssets, sessionFolder, shotsTaken } from '../src/lib/booth/sessionAssets.ts';
import { checkDelete, checkGif, checkUpload } from '../src/lib/server/uploadPolicy.ts';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const ROOT = 'quickpic/ownerA';

describe('upload policy', () => {
  it('puts every file under the caller\'s folder', () => {
    const r = checkUpload({ image: PNG, folder: 'ev1/session_ab12', publicId: 'strip', tags: ['qp_exp_20270101'] }, ROOT);
    assert.ok(typeof r !== 'string');
    assert.equal(r.folder, 'quickpic/ownerA/ev1/session_ab12');
  });
  it('refuses a way out of the folder', () => {
    for (const folder of ['../ownerB', 'a/../b', '/etc', 'a//b', 'quickpic/ownerB%2f', 'a/b/c/d/e'])
      assert.equal(checkUpload({ image: PNG, folder }, ROOT), 'folder', folder);
  });
  it('refuses remote URLs, scripts and other file types', () => {
    for (const image of ['https://evil.example/x.png', 'file:///etc/passwd', 'data:text/html;base64,AAAA', 'data:image/svg+xml;base64,AAAA', 'ftp://x'])
      assert.equal(checkUpload({ image }, ROOT), 'image', image);
    assert.equal(checkUpload({ image: 'data:video/mp4;base64,AAAA' }, ROOT), 'image');
    assert.ok(typeof checkUpload({ image: 'data:video/mp4;base64,AAAA', resourceType: 'video' }, ROOT) !== 'string');
  });
  it('refuses big files, odd ids and tags', () => {
    assert.equal(checkUpload({ image: 'data:image/png;base64,' + 'A'.repeat(15 * 1024 * 1024) }, ROOT), 'size');
    assert.equal(checkUpload({ image: PNG, publicId: '../x' }, ROOT), 'publicId');
    assert.equal(checkUpload({ image: PNG, tags: ['ok', 'bad tag'] }, ROOT), 'tags');
    assert.equal(checkUpload({ image: PNG, tags: Array(11).fill('a') }, ROOT), 'tags');
  });
  it('limits the GIF route to a session shots tag in the caller\'s folder', () => {
    const ok = checkGif({ shotsTag: 'qp_shots_session_ab12cd', folder: 'e/s', publicId: 'gif', tags: ['t'] }, ROOT);
    assert.ok(typeof ok !== 'string' && ok.folder === 'quickpic/ownerA/e/s');
    assert.equal(checkGif({ shotsTag: 'brand', folder: 'e/s', publicId: 'gif' }, ROOT), 'tags');
    assert.equal(checkGif({ shotsTag: 'qp_shots_session_ab12cd', folder: '../x', publicId: 'gif' }, ROOT), 'folder');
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
