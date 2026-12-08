import * as faceapi from "@vladmandic/face-api";

// Modellar CDN'dan olinadi. Ishlab chiqarishda ularni o'z serveringizga ko'chirib, shu yo'lni almashtiring.
const MODELS = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.13/model/";

let p;
export const loadModels = () =>
  (p ||= Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri(MODELS),
    faceapi.nets.faceLandmark68Net.loadFromUri(MODELS),
    faceapi.nets.faceRecognitionNet.loadFromUri(MODELS),
  ]));

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// Eye Aspect Ratio: ko'z yumilganda qiymat keskin kamayadi
export const ear = (e) => (dist(e[1], e[5]) + dist(e[2], e[4])) / (2 * dist(e[0], e[3]));
export const detOptions = () => new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 });
export { faceapi };

export async function startCamera(video) {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
  video.srcObject = stream;
  await video.play();
  return stream;
}
export const stopCamera = (stream) => stream?.getTracks().forEach((t) => t.stop());
