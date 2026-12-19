import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Html5Qrcode, type CameraDevice } from 'html5-qrcode';
import {
  AlertCircle,
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ImageUp,
  Maximize2,
  MessageCircle,
  Minimize2,
  QrCode,
  RefreshCw,
  RotateCw,
  ScanFace,
  ScanLine,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatClassDisplay } from '../constants/classes';
import { useApp } from '../contexts/AppContext';
import {
  buildStudentFaceIndex,
  detectFaceAndMatch,
  matchFaceFromImageFile,
  type StudentFaceDescriptor,
} from '../services/faceRecognitionService';
import type { QRScanResult } from '../services/storageService';
import { buildAttendanceWhatsAppUrl } from '../services/whatsappService';
import type { Student } from '../types/attendance';
import { playSuccessBeep, playWarningBeep, speakStudentEntry } from '../utils/audio';
import { getTodayDateStr } from '../utils/dateUtils';
import { StatusBadge } from './StatusBadge';
import { StudentAvatar } from './StudentAvatar';

const READER_ELEMENT_ID = 'qr-reader-container';

function pickCameraIdForMode(
  devices: CameraDevice[],
  mode: 'environment' | 'user'
): string | null {
  if (devices.length === 0) return null;
  if (devices.length === 1) return devices[0].id;

  const backMatch = devices.find((d) =>
    /back|rear|environment|main/i.test(d.label)
  );
  const frontMatch = devices.find((d) =>
    /front|user|facetime|integrated|webcam/i.test(d.label)
  );

  if (mode === 'environment') {
    return backMatch?.id ?? devices[0].id;
  }
  return frontMatch?.id ?? devices[devices.length - 1].id;
}

