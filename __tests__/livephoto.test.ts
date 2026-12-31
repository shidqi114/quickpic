import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LivePhotoRecorder } from '../src/lib/livephoto.ts';

/** Acts like the browser's: closing the camera ends the recording, and stop() then does nothing. */
class FakeRecorder {
  static all: FakeRecorder[] = [];
  static supported = /webm/;
  static isTypeSupported = (type: string) => FakeRecorder.supported.test(type);
  state = 'inactive';
  mimeType: string;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor(_stream: MediaStream, { mimeType }: { mimeType: string }) {
    this.mimeType = mimeType;
    FakeRecorder.all.push(this);
  }
  start() {
    this.state = 'recording';
  }
  give(text: string) {
    this.ondataavailable?.({ data: new Blob([text]) });
  }
  stop() {
    if (this.state === 'inactive') return;
    this.state = 'inactive';
    setTimeout(() => this.onstop?.(), 1);
  }
}
Object.assign(globalThis, { MediaRecorder: FakeRecorder });
const stream = {} as MediaStream;

/** Node has no FileReader. */
class FakeReader {
  result: string | null = null;
  error = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readAsDataURL(file: Blob) {
    void file.arrayBuffer().then((bytes) => {
      this.result = `data:${file.type};base64,${Buffer.from(bytes).toString('base64')}`;
      this.onload?.();
    });
  }
}
Object.assign(globalThis, { FileReader: FakeReader });
const clip = (text: string) => `data:video/webm;base64,${Buffer.from(text).toString('base64')}`;

test('a pose gets its clip', async () => {
  const live = new LivePhotoRecorder();
  live.startRecording(stream);
  FakeRecorder.all.at(-1)!.give('pose 1');
  assert.equal(await live.stopRecording(), clip('pose 1'));
});

test('a clip is an MP4 where the browser can make one', async () => {
  FakeRecorder.supported = /mp4|webm/;
  const live = new LivePhotoRecorder();
  live.startRecording(stream);
  FakeRecorder.all.at(-1)!.give('pose 1');
  assert.match(await live.stopRecording(), /^data:video\/mp4;base64,/);
  FakeRecorder.supported = /webm/;
});

test('a camera that closed during the recording means no clip, and never a wait', async () => {
  const live = new LivePhotoRecorder();
  live.startRecording(stream);
  FakeRecorder.all.at(-1)!.stop();
  assert.equal(await live.stopRecording(), '');
  assert.equal(await new LivePhotoRecorder().stopRecording(), '');
});

test('shooting a pose again leaves the first try out of the clip', async () => {
  const live = new LivePhotoRecorder();
  live.startRecording(stream);
  const first = FakeRecorder.all.at(-1)!;
  first.give('first try');
  live.startRecording(stream);
  assert.equal(first.state, 'inactive');
  first.give('late');
  FakeRecorder.all.at(-1)!.give('second try');
  assert.equal(await live.stopRecording(), clip('second try'));
});
