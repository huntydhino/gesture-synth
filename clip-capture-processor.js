class RecentClipCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.capacityFrames = sampleRate * 30;
    this.leftRing = new Float32Array(this.capacityFrames);
    this.rightRing = new Float32Array(this.capacityFrames);
    this.writeIndex = 0;
    this.framesWritten = 0;
    this.loopCapture = null;

    this.port.onmessage = (event) => {
      if (event.data.type === "get-clip") {
        this.sendRecentClip(event.data.frames);
      } else if (event.data.type === "capture-loop") {
        this.loopCapture = {
          startFrame: event.data.startFrame,
          frames: event.data.frames,
          capturedFrames: 0,
          left: new Float32Array(event.data.frames),
          right: new Float32Array(event.data.frames),
        };
      }
    };
  }

  process(inputs, outputs) {
    const output = outputs[0];
    output?.forEach((channel) => channel.fill(0));
    const input = inputs[0];
    if (!input || input.length === 0) return true;

    const left = input[0];
    const right = input[1] || left;
    for (let frame = 0; frame < left.length; frame += 1) {
      this.leftRing[this.writeIndex] = left[frame];
      this.rightRing[this.writeIndex] = right[frame];
      this.writeIndex = (this.writeIndex + 1) % this.capacityFrames;
    }
    this.framesWritten = Math.min(this.capacityFrames, this.framesWritten + left.length);

    if (this.loopCapture) {
      const capture = this.loopCapture;
      const blockStartFrame = currentFrame;
      const firstFrame = Math.max(0, capture.startFrame - blockStartFrame);
      const lastFrame = Math.min(left.length, capture.startFrame + capture.frames - blockStartFrame);
      if (lastFrame > firstFrame) {
        const captureOffset = blockStartFrame + firstFrame - capture.startFrame;
        capture.left.set(left.subarray(firstFrame, lastFrame), captureOffset);
        capture.right.set(right.subarray(firstFrame, lastFrame), captureOffset);
        capture.capturedFrames += lastFrame - firstFrame;
      }

      if (capture.capturedFrames === capture.frames) {
        this.loopCapture = null;
        this.port.postMessage({
          type: "clip-data",
          left: capture.left.buffer,
          right: capture.right.buffer,
          sampleRate,
          frames: capture.frames,
        }, [capture.left.buffer, capture.right.buffer]);
      }
    }

    return true;
  }

  sendRecentClip(requestedFrames) {
    const frames = Math.min(this.framesWritten, requestedFrames, this.capacityFrames);
    const left = new Float32Array(frames);
    const right = new Float32Array(frames);
    const startIndex = (this.writeIndex - frames + this.capacityFrames) % this.capacityFrames;
    const firstPartLength = Math.min(frames, this.capacityFrames - startIndex);
    left.set(this.leftRing.subarray(startIndex, startIndex + firstPartLength));
    right.set(this.rightRing.subarray(startIndex, startIndex + firstPartLength));

    const remaining = frames - firstPartLength;
    if (remaining > 0) {
      left.set(this.leftRing.subarray(0, remaining), firstPartLength);
      right.set(this.rightRing.subarray(0, remaining), firstPartLength);
    }

    this.port.postMessage({
      type: "clip-data",
      left: left.buffer,
      right: right.buffer,
      sampleRate,
      frames,
    }, [left.buffer, right.buffer]);
  }
}

registerProcessor("recent-clip-capture", RecentClipCaptureProcessor);
