import * as faceapi from "@vladmandic/face-api";

// Modellar avval lokal (/face-models) dan yuklanadi, agar topilmasa CDN fallback ishlaydi
const LOCAL_MODELS = "/face-models";
const CDN_MODELS_LIST = [
  "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model",
  "https://unpkg.com/@vladmandic/face-api@1.7.15/model",
];

export type FacingMode = "user" | "environment";

let loadingPromise: Promise<unknown> | null = null;
let tfReadyPromise: Promise<void> | null = null;
let ssdLoaded = false;

export async function ensureTfBackend(): Promise<void> {
  if (!tfReadyPromise) {
    tfReadyPromise = (async () => {
      const tf = faceapi.tf as unknown as {
        getBackend?: () => string | undefined;
        setBackend?: (name: string) => Promise<boolean>;
        ready?: () => Promise<void>;
      };
      if (!tf) return;
      const current = tf.getBackend?.();
      if (current && current !== "undefined" && current !== "wasm") {
        await tf.ready?.();
        return;
      }
      if (tf.setBackend) {
        let ok = await tf.setBackend("webgl").catch(() => false);
        if (ok) {
          await tf.ready?.().catch(() => {
            ok = false;
          });
        }
        const active = tf.getBackend?.();
        if (!ok || !active || active === "undefined" || active === "wasm") {
          await tf.setBackend("cpu").catch(() => {});
          await tf.ready?.();
        }
      } else {
        await tf.ready?.();
      }
    })().catch((err) => {
      tfReadyPromise = null;
      throw err;
    });
  }
  return tfReadyPromise;
}

async function hasLocalModels(): Promise<boolean> {
  try {
    const res = await fetch(`${LOCAL_MODELS}/tiny_face_detector_model-weights_manifest.json`, {
      method: "GET",
    });
    if (!res.ok) return false;
    const ct = res.headers.get("content-type") || "";
    return ct.includes("application/json") || ct.includes("text/plain");
  } catch {
    return false;
  }
}

async function loadFromUri(uri: string) {
  await ensureTfBackend();
  await Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri(uri),
    faceapi.nets.faceLandmark68Net.loadFromUri(uri),
    faceapi.nets.faceRecognitionNet.loadFromUri(uri),
    faceapi.nets.ssdMobilenetv1
      .loadFromUri(uri)
      .then(() => {
        ssdLoaded = true;
      })
      .catch(() => {
        ssdLoaded = false;
      }),
  ]);
}

export const loadModels = async () => {
  if (!loadingPromise) {
    loadingPromise = (async () => {
      await ensureTfBackend();
      const useLocal = await hasLocalModels();
      if (useLocal) {
        try {
          await loadFromUri(LOCAL_MODELS);
          return;
        } catch {
          // Fallback to CDN mirrors
        }
      }
      let lastErr: unknown = null;
      for (const cdnUri of CDN_MODELS_LIST) {
        try {
          await loadFromUri(cdnUri);
          return;
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr instanceof Error
        ? lastErr
        : new Error("Face ID modellarini yuklab bo'lmadi. Internet aloqasini tekshiring.");
    })().catch((err) => {
      loadingPromise = null;
      throw err;
    });
  }
  return loadingPromise;
};

export const detOptions = () =>
  ssdLoaded && faceapi.nets.ssdMobilenetv1.isLoaded
    ? new faceapi.SsdMobilenetv1Options({ minConfidence: 0.38 })
    : new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.28 });

export function l2Normalize(vec: number[]): number[] {
  let norm = 0;
  for (let i = 0; i < vec.length; i += 1) norm += vec[i] * vec[i];
  const mag = Math.sqrt(norm);
  if (!mag || !Number.isFinite(mag)) return vec;
  return vec.map((v) => v / mag);
}

export function euclideanDistance(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const len = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < len; i += 1) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

export { faceapi };

