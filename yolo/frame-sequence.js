const directory = new URL("./assets/frames-1920/", import.meta.url);
const previewDirectory = new URL("./assets/frames-preview/", import.meta.url);

const preloadConcurrency = 6;
const landmarkGrace = 40;
const previewStride = 4;
const previewBatch = 16;

async function readAsset(name, method, options, preview = false) {
  const url = new URL(name, preview ? previewDirectory : directory);
  url.searchParams.set("v", preview ? "1" : "5");
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`Frame asset unavailable: ${name}`);
  return response[method]();
}

export async function loadSequence(canvas, onPaint, { landmarks = [], onUnavailable } = {}) {
  const manifest = await readAsset("manifest.json", "json", {
    priority: "high",
    signal: AbortSignal.timeout(6500),
  });
  canvas.width = manifest.width;
  canvas.height = manifest.height;
  return new FrameSequence(canvas, manifest, onPaint, onUnavailable, landmarks);
}

function unpack(buffer) {
  const header = new DataView(buffer);
  const count = header.getUint32(0, true);
  const pack = new Blob([buffer], { type: "image/webp" });
  let offset = (count + 1) * 4;
  return Array.from({ length: count }, (_, frame) => {
    const length = header.getUint32((frame + 1) * 4, true);
    const image = pack.slice(offset, offset + length, pack.type);
    offset += length;
    return image;
  });
}

