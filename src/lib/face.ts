import * as faceapi from "@vladmandic/face-api";

// Modellar avval lokal (/face-models) dan yuklanadi, agar topilmasa CDN fallback ishlaydi
const LOCAL_MODELS = "/face-models";
const CDN_MODELS = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model";

let loadingPromise: Promise<unknown> | null = null;

async function loadFromUri(uri: string) {
  await Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri(uri),
    faceapi.nets.faceLandmark68Net.loadFromUri(uri),
    faceapi.nets.faceRecognitionNet.loadFromUri(uri),
  ]);
}

export const loadModels = async () => {
  if (!loadingPromise) {
    loadingPromise = loadFromUri(LOCAL_MODELS)
      .catch(() => loadFromUri(CDN_MODELS))
      .catch((err) => {
        loadingPromise = null;
        throw err;
      });
  }
  return loadingPromise;
};

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

// Eye Aspect Ratio (ko'z yumilganda qiymat keskin kamayadi)
export const ear = (e: Array<{ x: number; y: number }>) =>
  (dist(e[1], e[5]) + dist(e[2], e[4])) / (2 * dist(e[0], e[3]));

export const detOptions = () =>
  new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.38 });

export { faceapi };

export async function startCamera(video: HTMLVideoElement): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Brauzeringiz kamera API'sini qo'llab-quvvatlamaydi");
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
    audio: false,
  });
  video.srcObject = stream;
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
  });
  await video.play();
  return stream;
}

export const stopCamera = (stream?: MediaStream | null) => {
  stream?.getTracks().forEach((t) => t.stop());
};

async function imageFileToCanvas(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Rasmni o'qib bo'lmadi"));
      img.src = url;
    });
    const maxDim = 1024;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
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

export async function detectSingleFromFile(file: File) {
  await loadModels();
  const canvas = await imageFileToCanvas(file);
  return faceapi
    .detectSingleFace(canvas, detOptions())
    .withFaceLandmarks()
    .withFaceDescriptor();
}

export async function detectAllFromFile(file: File) {
  await loadModels();
  const canvas = await imageFileToCanvas(file);
  return faceapi
    .detectAllFaces(canvas, detOptions())
    .withFaceLandmarks()
    .withFaceDescriptors();
}