export async function acquireCameraStream(facingMode: FacingMode = "user"): Promise<MediaStream> {
  if (
    !window.isSecureContext &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1"
  ) {
    throw new Error("Kamera faqat HTTPS xavfsiz ulanishda ishlaydi.");
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Brauzeringiz kamera API'sini qo'llab-quvvatlamaydi.");
  }

  const attempts: MediaStreamConstraints[] =
    facingMode === "environment"
      ? [
          {
            video: { facingMode: { exact: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          },
          { video: { facingMode: { ideal: "environment" } }, audio: false },
          { video: true, audio: false },
        ]
      : [
          { video: { facingMode: { ideal: "user" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
          { video: { facingMode: { ideal: "user" }, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false },
          { video: true, audio: false },
        ];

  let lastErr: unknown = null;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastErr = err;
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
        break;
      }
    }
  }

  const name = lastErr instanceof DOMException ? lastErr.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    throw new Error(
      "Kameraga ruxsat berilmadi. Brauzer manzil satridagi qulf yoki kamera belgisini bosib «Ruxsat berish» (Allow) ni yoqing."
    );
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    throw new Error("Kompyuterda kamera qurilmasi topilmadi.");
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    throw new Error("Kamera boshqa dastur (Zoom, Telegram yoki boshqa oyna) tomonidan band qilingan.");
  }
  throw new Error("Kamerani ochib bo'lmadi. Ruxsat va kamera ulanishini tekshiring.");
}

export async function attachStreamToVideo(
  video: HTMLVideoElement,
  mediaStream: MediaStream
): Promise<MediaStream> {
  video.autoplay = true;
  video.muted = true;
  video.playsInline = true;
  video.setAttribute("autoplay", "");
  video.setAttribute("muted", "");
  video.setAttribute("playsinline", "");
  video.srcObject = mediaStream;

  await new Promise<void>((resolve) => {
    if (video.readyState >= 2 && video.videoWidth > 0) {
      resolve();
      return;
    }
    const onReady = () => {
      video.removeEventListener("loadeddata", onReady);
      video.removeEventListener("canplay", onReady);
      resolve();
    };
    video.addEventListener("loadeddata", onReady);
    video.addEventListener("canplay", onReady);
    setTimeout(resolve, 1500);
  });

  await video.play().catch(() => {});
  return mediaStream;
}

export async function startCamera(
  video: HTMLVideoElement,
  facingMode: FacingMode = "user"
): Promise<MediaStream> {
  const mediaStream = await acquireCameraStream(facingMode);
  return attachStreamToVideo(video, mediaStream);
}

export const stopCamera = (stream?: MediaStream | null) => {
  stream?.getTracks().forEach((t) => t.stop());
};

export function videoFrameToCanvas(
  vid: HTMLVideoElement,
  maxDim = 640,
  targetCanvas?: HTMLCanvasElement | null
): HTMLCanvasElement | null {
  const vw = vid.videoWidth;
  const vh = vid.videoHeight;
  if (!vw || !vh || vid.readyState < 2) return null;
  const scale = Math.min(1, maxDim / Math.max(vw, vh));
  const w = Math.max(1, Math.round(vw * scale));
  const h = Math.max(1, Math.round(vh * scale));
  const canvas = targetCanvas || document.createElement("canvas");
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(vid, 0, 0, w, h);
  return canvas;
}

function createPaddedCanvas(src: HTMLCanvasElement, padRatio = 0.28): HTMLCanvasElement {
  const padX = Math.round(src.width * padRatio);
  const padY = Math.round(src.height * padRatio);
  const out = document.createElement("canvas");
  out.width = src.width + padX * 2;
  out.height = src.height + padY * 2;
  const ctx = out.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(src, padX, padY);
  }
  return out;
}

async function imageFileToCanvas(file: File): Promise<HTMLCanvasElement> {
  const maxDim = 1024;
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      try {
        const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
        const w = Math.max(1, Math.round(bitmap.width * scale));
        const h = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) ctx.drawImage(bitmap, 0, 0, w, h);
        return canvas;
      } finally {
        bitmap.close();
      }
    } catch {
      // Fallback to HTMLImageElement if createImageBitmap rejects format
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Rasmni o'qib bo'lmadi (boshqa JPG/PNG rasm tanlang)"));
      img.src = url;
    });
    const nw = img.naturalWidth || img.width;
    const nh = img.naturalHeight || img.height;
    const scale = Math.min(1, maxDim / Math.max(nw, nh));
    const w = Math.max(1, Math.round(nw * scale));
    const h = Math.max(1, Math.round(nh * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.drawImage(img, 0, 0, w, h);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function detectAllFromCanvasFast(canvas: HTMLCanvasElement) {
  if (ssdLoaded && faceapi.nets.ssdMobilenetv1.isLoaded) {
    const ssdDets = await faceapi
      .detectAllFaces(canvas, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.36 }))
      .withFaceLandmarks()
      .withFaceDescriptors();
    if (ssdDets.length > 0) return ssdDets;
  }
  return faceapi
    .detectAllFaces(canvas, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.24 }))
    .withFaceLandmarks()
    .withFaceDescriptors();
}

