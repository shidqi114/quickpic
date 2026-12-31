import { asDataUrl } from './picture.ts';

/** The first one this browser can record. Every phone plays an MP4 and can keep it among its photos; iPhones had trouble with WebM for years. */
const TYPES = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm'];

/** Records the short clip of each pose. */
export class LivePhotoRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];

  /** False also when the camera of the recording has closed. */
  get recording() {
    return this.recorder?.state === 'recording';
  }

  startRecording(stream: MediaStream) {
    void this.stopRecording();
    try {
      const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type)) ?? 'video/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data?.size > 0) chunks.push(event.data);
      };
      recorder.start(200);
      this.recorder = recorder;
      this.chunks = chunks;
    } catch (e) {
      console.warn('No clip for this pose:', e);
    }
  }

  /** Ends the clip and gives it as a data URL, or '' when there is none. */
  stopRecording(): Promise<string> {
    const { recorder, chunks } = this;
    this.recorder = null;
    // A recording ends by itself when its camera closes, as the start screen's does. It never says "stop" a second time.
    if (!recorder || recorder.state === 'inactive') return Promise.resolve('');
    return new Promise((resolve) => {
      recorder.onstop = () => void asDataUrl(new Blob(chunks, { type: recorder.mimeType.split(';')[0] || 'video/webm' })).then(resolve, () => resolve(''));
      recorder.stop();
    });
  }
}

export const livePhotoRecorder = new LivePhotoRecorder();