export function LiveScannerView() {
  const {
    t,
    lang,
    students,
    attendance,
    settings,
    scanStudentQR,
    scanStudentFace,
  } = useApp();

  const [scanMode, setScanMode] = useState<'qr' | 'face'>('qr');
  const [cameraRunning, setCameraRunning] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraDevices, setCameraDevices] = useState<CameraDevice[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>(() => {
    try {
      return localStorage.getItem('ssa_preferred_webcam_id') || '';
    } catch {
      return '';
    }
  });
  const [cameraError, setCameraError] = useState<{
    message: string;
    hint: string;
  } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [testCode, setTestCode] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  // Face scanner states
  const [faceModelsLoading, setFaceModelsLoading] = useState(false);
  const [enrolledFaceCount, setEnrolledFaceCount] = useState(0);
  const [faceLiveHint, setFaceLiveHint] = useState('');

  // Active confirmation / alert card state + 3-second countdown
  const [scanOverlay, setScanOverlay] = useState<QRScanResult | null>(null);
  const [countdown, setCountdown] = useState<number>(0);

  const html5QrRef = useRef<Html5Qrcode | null>(null);
  const faceVideoRef = useRef<HTMLVideoElement | null>(null);
  const faceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const faceStreamRef = useRef<MediaStream | null>(null);
  const faceIndexRef = useRef<StudentFaceDescriptor[]>([]);
  const faceLoopActiveRef = useRef<boolean>(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const isPausedRef = useRef<boolean>(false);
  const countdownTimerRef = useRef<number | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  const mountedRef = useRef(true);
  const opIdRef = useRef(0);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const clearCountdown = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }, []);

  const showTimedOverlay = useCallback(
    (result: QRScanResult) => {
      if (soundEnabledRef.current) {
        if (result.outcome === 'success') {
          playSuccessBeep();
        } else {
          playWarningBeep();
        }
        if (result.student) {
          speakStudentEntry(
            result.student.name,
            result.student.className,
            result.student.section
          );
        }
      }

      setScanOverlay(result);
      setCountdown(3);
      clearCountdown();

      let remaining = 3;
      countdownTimerRef.current = window.setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          clearCountdown();
          setCountdown(0);
          setScanOverlay(null);
          isPausedRef.current = false;
        } else {
          setCountdown(remaining);
        }
      }, 1000);
    },
    [clearCountdown]
  );

  const triggerScanResult = useCallback(
    (decodedText: string) => {
      if (isPausedRef.current) return;
      const trimmed = decodedText.trim();
      if (!trimmed) return;

      isPausedRef.current = true;
      const result = scanStudentQR(trimmed);
      showTimedOverlay(result);
    },
    [scanStudentQR, showTimedOverlay]
  );

  const triggerFaceResult = useCallback(
    (student: Student) => {
      if (isPausedRef.current) return;
      isPausedRef.current = true;
      const result = scanStudentFace(student.studentId);
      showTimedOverlay(result);
    },
    [scanStudentFace, showTimedOverlay]
  );

  const triggerScanRef = useRef(triggerScanResult);
  useEffect(() => {
    triggerScanRef.current = triggerScanResult;
  }, [triggerScanResult]);

  const triggerFaceRef = useRef(triggerFaceResult);
  useEffect(() => {
    triggerFaceRef.current = triggerFaceResult;
  }, [triggerFaceResult]);

  const stopQrCamera = useCallback(async () => {
    const instance = html5QrRef.current;
    html5QrRef.current = null;
    if (!instance) return;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      // Ignore cleanup errors when stream already closed
    }
  }, []);

  const stopFaceCamera = useCallback(() => {
    faceLoopActiveRef.current = false;
    const stream = faceStreamRef.current;
    faceStreamRef.current = null;
    if (stream) {
      stream.getTracks().forEach((tr) => tr.stop());
    }
    if (faceVideoRef.current) {
      faceVideoRef.current.srcObject = null;
    }
    const canvas = faceCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, []);

  const stopAllCameras = useCallback(async () => {
    stopFaceCamera();
    await stopQrCamera();
    if (mountedRef.current) {
      setCameraRunning(false);
    }
  }, [stopFaceCamera, stopQrCamera]);

  const classifyCameraError = useCallback(
    (err: unknown): { message: string; hint: string } => {
      const raw = err instanceof Error ? err.message : String(err);
      const name = err instanceof Error ? err.name : '';
      const combined = `${name} ${raw}`.toLowerCase();

      if (
        combined.includes('notallowed') ||
        combined.includes('permission') ||
        combined.includes('denied') ||
        combined.includes('security')
      ) {
        return {
          message: t.scanner.cameraError,
          hint: t.scanner.cameraBlockedHint,
        };
      }
      if (
        combined.includes('notfound') ||
        combined.includes('requested device not found') ||
        combined.includes('no camera')
      ) {
        return {
          message: t.scanner.cameraError,
          hint: t.scanner.cameraNotFoundHint,
        };
      }
      if (
        combined.includes('notreadable') ||
        combined.includes('could not start video source') ||
        combined.includes('trackstart')
      ) {
        return {
          message: t.scanner.cameraError,
          hint: t.scanner.cameraInUseHint,
        };
      }
      return {
        message: t.scanner.cameraError,
        hint: raw || t.scanner.cameraBlockedHint,
      };
    },
    [
      t.scanner.cameraError,
      t.scanner.cameraBlockedHint,
      t.scanner.cameraNotFoundHint,
      t.scanner.cameraInUseHint,
    ]
  );

  const startQrCamera = useCallback(
    async (mode: 'environment' | 'user', explicitDeviceId?: string) => {
      const myOpId = ++opIdRef.current;
      if (mountedRef.current) {
        setCameraError(null);
        setCameraStarting(true);
      }

      await stopAllCameras();
      if (!mountedRef.current || opIdRef.current !== myOpId) return;

      const el = document.getElementById(READER_ELEMENT_ID);
      if (!el) {
        if (mountedRef.current) setCameraStarting(false);
        return;
      }

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        if (mountedRef.current) {
          setCameraError({
            message: t.scanner.cameraError,
            hint: t.scanner.cameraBlockedHint,
          });
          setCameraStarting(false);
        }
        return;
      }

      const scanConfig = {
        fps: 12,
        qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
          const edge = Math.max(
            150,
            Math.min(260, Math.floor(Math.min(viewfinderWidth, viewfinderHeight) * 0.7))
          );
          return { width: edge, height: edge };
        },
      };

      const onDecoded = (decodedText: string) => {
        triggerScanRef.current(decodedText);
      };
      const onFrameError = () => {
        // Ignore per-frame decode errors
      };

      try {
        let devices: CameraDevice[] = [];
        try {
          devices = await Html5Qrcode.getCameras();
          if (!mountedRef.current || opIdRef.current !== myOpId) return;
          setCameraDevices(devices);
        } catch {
          // Fall through to facingMode constraints
        }

        const savedPreferred =
          selectedCameraId && devices.some((d) => d.id === selectedCameraId)
            ? selectedCameraId
            : '';
        const chosenId =
          explicitDeviceId || savedPreferred || pickCameraIdForMode(devices, mode);

        const attempts: Array<string | MediaTrackConstraints> = [];
        if (chosenId) attempts.push(chosenId);
        attempts.push({ facingMode: mode });
        attempts.push({
          facingMode: mode === 'environment' ? 'user' : 'environment',
        });

        let lastErr: unknown = null;
        let started = false;

        for (const source of attempts) {
          if (!mountedRef.current || opIdRef.current !== myOpId) return;
          const scanner = new Html5Qrcode(READER_ELEMENT_ID, {
            verbose: false,
            experimentalFeatures: { useBarCodeDetectorIfSupported: true },
          });
          html5QrRef.current = scanner;
          try {
            await scanner.start(source, scanConfig, onDecoded, onFrameError);
            if (!mountedRef.current || opIdRef.current !== myOpId) {
              try {
                if (scanner.isScanning) await scanner.stop();
                scanner.clear();
              } catch {
                // ignore
              }
              return;
            }
            if (typeof source === 'string') {
              setSelectedCameraId(source);
              try {
                localStorage.setItem('ssa_preferred_webcam_id', source);
              } catch {
                // ignore
              }
            }
            started = true;
            break;
          } catch (err) {
            lastErr = err;
            try {
              if (scanner.isScanning) await scanner.stop();
              scanner.clear();
            } catch {
              // ignore
            }
            html5QrRef.current = null;
          }
        }

        if (!mountedRef.current || opIdRef.current !== myOpId) return;

        if (started) {
          setCameraRunning(true);
          setCameraError(null);
        } else {
          setCameraRunning(false);
          setCameraError(classifyCameraError(lastErr));
        }
      } catch (err) {
        if (!mountedRef.current || opIdRef.current !== myOpId) return;
        setCameraRunning(false);
        setCameraError(classifyCameraError(err));
      } finally {
        if (mountedRef.current && opIdRef.current === myOpId) {
          setCameraStarting(false);
        }
      }
    },
    [
      stopAllCameras,
      classifyCameraError,
      selectedCameraId,
      t.scanner.cameraError,
      t.scanner.cameraBlockedHint,
    ]
  );

  const runFaceDetectionLoop = useCallback(
    async (myOpId: number) => {
      while (
        mountedRef.current &&
        faceLoopActiveRef.current &&
        opIdRef.current === myOpId
      ) {
        const video = faceVideoRef.current;
        const canvas = faceCanvasRef.current;
        if (
          video &&
          canvas &&
          video.readyState >= 2 &&
          video.videoWidth > 0 &&
          !isPausedRef.current
        ) {
          if (
            canvas.width !== video.videoWidth ||
            canvas.height !== video.videoHeight
          ) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
          }
          const ctx = canvas.getContext('2d');
          try {
            const outcome = await detectFaceAndMatch(video, faceIndexRef.current);
            if (!mountedRef.current || !faceLoopActiveRef.current) break;

            if (ctx) {
              ctx.clearRect(0, 0, canvas.width, canvas.height);
              if (outcome) {
                const { x, y, width, height } = outcome.box;
                ctx.lineWidth = 3;
                ctx.strokeStyle = outcome.match ? '#10b981' : '#f59e0b';
                ctx.strokeRect(x, y, width, height);

                const label = outcome.match
                  ? `${outcome.match.student.name} (${outcome.match.confidence}%)`
                  : faceIndexRef.current.length === 0
                    ? lang === 'bn'
                      ? 'প্রোফাইলে ছবি নেই'
                      : 'No student photos enrolled'
                    : lang === 'bn'
                      ? 'অপরিচিত মুখ'
                      : 'Matching face...';

                ctx.font = 'bold 14px Inter, sans-serif';
                const textWidth = ctx.measureText(label).width;
                const labelY = Math.max(24, y - 8);
                ctx.fillStyle = outcome.match
                  ? 'rgba(6, 95, 70, 0.9)'
                  : 'rgba(15, 23, 42, 0.8)';
                ctx.fillRect(x, labelY - 20, textWidth + 16, 24);
                ctx.fillStyle = '#ffffff';
                ctx.fillText(label, x + 8, labelY - 3);
              }
            }

            if (outcome?.match && !isPausedRef.current) {
              setFaceLiveHint(
                `${outcome.match.student.name} (${outcome.match.confidence}%)`
              );
              triggerFaceRef.current(outcome.match.student);
            } else if (outcome && !outcome.match) {
              setFaceLiveHint(
                faceIndexRef.current.length === 0
                  ? lang === 'bn'
                    ? 'শিক্ষার্থীদের প্রোফাইলে ছবি যোগ করুন'
                    : 'Add photos to student profiles to enable matching'
                  : lang === 'bn'
                    ? 'মুখ শনাক্ত হয়েছে — মিলানো হচ্ছে...'
                    : 'Face detected — aligning match...'
              );
            } else {
              setFaceLiveHint('');
            }
          } catch {
            // Skip failed frame gracefully
          }
        }
        await new Promise((res) => window.setTimeout(res, 260));
      }
    },
    [lang]
  );

  const startFaceCamera = useCallback(
    async (mode: 'environment' | 'user', explicitDeviceId?: string) => {
      const myOpId = ++opIdRef.current;
      if (mountedRef.current) {
        setCameraError(null);
        setCameraStarting(true);
        setFaceModelsLoading(true);
        setFaceLiveHint('');
      }

      await stopAllCameras();
      if (!mountedRef.current || opIdRef.current !== myOpId) return;

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        if (mountedRef.current) {
          setCameraError({
            message: t.scanner.cameraError,
            hint: t.scanner.cameraBlockedHint,
          });
          setCameraStarting(false);
          setFaceModelsLoading(false);
        }
        return;
      }

      try {
        // Load face neural models & index active student portraits
        const index = await buildStudentFaceIndex(students);
        if (!mountedRef.current || opIdRef.current !== myOpId) return;
        faceIndexRef.current = index;
        setEnrolledFaceCount(index.length);
        setFaceModelsLoading(false);

        let devices: CameraDevice[] = [];
        try {
          devices = await Html5Qrcode.getCameras();
          if (!mountedRef.current || opIdRef.current !== myOpId) return;
          setCameraDevices(devices);
        } catch {
          // ignore
        }

        const savedPreferred =
          selectedCameraId && devices.some((d) => d.id === selectedCameraId)
            ? selectedCameraId
            : '';
        const chosenId =
          explicitDeviceId || savedPreferred || pickCameraIdForMode(devices, mode);

        const videoConstraints: MediaTrackConstraints = chosenId
          ? { deviceId: { exact: chosenId }, width: { ideal: 640 }, height: { ideal: 480 } }
          : { facingMode: mode, width: { ideal: 640 }, height: { ideal: 480 } };

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraints,
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        if (!mountedRef.current || opIdRef.current !== myOpId) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }

        faceStreamRef.current = stream;
        if (faceVideoRef.current) {
          faceVideoRef.current.srcObject = stream;
          await faceVideoRef.current.play().catch(() => {});
        }
        if (chosenId) {
          setSelectedCameraId(chosenId);
          try {
            localStorage.setItem('ssa_preferred_webcam_id', chosenId);
          } catch {
            // ignore
          }
        }

        setCameraRunning(true);
        setCameraError(null);
        faceLoopActiveRef.current = true;
        runFaceDetectionLoop(myOpId);
      } catch (err) {
        if (!mountedRef.current || opIdRef.current !== myOpId) return;
        setCameraRunning(false);
        setFaceModelsLoading(false);
        setCameraError(classifyCameraError(err));
      } finally {
        if (mountedRef.current && opIdRef.current === myOpId) {
          setCameraStarting(false);
        }
      }
    },
    [
      stopAllCameras,
      students,
      selectedCameraId,
      runFaceDetectionLoop,
      classifyCameraError,
      t.scanner.cameraError,
      t.scanner.cameraBlockedHint,
    ]
  );

  // Start appropriate scanner whenever scanMode changes
  useEffect(() => {
    mountedRef.current = true;
    if (scanMode === 'qr') {
      startQrCamera(facingMode, selectedCameraId || undefined);
    } else {
      startFaceCamera(facingMode, selectedCameraId || undefined);
    }
    return () => {
      opIdRef.current += 1;
      clearCountdown();
      stopAllCameras();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanMode]);

  // Cleanup on full unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      opIdRef.current += 1;
      clearCountdown();
      stopAllCameras();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-index student faces if student list changes while in face mode
  useEffect(() => {
    if (scanMode !== 'face') return;
    let cancelled = false;
    buildStudentFaceIndex(students)
      .then((idx) => {
        if (!cancelled) {
          faceIndexRef.current = idx;
          setEnrolledFaceCount(idx.length);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [students, scanMode]);

  const handleSwitchCamera = async () => {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextMode);
    if (scanMode === 'qr') {
      await startQrCamera(nextMode);
    } else {
      await startFaceCamera(nextMode);
    }
  };

  const handleSelectDevice = async (deviceId: string) => {
    setSelectedCameraId(deviceId);
    try {
      localStorage.setItem('ssa_preferred_webcam_id', deviceId);
    } catch {
      // ignore
    }
    if (scanMode === 'qr') {
      await startQrCamera(facingMode, deviceId);
    } else {
      await startFaceCamera(facingMode, deviceId);
    }
  };

  const handleToggleFullscreen = async () => {
    if (!document.fullscreenElement && containerRef.current) {
      try {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } catch {
        setIsFullscreen((prev) => !prev);
      }
    } else if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // ignore
      }
      setIsFullscreen(false);
    } else {
      setIsFullscreen((prev) => !prev);
    }
  };

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleImageFileScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (scanMode === 'face') {
      try {
        const index =
          faceIndexRef.current.length > 0
            ? faceIndexRef.current
            : await buildStudentFaceIndex(students);
        faceIndexRef.current = index;
        setEnrolledFaceCount(index.length);

        const outcome = await matchFaceFromImageFile(file, index);
        if (outcome?.match) {
          triggerFaceResult(outcome.match.student);
        } else {
          showTimedOverlay({
            outcome: 'not_found',
            scannedCode: lang === 'bn' ? 'মুখমণ্ডল মিলেনি' : 'FACE_NOT_RECOGNIZED',
          });
        }
      } catch {
        showTimedOverlay({
          outcome: 'not_found',
          scannedCode: lang === 'bn' ? 'ছবি পড়া যায়নি' : 'FACE_IMAGE_ERROR',
        });
      }
      return;
    }

    try {
      const tempScanner = new Html5Qrcode('qr-file-temp-decoder', {
        verbose: false,
      });
      const decoded = await tempScanner.scanFile(file, false);
      tempScanner.clear();
      triggerScanResult(decoded);
    } catch {
      showTimedOverlay({ outcome: 'not_found', scannedCode: 'QR_IMAGE_UNREADABLE' });
    }
  };

  const today = getTodayDateStr();
  const todayScans = useMemo(() => {
    return attendance
      .filter((r) => r.date === today)
      .sort((a, b) => b.scanTime.localeCompare(a.scanTime))
      .slice(0, 12);
  }, [attendance, today]);

  const studentMap = useMemo(
    () => new Map(students.map((s) => [s.studentId, s])),
    [students]
  );

  const countdownLabel =
    lang === 'bn'
      ? `${t.scanner.nextCardIn} ${countdown} ${t.scanner.secondsSuffix}`
      : `${t.scanner.nextCardIn} ${countdown}${t.scanner.secondsSuffix}`;

  const duplicateBannerText = scanOverlay?.record
    ? t.scanner.alreadyMarked.replace(
        '{status}',
        t.statuses[scanOverlay.record.status]
      )
    : '';

  return (
    <div
      ref={containerRef}
      className={`space-y-6 ${
        isFullscreen ? 'fixed inset-0 z-50 bg-[#FFFFFF] p-4 sm:p-6 overflow-y-auto' : ''
      }`}
    >
      {/* Hidden container for file QR decoding */}
      <div id="qr-file-temp-decoder" className="hidden" />

      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {scanMode === 'face'
              ? lang === 'bn'
                ? 'লাইভ মুখমণ্ডল (Face) স্ক্যানার'
                : 'Live Face Recognition Scanner'
              : t.scanner.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {scanMode === 'face'
              ? lang === 'bn'
                ? `শিক্ষার্থীর মুখমণ্ডল স্ক্যান করে স্বয়ংক্রিয় উপস্থিতি (${enrolledFaceCount} জন নিবন্ধিত)`
                : `Automatic face biometric gate scan (${enrolledFaceCount} student faces ready)`
              : t.scanner.subtitle}{' '}
            · {t.scanner.cutOffInfo}:{' '}
            <span className="font-mono-tabular font-semibold text-slate-700">
              {settings.lateThresholdTime}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* QR vs Face Scanner Mode Switch */}
          <div className="inline-flex items-center p-1 rounded-lg border border-slate-200 bg-slate-100">
            <button
              type="button"
              onClick={() => setScanMode('qr')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                scanMode === 'qr'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <QrCode className="w-3.5 h-3.5 text-emerald-700" />
              <span>{lang === 'bn' ? 'QR কোড' : 'QR Scan'}</span>
            </button>
            <button
              type="button"
              onClick={() => setScanMode('face')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                scanMode === 'face'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ScanFace className="w-3.5 h-3.5 text-[#163983]" />
              <span>{lang === 'bn' ? 'মুখমণ্ডল (Face)' : 'Face Scan'}</span>
            </button>
          </div>

          {cameraDevices.length > 0 && (
            <select
              aria-label={t.scanner.selectCamera}
              value={selectedCameraId}
              onChange={(e) => handleSelectDevice(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 max-w-[180px] truncate"
            >
              {cameraDevices.map((dev, idx) => (
                <option key={dev.id} value={dev.id}>
                  {dev.label || `Webcam ${idx + 1}`}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-emerald-700" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span>
              {soundEnabled ? t.scanner.beepEnabled : t.scanner.beepMuted}
            </span>
          </button>

          <button
            type="button"
            onClick={handleSwitchCamera}
            disabled={cameraStarting}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
            <span>{t.scanner.switchCamera}</span>
          </button>

          <button
            type="button"
            disabled={cameraStarting}
            onClick={() => {
              if (cameraRunning) {
                stopAllCameras();
              } else if (scanMode === 'qr') {
                startQrCamera(facingMode, selectedCameraId || undefined);
              } else {
                startFaceCamera(facingMode, selectedCameraId || undefined);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50 ${
              cameraRunning
                ? 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                : 'bg-emerald-700 hover:bg-emerald-800 text-white'
            }`}
          >
            {cameraRunning ? (
              <>
                <CameraOff className="w-3.5 h-3.5" />
                <span>{t.scanner.stopCamera}</span>
              </>
            ) : (
              <>
                <Camera className="w-3.5 h-3.5" />
                <span>{t.scanner.startCamera}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
            <span>
              {isFullscreen ? t.scanner.exitFullscreen : t.scanner.fullscreen}
            </span>
          </button>
        </div>
      </div>

      {/* Main Scanner + Feed Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Camera Viewport + Prominent 3s Confirmation Overlay */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative bg-slate-900 rounded-xl overflow-hidden border border-slate-200 min-h-[340px] sm:min-h-[420px] flex items-center justify-center">
            {/* Live QR Camera Container */}
            <div
              id={READER_ELEMENT_ID}
              className={`w-full h-full min-h-[340px] sm:min-h-[420px] ${
                scanMode === 'qr' ? 'block' : 'hidden'
              }`}
            />

            {/* Live Face Scanner Video + Bounding Box Canvas */}
            <div
              className={`relative w-full min-h-[340px] sm:min-h-[420px] flex items-center justify-center ${
                scanMode === 'face' ? 'flex' : 'hidden'
              }`}
            >
              <video
                ref={faceVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full max-h-[460px] object-cover"
              />
              <canvas
                ref={faceCanvasRef}
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              />
            </div>

            {/* Idle / Starting / Error Placeholder when camera is off */}
            {!cameraRunning && !scanOverlay && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-900 text-slate-200">
                {scanMode === 'face' ? (
                  <ScanFace className="w-10 h-10 text-emerald-400 mb-3" />
                ) : (
                  <ScanLine className="w-10 h-10 text-emerald-400 mb-3" />
                )}
                {cameraStarting ? (
                  <p className="text-sm font-medium text-slate-200">
                    {faceModelsLoading
                      ? lang === 'bn'
                        ? 'ফেস স্ক্যানার মডেল ও তথ্য লোড হচ্ছে...'
                        : 'Loading face recognition models...'
                      : t.scanner.startingCamera}
                  </p>
                ) : cameraError ? (
                  <div className="max-w-md space-y-3">
                    <p className="text-sm font-semibold text-white">
                      {cameraError.message}
                    </p>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {cameraError.hint}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() =>
                          scanMode === 'qr'
                            ? startQrCamera(facingMode)
                            : startFaceCamera(facingMode)
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>{t.scanner.retryCamera}</span>
                      </button>
                      <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white hover:bg-slate-100 text-slate-900 text-xs font-semibold cursor-pointer">
                        <Camera className="w-3.5 h-3.5 text-emerald-700" />
                        <span>{t.scanner.captureMobilePhoto}</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handleImageFileScan}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-sm font-medium max-w-sm">
                      {t.scanner.cameraIdle}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        scanMode === 'qr'
                          ? startQrCamera(facingMode)
                          : startFaceCamera(facingMode)
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>{t.scanner.startCamera}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Status Strip at Top of Active Camera */}
            {cameraRunning && !scanOverlay && (
              <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2 pointer-events-none">
                <span className="px-3 py-1.5 rounded-lg bg-slate-950/75 text-white text-xs font-medium backdrop-blur-xs truncate">
                  {scanMode === 'face'
                    ? faceLiveHint ||
                      (lang === 'bn'
                        ? `মুখমণ্ডল ক্যামেরার সামনে রাখুন (${enrolledFaceCount} জন প্রস্তুত)`
                        : `Look at camera to scan face (${enrolledFaceCount} enrolled)`)
                    : t.scanner.cameraActive}
                </span>
                <span className="px-2.5 py-1.5 rounded-lg bg-slate-950/75 text-emerald-300 text-xs font-mono-tabular shrink-0">
                  {scanMode === 'face'
                    ? 'FACE AI'
                    : facingMode === 'environment'
                      ? 'BACK'
                      : 'FRONT'}
                </span>
              </div>
            )}

            {/* 3-Second Student Confirmation / Duplicate / Error Overlay */}
            {scanOverlay && (
              <div className="absolute inset-0 z-20 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6">
                {scanOverlay.outcome === 'not_found' ? (
                  <div className="w-full max-w-md bg-white rounded-xl border border-red-200 p-6 text-center shadow-xl">
                    <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-3">
                      <AlertCircle className="w-6 h-6" />
                    </div>
                    <h3 className="text-lg font-bold text-slate-900">
                      {t.scanner.studentNotFound}
                    </h3>
                    <p className="text-sm text-slate-600 mt-1">
                      {t.scanner.studentNotFoundSub}{' '}
                      <span className="font-mono-tabular font-semibold text-red-700">
                        {scanOverlay.scannedCode}
                      </span>
                    </p>
                    <div className="mt-5 pt-4 border-t border-slate-200 text-sm font-semibold text-slate-700 font-mono-tabular">
                      {countdownLabel}
                    </div>
                  </div>
                ) : (
                  scanOverlay.student &&
                  scanOverlay.record && (
                    <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xl">
                      {scanOverlay.outcome === 'duplicate' ? (
                        <div className="bg-amber-50 border-b border-amber-200 px-5 py-3 flex items-center gap-2.5 text-amber-900">
                          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-sm font-bold">
                              {duplicateBannerText}
                            </div>
                            <div className="text-xs text-amber-700">
                              {t.scanner.alreadyMarkedSub}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div
                          className={`border-b px-5 py-3 flex items-center gap-2.5 ${
                            scanOverlay.record.status === 'Present'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : 'bg-amber-50 border-amber-200 text-amber-900'
                          }`}
                        >
                          {scanOverlay.record.status === 'Present' ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                          ) : (
                            <Clock className="w-5 h-5 text-amber-600 shrink-0" />
                          )}
                          <span className="text-sm font-bold">
                            {t.scanner.markedSuccess} ({scanOverlay.record.method})
                          </span>
                        </div>
                      )}

                      <div className="p-5">
                        <div className="flex items-start gap-4">
                          <StudentAvatar
                            name={scanOverlay.student.name}
                            photoUrl={scanOverlay.student.photoUrl}
                            size="xl"
                          />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <h3 className="text-lg font-bold text-slate-900 leading-tight">
                              {scanOverlay.student.name}
                            </h3>
                            <p className="text-xs text-slate-600">
                              {t.common.fatherName}:{' '}
                              <span className="font-medium text-slate-800">
                                {scanOverlay.student.fatherName}
                              </span>
                            </p>
                            <div className="text-xs text-slate-600 flex items-center gap-2 flex-wrap pt-0.5">
                              <span>
                                {formatClassDisplay(
                                  scanOverlay.student.className,
                                  scanOverlay.student.section
                                )}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-slate-900 font-mono-tabular">
                                {t.common.rollLabel} {scanOverlay.student.roll}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 font-mono-tabular">
                              {scanOverlay.student.studentId}
                            </div>
                          </div>
                        </div>

                        <div className="mt-5 pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
                          <StatusBadge status={scanOverlay.record.status} />
                          <span className="text-xs font-mono-tabular text-slate-600">
                            {scanOverlay.record.date} · {scanOverlay.record.scanTime}
                          </span>
                        </div>

                        {(() => {
                          const waUrl = buildAttendanceWhatsAppUrl(
                            scanOverlay.student,
                            scanOverlay.record,
                            settings,
                            lang
                          );
                          return waUrl ? (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-semibold transition-colors"
                            >
                              <MessageCircle className="w-4 h-4" />
                              <span>{t.common.sendWhatsApp}</span>
                            </a>
                          ) : null;
                        })()}

                        <div className="mt-3 bg-slate-100 rounded-lg px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-700">
                          <span className="font-mono-tabular">{countdownLabel}</span>
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-mono-tabular">
                            {countdown}s
                          </span>
                        </div>
                      </div>
                    </div>
                  )
                )}
              </div>
            )}
          </div>

          {/* Test / Simulate Scan & Photo Capture Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">
                {t.scanner.testScanLabel}
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer whitespace-nowrap">
                  <Camera className="w-3.5 h-3.5" />
                  <span>
                    {scanMode === 'face'
                      ? lang === 'bn'
                        ? 'ফোন ক্যামেরায় মুখের ছবি'
                        : 'Snap Face Photo'
                      : t.scanner.captureMobilePhoto}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleImageFileScan}
                    className="hidden"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap">
                  <ImageUp className="w-3.5 h-3.5" />
                  <span>
                    {scanMode === 'face'
                      ? lang === 'bn'
                        ? 'মুখের ছবি আপলোড'
                        : 'Upload Face Photo'
                      : t.scanner.uploadQrImage}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageFileScan}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={testCode}
                onChange={(e) => setTestCode(e.target.value)}
                className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              >
                <option value="">{t.scanner.testScanPlaceholder}</option>
                {students
                  .filter((s) => s.active)
                  .map((s) => (
                    <option key={s.id} value={s.studentId}>
                      {s.studentId} — {s.name} ({formatClassDisplay(s.className, s.section)})
                    </option>
                  ))}
              </select>

              <input
                type="text"
                value={testCode}
                onChange={(e) => setTestCode(e.target.value)}
                placeholder="STD-2026-001"
                className="sm:w-40 px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />

              <button
                type="button"
                disabled={!testCode.trim() || countdown > 0}
                onClick={() => triggerScanResult(testCode)}
                className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                {t.scanner.triggerTestScan}
              </button>
            </div>
          </div>

          {/* Mobile Phone Usage Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <Smartphone className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900">
                  {t.scanner.mobileLinkTitle}
                </div>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  {t.scanner.mobileLinkDesc}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  navigator.clipboard?.writeText(window.location.href);
                  setCopiedLink(true);
                  setTimeout(() => setCopiedLink(false), 2000);
                }
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{t.scanner.linkCopied}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>{t.scanner.copyScannerLink}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right: Recent Gate Scans Today */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              {t.scanner.recentScans}
            </h2>
            <span className="text-xs font-mono-tabular text-slate-500">
              {todayScans.length}
            </span>
          </div>

          {todayScans.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-slate-400">
              {t.scanner.noScansYet}
            </div>
          ) : (
            <div className="divide-y divide-slate-200 max-h-[480px] overflow-y-auto">
              {todayScans.map((rec) => {
                const stu = studentMap.get(rec.studentId);
                return (
                  <div
                    key={rec.id}
                    className="px-5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <StudentAvatar
                        name={rec.name}
                        photoUrl={stu?.photoUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {rec.name}
                        </div>
                        <div className="text-xs text-slate-500 font-mono-tabular truncate">
                          {rec.studentId} · {formatClassDisplay(rec.className, rec.section)} ·{' '}
                          {t.common.rollLabel} {rec.roll}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex flex-col items-end gap-1">
                        <StatusBadge status={rec.status} compact />
                        <span className="text-[11px] text-slate-400 font-mono-tabular">
                          {rec.scanTime} · {rec.method}
                        </span>
                      </div>
                      {(() => {
                        const waUrl = buildAttendanceWhatsAppUrl(
                          stu,
                          rec,
                          settings,
                          lang
                        );
                        return waUrl ? (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={t.common.sendWhatsApp}
                            className="p-2 rounded-lg border border-[#16a34a]/30 bg-[#16a34a]/10 hover:bg-[#16a34a] text-[#15803d] hover:text-white transition-colors"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </a>
                        ) : null;
                      })()}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
