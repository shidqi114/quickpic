import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { checkGif, checkUpload } from '../src/lib/server/uploadPolicy.ts';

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