export async function detectSingleFromCanvasRobust(canvas: HTMLCanvasElement) {
  const attempts: Array<{
    target: HTMLCanvasElement;
    opts: faceapi.SsdMobilenetv1Options | faceapi.TinyFaceDetectorOptions;
  }> = [];

  if (ssdLoaded && faceapi.nets.ssdMobilenetv1.isLoaded) {
    attempts.push({ target: canvas, opts: new faceapi.SsdMobilenetv1Options({ minConfidence: 0.34 }) });
  }
  attempts.push({
    target: canvas,
    opts: new faceapi.TinyFaceDetectorOptions({ inputSize: 512, scoreThreshold: 0.22 }),
  });

  // Yaqin/qirqilgan portretlar (avatar, pasport rasmi) uchun chetiga joy qo'shib qayta tekshirish
  const padded = createPaddedCanvas(canvas, 0.28);
  if (ssdLoaded && faceapi.nets.ssdMobilenetv1.isLoaded) {
    attempts.push({ target: padded, opts: new faceapi.SsdMobilenetv1Options({ minConfidence: 0.22 }) });
  }
  attempts.push({
    target: padded,
    opts: new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.16 }),
  });

  for (const attempt of attempts) {
    const dets = await faceapi
      .detectAllFaces(attempt.target, attempt.opts)
      .withFaceLandmarks()
      .withFaceDescriptors();
    if (dets.length > 0) {
      dets.sort(
        (a, b) =>
          b.detection.box.width * b.detection.box.height -
          a.detection.box.width * a.detection.box.height
      );
      return dets[0];
    }
  }
  return undefined;
}

export async function hasFaceInCanvasQuick(canvas: HTMLCanvasElement): Promise<boolean> {
  if (faceapi.nets.tinyFaceDetector.isLoaded) {
    const det = await faceapi.detectSingleFace(
      canvas,
      new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.25 })
    );
    if (det) return true;
  }
  if (ssdLoaded && faceapi.nets.ssdMobilenetv1.isLoaded) {
    const det = await faceapi.detectSingleFace(
      canvas,
      new faceapi.SsdMobilenetv1Options({ minConfidence: 0.32 })
    );
    if (det) return true;
  }
  return false;
}

export async function detectSingleFromFile(file: File) {
  await loadModels();
  const canvas = await imageFileToCanvas(file);
  return detectSingleFromCanvasRobust(canvas);
}

export async function detectAllFromFile(file: File) {
  await loadModels();
  const canvas = await imageFileToCanvas(file);
  if (ssdLoaded && faceapi.nets.ssdMobilenetv1.isLoaded) {
    const ssdDets = await faceapi
      .detectAllFaces(canvas, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.32 }))
      .withFaceLandmarks()
      .withFaceDescriptors();
    if (ssdDets.length > 0) return ssdDets;
  }
  const tinyDets = await faceapi
    .detectAllFaces(canvas, new faceapi.TinyFaceDetectorOptions({ inputSize: 512, scoreThreshold: 0.22 }))
    .withFaceLandmarks()
    .withFaceDescriptors();
  if (tinyDets.length > 0) return tinyDets;

  const padded = createPaddedCanvas(canvas, 0.28);
  if (ssdLoaded && faceapi.nets.ssdMobilenetv1.isLoaded) {
    const paddedSsd = await faceapi
      .detectAllFaces(padded, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.22 }))
      .withFaceLandmarks()
      .withFaceDescriptors();
    if (paddedSsd.length > 0) return paddedSsd;
  }
  return faceapi
    .detectAllFaces(padded, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.16 }))
    .withFaceLandmarks()
    .withFaceDescriptors();
}
