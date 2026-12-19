import * as faceapi from '@vladmandic/face-api';
import type { Student } from '../types/attendance';

export interface StudentFaceDescriptor {
  student: Student;
  /** Primary descriptor + optional horizontally-flipped descriptor for stronger angle matching */
  descriptors: Float32Array[];
}

export interface FaceMatchOutcome {
  box: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  match: {
    student: Student;
    distance: number;
    confidence: number;
  } | null;
}

const FACE_MODELS_URI = '/face-models';
const FACE_CACHE_KEY = 'ssa_face_descriptors_v2';
// Tuned for fast, reliable real-world webcam matching across lighting & slight head angles
const MATCH_DISTANCE_THRESHOLD = 0.56;
const STRICT_AMBIGUOUS_MARGIN = 0.04;

// Pre-allocated options objects avoid per-frame allocations in the hot camera loop
const LIVE_DETECTOR_OPTIONS = new faceapi.TinyFaceDetectorOptions({
  inputSize: 224,
  scoreThreshold: 0.35,
});

const STILL_IMAGE_OPTIONS = new faceapi.TinyFaceDetectorOptions({
  inputSize: 320,
  scoreThreshold: 0.3,
});

const ENROLL_HIGH_OPTIONS = new faceapi.TinyFaceDetectorOptions({
  inputSize: 416,
  scoreThreshold: 0.28,
});

const ENROLL_FALLBACK_OPTIONS = new faceapi.TinyFaceDetectorOptions({
  inputSize: 224,
  scoreThreshold: 0.22,
});

let modelsLoadPromise: Promise<void> | null = null;
const memoryDescriptorCache = new Map<
  string,
  { hash: string; descriptors: Float32Array[] }
>();

