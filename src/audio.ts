export class CarnivalAudio {
  private context: AudioContext | null = null;
  private enabled = false;
  private lastTickAt = 0;

  enable(): void {
    this.enabled = true;
    if (!this.context) {
      this.context = new AudioContext();
    }
    if (this.context.state === "suspended") {
      void this.context.resume();
    }
  }

  lever(): void {
    if (!this.enabled) return;
    this.tone("triangle", 120, 82, 0.11, 0.06);
  }

  launch(): void {
    if (!this.enabled) return;
    this.noise(0.18, 0.035);
  }

  tick(segment: number): void {
    if (!this.enabled || !this.context) return;
    const now = performance.now();
    if (now - this.lastTickAt < 45) return;
    this.lastTickAt = now;
    this.tone("square", segment % 2 ? 1040 : 820, 760, 0.03, 0.018);
  }

  result(): void {
    if (!this.enabled || !this.context) return;
    [220, 330, 440].forEach((frequency, index) => {
      window.setTimeout(
        () => this.tone("sine", frequency, frequency * 0.985, 0.18, 0.04),
        index * 55,
      );
    });
  }

  finale(): void {
    if (!this.enabled || !this.context) return;
    [392, 523, 659, 784].forEach((frequency, index) => {
      window.setTimeout(
        () => this.tone(index % 2 ? "triangle" : "sine", frequency, frequency, 0.36, 0.025),
        index * 52,
      );
    });
  }

  private tone(
    type: OscillatorType,
    from: number,
    to: number,
    duration: number,
    volume: number,
  ): void {
    if (!this.context || !this.enabled) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    oscillator.connect(gain).connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  private noise(duration: number, volume: number): void {
    if (!this.context || !this.enabled) return;
    const sampleCount = Math.ceil(this.context.sampleRate * duration);
    const buffer = this.context.createBuffer(1, sampleCount, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < data.length; index += 1) {
      data[index] = (Math.random() * 2 - 1) * (1 - index / data.length);
    }

    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    const now = this.context.currentTime;

    filter.type = "bandpass";
    filter.frequency.setValueAtTime(360, now);
    filter.frequency.exponentialRampToValueAtTime(170, now + duration);
    filter.Q.value = 0.8;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.buffer = buffer;
    source.connect(filter).connect(gain).connect(this.context.destination);
    source.start(now);
  }
}
