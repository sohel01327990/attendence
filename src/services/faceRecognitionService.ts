import * as faceapi from '@vladmandic/face-api';
import type { Student } from '../types/attendance';

export interface StudentFaceDescriptor {
  student: Student;
  descriptor: Float32Array;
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
const FACE_CACHE_KEY = 'ssa_face_descriptors_v1';
const MATCH_DISTANCE_THRESHOLD = 0.54;

let modelsLoadPromise: Promise<void> | null = null;
const memoryDescriptorCache = new Map<string, { hash: string; descriptor: Float32Array }>();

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

function readPersistentFaceCache(): Record<string, { hash: string; descriptor: number[] }> {
  try {
    const raw = localStorage.getItem(FACE_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, { hash: string; descriptor: number[] }>;
  } catch {
    return {};
  }
}

function writePersistentFaceCache(
  cache: Record<string, { hash: string; descriptor: number[] }>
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

export async function loadFaceModels(): Promise<void> {
  if (!modelsLoadPromise) {
    modelsLoadPromise = (async () => {
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(FACE_MODELS_URI),
        faceapi.nets.faceLandmark68Net.loadFromUri(FACE_MODELS_URI),
        faceapi.nets.faceRecognitionNet.loadFromUri(FACE_MODELS_URI),
      ]);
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
      results.push({ student: stu, descriptor: memEntry.descriptor });
      continue;
    }

    const diskEntry = diskCache[stu.studentId];
    if (
      diskEntry &&
      diskEntry.hash === photoHash &&
      Array.isArray(diskEntry.descriptor) &&
      diskEntry.descriptor.length === 128
    ) {
      const vec = new Float32Array(diskEntry.descriptor);
      memoryDescriptorCache.set(stu.studentId, { hash: photoHash, descriptor: vec });
      results.push({ student: stu, descriptor: vec });
      continue;
    }

    try {
      const img = await loadImageForFace(stu.photoUrl);
      const detection = await faceapi
        .detectSingleFace(
          img,
          new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.4 })
        )
        .withFaceLandmarks()
        .withFaceDescriptor();

      if (detection?.descriptor) {
        memoryDescriptorCache.set(stu.studentId, {
          hash: photoHash,
          descriptor: detection.descriptor,
        });
        diskCache[stu.studentId] = {
          hash: photoHash,
          descriptor: Array.from(detection.descriptor),
        };
        diskChanged = true;
        results.push({ student: stu, descriptor: detection.descriptor });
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
  index: StudentFaceDescriptor[]
): Promise<FaceMatchOutcome | null> {
  await loadFaceModels();

  const detection = await faceapi
    .detectSingleFace(
      source,
      new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 })
    )
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!detection) return null;

  const box = detection.detection.box;
  let bestStudent: Student | null = null;
  let bestDistance = Infinity;

  for (const entry of index) {
    const dist = faceapi.euclideanDistance(detection.descriptor, entry.descriptor);
    if (dist < bestDistance) {
      bestDistance = dist;
      bestStudent = entry.student;
    }
  }

  const matched =
    bestStudent && bestDistance <= MATCH_DISTANCE_THRESHOLD
      ? {
          student: bestStudent,
          distance: bestDistance,
          confidence: Math.max(
            55,
            Math.min(99, Math.round((1 - bestDistance / 0.9) * 100))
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
    return await detectFaceAndMatch(img, index);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
