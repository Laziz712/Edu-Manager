import * as faceapi from "@vladmandic/face-api";

// Modellar lokal serverdan (/face-models) yuklanadi — tez va ishonchli ishlaydi
const MODELS = "/face-models";

let loadingPromise: Promise<unknown> | null = null;

export const loadModels = async () => {
  if (!loadingPromise) {
    loadingPromise = Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODELS),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODELS),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODELS),
    ]).catch((err) => {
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
  new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.45 });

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
    if (video.readyState >= 1 && video.videoWidth > 0) {
      resolve();
      return;
    }
    const onMeta = () => {
      video.removeEventListener("loadedmetadata", onMeta);
      resolve();
    };
    video.addEventListener("loadedmetadata", onMeta);
  });
  await video.play();
  return stream;
}

export const stopCamera = (stream?: MediaStream | null) => {
  stream?.getTracks().forEach((t) => t.stop());
};

export async function detectSingleFromFile(file: File) {
  await loadModels();
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Rasmni o'qib bo'lmadi"));
      img.src = url;
    });
    return await faceapi
      .detectSingleFace(img, detOptions())
      .withFaceLandmarks()
      .withFaceDescriptor();
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function detectAllFromFile(file: File) {
  await loadModels();
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Rasmni o'qib bo'lmadi"));
      img.src = url;
    });
    return await faceapi
      .detectAllFaces(img, detOptions())
      .withFaceLandmarks()
      .withFaceDescriptors();
  } finally {
    URL.revokeObjectURL(url);
  }
}