function hashPhotoString(str: string): string {
  let h = 2166136261;
  const len = str.length;
  // Sample across length so hashing base64 URLs is O(1) fast yet detects changes
  const step = Math.max(1, Math.floor(len / 128));
  for (let i = 0; i < len; i += step) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${len}_${(h >>> 0).toString(36)}`;
}

function readPersistentFaceCache(): Record<
  string,
  { hash: string; descriptors: number[][] }
> {
  try {
    const raw = localStorage.getItem(FACE_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<
      string,
      { hash: string; descriptors: number[][] }
    >;
  } catch {
    return {};
  }
}

function writePersistentFaceCache(
  cache: Record<string, { hash: string; descriptors: number[][] }>
): void {
  try {
    localStorage.setItem(FACE_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore localStorage quota issues gracefully
  }
}

function loadImageForFace(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:\/\//i.test(src) && !src.startsWith(window.location.origin)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('IMAGE_LOAD_FAILED'));
    img.src = src;
  });
}

/** Create a horizontally mirrored canvas of an image for flip-invariant face embeddings */
function createMirroredCanvas(img: HTMLImageElement): HTMLCanvasElement | null {
  try {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return null;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas;
  } catch {
    return null;
  }
}

async function detectBestDescriptorForEnrollment(
  source: HTMLImageElement | HTMLCanvasElement
): Promise<Float32Array | null> {
  const attempts = [ENROLL_HIGH_OPTIONS, STILL_IMAGE_OPTIONS, ENROLL_FALLBACK_OPTIONS];
  for (const opts of attempts) {
    try {
      const det = await faceapi
        .detectSingleFace(source, opts)
        .withFaceLandmarks()
        .withFaceDescriptor();
      if (det?.descriptor) {
        return det.descriptor;
      }
    } catch {
      // Try next scale
    }
  }
  return null;
}

/** Warm up WebGL shaders once so the very first real student scan is instant */
async function warmUpModels(): Promise<void> {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 224;
    canvas.height = 224;
    await faceapi.detectAllFaces(canvas, LIVE_DETECTOR_OPTIONS);
  } catch {
    // Non-fatal warm-up error
  }
}

export async function loadFaceModels(): Promise<void> {
  if (!modelsLoadPromise) {
    modelsLoadPromise = (async () => {
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(FACE_MODELS_URI),
        faceapi.nets.faceLandmark68Net.loadFromUri(FACE_MODELS_URI),
        faceapi.nets.faceRecognitionNet.loadFromUri(FACE_MODELS_URI),
      ]);
      await warmUpModels();
    })().catch((err) => {
      modelsLoadPromise = null;
      throw err;
    });
  }
  return modelsLoadPromise;
}

export async function buildStudentFaceIndex(
  students: Student[]
): Promise<StudentFaceDescriptor[]> {
  await loadFaceModels();

  const activeWithPhotos = students.filter(
    (s) => s.active && Boolean(s.photoUrl?.trim())
  );
  if (activeWithPhotos.length === 0) return [];

  const diskCache = readPersistentFaceCache();
  let diskChanged = false;
  const results: StudentFaceDescriptor[] = [];

  for (const stu of activeWithPhotos) {
    const photoHash = hashPhotoString(stu.photoUrl);

    const memEntry = memoryDescriptorCache.get(stu.studentId);
    if (memEntry && memEntry.hash === photoHash) {
      results.push({ student: stu, descriptors: memEntry.descriptors });
      continue;
    }

    const diskEntry = diskCache[stu.studentId];
    if (
      diskEntry &&
      diskEntry.hash === photoHash &&
      Array.isArray(diskEntry.descriptors) &&
      diskEntry.descriptors.length > 0 &&
      diskEntry.descriptors[0].length === 128
    ) {
      const vecs = diskEntry.descriptors
        .filter((arr) => Array.isArray(arr) && arr.length === 128)
        .map((arr) => new Float32Array(arr));
      if (vecs.length > 0) {
        memoryDescriptorCache.set(stu.studentId, { hash: photoHash, descriptors: vecs });
        results.push({ student: stu, descriptors: vecs });
        continue;
      }
    }

    try {
      const img = await loadImageForFace(stu.photoUrl);
      const primary = await detectBestDescriptorForEnrollment(img);
      if (primary) {
        const descriptors: Float32Array[] = [primary];
        const mirroredCanvas = createMirroredCanvas(img);
        if (mirroredCanvas) {
          const flipped = await detectBestDescriptorForEnrollment(mirroredCanvas);
          if (flipped) {
            descriptors.push(flipped);
          }
        }

        memoryDescriptorCache.set(stu.studentId, {
          hash: photoHash,
          descriptors,
        });
        diskCache[stu.studentId] = {
          hash: photoHash,
          descriptors: descriptors.map((d) => Array.from(d)),
        };
        diskChanged = true;
        results.push({ student: stu, descriptors });
      }
    } catch {
      // Skip photos that fail to load or contain no detectable face
    }
  }

  if (diskChanged) {
    writePersistentFaceCache(diskCache);
  }

  return results;
}

export async function detectFaceAndMatch(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  index: StudentFaceDescriptor[],
  isStillImage = false
): Promise<FaceMatchOutcome | null> {
  await loadFaceModels();

  const opts = isStillImage ? STILL_IMAGE_OPTIONS : LIVE_DETECTOR_OPTIONS;

  // Detect all faces and pick the largest (closest foreground person) so bystanders don't steal focus
  const detections = await faceapi
    .detectAllFaces(source, opts)
    .withFaceLandmarks()
    .withFaceDescriptors();

  if (!detections || detections.length === 0) return null;

  let primary = detections[0];
  let maxArea = primary.detection.box.width * primary.detection.box.height;
  for (let i = 1; i < detections.length; i++) {
    const area = detections[i].detection.box.width * detections[i].detection.box.height;
    if (area > maxArea) {
      maxArea = area;
      primary = detections[i];
    }
  }

  const box = primary.detection.box;
  let bestStudent: Student | null = null;
  let bestDistance = Infinity;
  let secondBestDistance = Infinity;

  for (const entry of index) {
    let minStudentDist = Infinity;
    for (const refDesc of entry.descriptors) {
      const dist = faceapi.euclideanDistance(primary.descriptor, refDesc);
      if (dist < minStudentDist) {
        minStudentDist = dist;
      }
    }
    if (minStudentDist < bestDistance) {
      secondBestDistance = bestDistance;
      bestDistance = minStudentDist;
      bestStudent = entry.student;
    } else if (minStudentDist < secondBestDistance) {
      secondBestDistance = minStudentDist;
    }
  }

  // Guard against false matches only when two students are borderline & nearly tied
  const isBorderline = bestDistance > 0.51;
  const isAmbiguous =
    index.length > 1 &&
    isBorderline &&
    secondBestDistance - bestDistance < STRICT_AMBIGUOUS_MARGIN;

  const matched =
    bestStudent && bestDistance <= MATCH_DISTANCE_THRESHOLD && !isAmbiguous
      ? {
          student: bestStudent,
          distance: bestDistance,
          confidence: Math.max(
            58,
            Math.min(99, Math.round((1 - bestDistance / 0.92) * 100))
          ),
        }
      : null;

  return {
    box: {
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
    },
    match: matched,
  };
}

export async function matchFaceFromImageFile(
  file: File,
  index: StudentFaceDescriptor[]
): Promise<FaceMatchOutcome | null> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageForFace(objectUrl);
    return await detectFaceAndMatch(img, index, true);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
