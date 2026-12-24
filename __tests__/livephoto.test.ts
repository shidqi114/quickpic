import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LivePhotoRecorder } from '../src/lib/livephoto.ts';

/** Acts like the browser's: closing the camera ends the recording, and stop() then does nothing. */
class FakeRecorder {
  static all: FakeRecorder[] = [];
  static isTypeSupported = () => true;
  state = 'inactive';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor() {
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

const clips = new Map<string, Blob>();
URL.createObjectURL = (blob) => {
  const url = `clip-${clips.size}`;
  clips.set(url, blob as Blob);
  return url;
};

test('a pose gets its clip', async () => {
  const live = new LivePhotoRecorder();
  live.startRecording(stream);
  FakeRecorder.all.at(-1)!.give('pose 1');
  assert.equal(await clips.get(await live.stopRecording())!.text(), 'pose 1');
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
  assert.equal(await clips.get(await live.stopRecording())!.text(), 'second try');
});
