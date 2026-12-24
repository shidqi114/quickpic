/** Records the short clip of each pose. */
export class LivePhotoRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];

  startRecording(stream: MediaStream) {
    void this.stopRecording();
    try {
      const mimeType = ['video/webm;codecs=vp9', 'video/webm'].find((type) => MediaRecorder.isTypeSupported(type)) ?? 'video/mp4';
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

  /** Ends the clip and gives its address, or '' when there is none. */
  stopRecording(): Promise<string> {
    const { recorder, chunks } = this;
    this.recorder = null;
    // A recording ends by itself when its camera closes, as the start screen's does. It never says "stop" a second time.
    if (!recorder || recorder.state === 'inactive') return Promise.resolve('');
    return new Promise((resolve) => {
      recorder.onstop = () => resolve(URL.createObjectURL(new Blob(chunks, { type: 'video/webm' })));
      recorder.stop();
    });
  }
}

export const livePhotoRecorder = new LivePhotoRecorder();