class FrameSequence {
  constructor(canvas, manifest, onPaint, onUnavailable, landmarks) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d", { alpha: false });
    if (!this.context) throw new Error("Canvas unavailable");
    this.manifest = manifest;
    this.onPaint = onPaint;
    this.onUnavailable = onUnavailable;
    this.landmarks = [...new Set(landmarks.map((seconds) => Math.floor(seconds * manifest.fps)))]
      .sort((a, b) => a - b);
    this.packCount = Math.ceil(manifest.count / manifest.batch);
    const bitmapBudget = (navigator.deviceMemory <= 4 ? 56 : 96) * 1024 * 1024;
    const bytesPerFrame = manifest.width * manifest.height * 4;
    this.bitmapLimit = Math.max(3, Math.floor(bitmapBudget / bytesPerFrame));
    this.packs = new Map();
    this.loadingPacks = new Set();
    this.failures = new Map();
    this.decoded = new Map();
    this.decoding = new Set();
    this.failedFrames = new Set();
    this.previewPacks = new Map();
    this.previewLoading = new Set();
    this.previewFailed = new Set();
    this.previewFailedFrames = new Set();
    this.previewBitmaps = new Map();
    this.previewDecoding = false;
    this.previewCount = Math.ceil(manifest.count / previewStride);
    this.target = -1;
    this.drawn = -1;
    this.drawnSharp = false;
    this.direction = 1;
    this.visible = false;
    this.direct = false;
    this.landmark = -1;
    this.landmarkUntil = 0;
    this.animation = 0;
  }

  show(time, { jump = false, visible = true, immediate = false } = {}) {
    const { count, fps } = this.manifest;
    const frame = Math.min(count - 1, Math.max(0, Math.floor(time * fps)));
    if (frame === this.target && visible === this.visible && !jump) return;

    const previous = this.target;
    const direction = Math.sign(frame - previous);
    const keepsLandmarks = !jump && visible && this.visible && previous >= 0 &&
      frame > 0 && frame < count - 1;
    this.visible = visible;
    this.direct = !keepsLandmarks;
    this.target = frame;
    if (!keepsLandmarks || (direction && direction !== this.direction)) this.landmark = -1;
    if (direction) this.direction = direction;

    if (keepsLandmarks && direction) {
      const crossed = direction > 0
        ? this.landmarks.findLast((index) => previous < index && index < frame)
        : this.landmarks.find((index) => frame < index && index < previous);
      if (crossed !== undefined) {
        const now = performance.now();
        // Keep only the latest landmark and share one short deadline.
        if (this.landmark < 0 || now >= this.landmarkUntil) this.landmarkUntil = now + landmarkGrace;
        this.landmark = crossed;
      }
    }

    if (!visible && this.animation) {
      cancelAnimationFrame(this.animation);
      this.animation = 0;
    }
    if (visible && immediate && this.frameToPaint() !== undefined) {
      if (this.animation) cancelAnimationFrame(this.animation);
      this.paint(performance.now());
    } else {
      this.update();
    }
  }

  frameToPaint() {
    if (this.target === this.drawn && this.drawnSharp) return undefined;
    if (this.decoded.has(this.target)) {
      return { frame: this.target, bitmap: this.decoded.get(this.target), sharp: true };
    }

    // Use the closest available image while the full-resolution target decodes.
    let best;
    let distance = 13;
    const direction = Math.sign(this.target - this.drawn);
    if (!this.direct && this.drawn >= 0) {
      for (const [frame, bitmap] of this.decoded) {
        const gap = (this.target - frame) * direction;
        if ((frame - this.drawn) * direction > 0 && gap > 0 && gap < distance) {
          best = { frame, bitmap, sharp: true };
          distance = gap;
        }
      }
    }

    const currentGap = this.drawn < 0 ? Infinity : Math.abs(this.drawn - this.target);
    distance = Math.min(distance, currentGap, this.direct ? previewStride : 13);
    for (const [sample, bitmap] of this.previewBitmaps) {
      const frame = sample * previewStride;
      const gap = Math.abs(frame - this.target);
      const overshoot = this.drawn >= 0 && (frame - this.target) * direction > previewStride / 2;
      if (gap >= distance || overshoot || frame === this.drawn) continue;
      best = { frame, bitmap, sharp: false };
      distance = gap;
    }
    return best;
  }

  queuePaint() {
    if (this.animation || !this.visible) return;
    if (this.decoded.has(this.landmark) || this.frameToPaint() !== undefined) {
      this.animation = requestAnimationFrame(this.paint);
    }
  }

  paint = (now) => {
    this.animation = 0;
    if (!this.visible) return;
    let next;
    if (this.landmark >= 0) {
      const advances = (this.landmark - this.drawn) * this.direction > 0;
      const bitmap = this.decoded.get(this.landmark);
      if (advances && now <= this.landmarkUntil && bitmap) {
        next = { frame: this.landmark, bitmap, sharp: true };
      }
      this.landmark = -1;
    }

    next ??= this.frameToPaint();
    if (next === undefined) return;
    const { frame, bitmap, sharp } = next;
    this.context.drawImage(bitmap, 0, 0, this.canvas.width, this.canvas.height);
    this.drawn = frame;
    this.drawnSharp = sharp;
    this.onPaint(frame / this.manifest.fps, sharp && frame === this.target);
    this.update();
  };

  fetchPack(index, priority) {
    this.loadingPacks.add(index);
    const name = String(index).padStart(3, "0") + ".pack";
    readAsset(name, "arrayBuffer", { priority })
      .then(unpack)
      .then((images) => this.packs.set(index, images))
      .catch(() => {
        this.failures.set(index, (this.failures.get(index) ?? 0) + 1);
      })
      .finally(() => {
        this.loadingPacks.delete(index);
        this.update();
      });
  }

  trimDecoded() {
    if (this.decoded.size <= this.bitmapLimit) return;
    const important = this.importantFrame();
    const candidates = [...this.decoded.keys()].filter((frame) => frame !== important);
    const farthest = candidates.reduce((a, b) =>
      Math.abs(a - this.target) > Math.abs(b - this.target) ? a : b);
    this.decoded.get(farthest).close();
    this.decoded.delete(farthest);
  }

  needsPack(index) {
    return index >= 0 && index < this.packCount && !this.packs.has(index) &&
      !this.loadingPacks.has(index) && (this.failures.get(index) ?? 0) < 2;
  }

  preload() {
    if (this.packs.size === this.packCount) return;
    const center = Math.floor(this.target / this.manifest.batch);

    // Reserve a request slot for the current frame while the full queue runs.
    if (this.loadingPacks.size <= preloadConcurrency && this.needsPack(center)) {
      this.fetchPack(center, "high");
    }

    for (const offset of [1, -1, 2, -2]) {
      if (this.loadingPacks.size >= preloadConcurrency) return;
      const index = center + offset * this.direction;
      if (this.needsPack(index)) this.fetchPack(index, "auto");
    }

    // Prepare the next chapter beat and the immediate playback direction.
    const next = this.importantFrame();
    const ahead = Math.floor(next / this.manifest.batch);
    if (this.loadingPacks.size < preloadConcurrency && this.needsPack(ahead)) this.fetchPack(ahead, "low");
  }

  importantFrame() {
    if (this.landmark >= 0) return this.landmark;
    const ahead = (frame) => {
      const distance = (frame - this.target) * this.direction;
      return distance > 0 && distance <= this.manifest.fps * 1.5;
    };
    const upcoming = this.direction > 0 ? this.landmarks.find(ahead) : this.landmarks.findLast(ahead);
    return upcoming ?? -1;
  }

  previewIndex(frame = this.target) {
    return Math.max(0, Math.min(this.previewCount - 1, Math.round(frame / previewStride)));
  }

  preparePreview() {
    const sample = this.previewIndex();
    const center = Math.floor(sample / previewBatch);
    const ahead = Math.floor(this.previewIndex(this.target + this.direction * 32) / previewBatch);
    for (const index of new Set([center, ahead])) {
      const limit = index === center ? 3 : 2;
      if (this.previewLoading.size >= limit || this.previewPacks.has(index) ||
          this.previewLoading.has(index) || this.previewFailed.has(index)) continue;
      this.previewLoading.add(index);
      const name = String(index).padStart(3, "0") + ".pack";
      readAsset(name, "arrayBuffer", { priority: index === center ? "high" : "low" }, true)
        .then(unpack)
        .then((images) => this.previewPacks.set(index, images))
        .catch(() => this.previewFailed.add(index))
        .finally(() => {
          this.previewLoading.delete(index);
          this.update();
        });
    }

    const image = this.previewPacks.get(center)?.[sample % previewBatch];
    if (!image || this.previewDecoding || this.previewBitmaps.has(sample) ||
        this.decoded.has(this.target) || this.previewFailedFrames.has(sample)) return;
    this.previewDecoding = true;
    createImageBitmap(image)
      .then((bitmap) => {
        this.previewBitmaps.set(sample, bitmap);
        if (this.previewBitmaps.size <= 4) return;
        const oldest = this.previewBitmaps.keys().next().value;
        this.previewBitmaps.get(oldest).close();
        this.previewBitmaps.delete(oldest);
      })
      .catch(() => this.previewFailedFrames.add(sample))
      .finally(() => {
        this.previewDecoding = false;
        this.update();
      });
  }

  update() {
    const { target, drawn, manifest } = this;
    this.preload();
    if (!this.visible) return;
    this.preparePreview();
    this.queuePaint();

    if (target !== drawn && (this.failedFrames.has(target) ||
        (this.failures.get(Math.floor(target / manifest.batch)) ?? 0) >= 2)) {
      this.onUnavailable?.();
    }

    const important = this.importantFrame();
    const candidates = [target];
    if (important >= 0) candidates.push(important);
    const neighbors = Math.min(3, Math.floor((this.bitmapLimit - candidates.length) / 2));
    for (let offset = 1; offset <= neighbors; offset++) {
      candidates.push(target + offset * this.direction, target - offset * this.direction);
    }
    for (const frame of candidates) {
      // Leave a slot for the next exact frame when the visitor changes direction.
      if (this.decoding.size >= (frame === target ? 4 : 3)) break;
      if (frame < 0 || frame >= manifest.count || this.decoded.has(frame) || this.decoding.has(frame) || this.failedFrames.has(frame)) continue;
      const images = this.packs.get(Math.floor(frame / manifest.batch));
      if (!images) continue;

      this.decoding.add(frame);
      createImageBitmap(images[frame % manifest.batch])
        .then((bitmap) => {
          this.decoded.set(frame, bitmap);
          this.trimDecoded();
        })
        .catch(() => this.failedFrames.add(frame))
        .finally(() => {
          this.decoding.delete(frame);
          this.update();
        });
    }
  }
}
