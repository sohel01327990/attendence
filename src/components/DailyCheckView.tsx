import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { Html5Qrcode, type CameraDevice } from 'html5-qrcode';
import {
  AlertCircle,
  Award,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  CheckSquare,
  Download,
  FileText,
  Footprints,
  Hand,
  IdCard,
  ImageUp,
  MessageSquare,
  Printer,
  QrCode,
  RefreshCw,
  RotateCw,
  Save,
  ScanFace,
  ScanLine,
  Scissors,
  Search,
  ShieldCheck,
  Shirt,
  Tag,
  Video,
  X,
  type LucideIcon,
} from 'lucide-react';
import { SCHOOL_CREST_URL } from '../constants/assets';
import { formatClassDisplay } from '../constants/classes';
import { useApp } from '../contexts/AppContext';
import {
  buildStudentFaceIndex,
  detectFaceAndMatch,
  matchFaceFromImageFile,
  type StudentFaceDescriptor,
} from '../services/faceRecognitionService';
import { DEFAULT_DAILY_CHECK_ITEMS } from '../services/storageService';
import type { Student } from '../types/attendance';
import { playSuccessBeep, playWarningBeep, speakStudentIdentity } from '../utils/audio';
import { exportDailyChecksToCsv } from '../utils/csvExport';
import { getTodayDateStr } from '../utils/dateUtils';

const DAILY_QR_READER_ID = 'daily-check-qr-reader';
const DAILY_QR_TEMP_DECODER_ID = 'daily-check-qr-file-temp';

const ITEM_ICON_MAP: Record<string, LucideIcon> = {
  nails: Hand,
  socks: Footprints,
  epaulet: Tag,
  hair: Scissors,
  pant: Shirt,
  idCard: IdCard,
  belt: ShieldCheck,
  cap: Award,
};

// Preferred display order matching the 3x3 inspection grid design when default items are active
const MOCKUP_ORDER: Record<string, number> = {
  nails: 1,
  socks: 2,
  epaulet: 3,
  hair: 4,
  pant: 5,
  idCard: 6,
  belt: 7,
  cap: 8,
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatDateTimeReadout(isoOrDate: string): string {
  if (!isoOrDate) return '';
  if (isoOrDate.includes('T')) {
    const dt = new Date(isoOrDate);
    if (!Number.isNaN(dt.getTime())) {
      const yyyy = dt.getFullYear();
      const mm = String(dt.getMonth() + 1).padStart(2, '0');
      const dd = String(dt.getDate()).padStart(2, '0');
      const time = dt.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
      return `${yyyy}-${mm}-${dd} ${time}`;
    }
  }
  return `${isoOrDate} 09:30 AM`;
}

function extractStudentCodeFromInput(rawCode: string): string {
  const trimmed = rawCode.trim();
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed);
      const param = url.searchParams.get('scan');
      if (param) return param.trim().toUpperCase();
    }
  } catch {
    // Fall back to raw query
  }
  return trimmed.toUpperCase();
}

function pickCameraId(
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

export function DailyCheckView() {
  const {
    t,
    lang,
    user,
    students,
    dailyChecks,
    settings,
    saveDailyCheck,
    requestPrint,
  } = useApp();
  const printAreaRef = useRef<HTMLDivElement | null>(null);
  const schoolDisplayName =
    lang === 'bn' ? settings.schoolNameBn : settings.schoolName;
  const logoSrc = settings.schoolLogoUrl || SCHOOL_CREST_URL;

  const [selectedDate, setSelectedDate] = useState(getTodayDateStr());
  const [searchCode, setSearchCode] = useState('');
  const [searchError, setSearchError] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [saveBanner, setSaveBanner] = useState('');

  // Instant ID Card QR & Face Scanner Modal States
  const [scannerOpen, setScannerOpen] = useState(false);
  const [modalScanMode, setModalScanMode] = useState<'qr' | 'face'>('qr');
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
  const [cameraError, setCameraError] = useState<string>('');
  const [scanAlert, setScanAlert] = useState<string>('');
  const [faceModelsLoading, setFaceModelsLoading] = useState(false);
  const [enrolledFaceCount, setEnrolledFaceCount] = useState(0);
  const [faceLiveHint, setFaceLiveHint] = useState('');

  const remarksInputRef = useRef<HTMLInputElement | null>(null);
  const html5QrRef = useRef<Html5Qrcode | null>(null);
  const faceVideoRef = useRef<HTMLVideoElement | null>(null);
  const faceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const faceStreamRef = useRef<MediaStream | null>(null);
  const faceIndexRef = useRef<StudentFaceDescriptor[]>([]);
  const faceLoopActiveRef = useRef<boolean>(false);
  const scannerOpIdRef = useRef(0);
  const scannerMountedRef = useRef(false);

  const checkItems = useMemo(() => {
    const raw =
      settings.dailyCheckItems && settings.dailyCheckItems.length > 0
        ? settings.dailyCheckItems
        : DEFAULT_DAILY_CHECK_ITEMS;
    return raw
      .filter((item) => item.enabled !== false)
      .slice()
      .sort((a, b) => {
        const orderA = MOCKUP_ORDER[a.id] ?? 100;
        const orderB = MOCKUP_ORDER[b.id] ?? 100;
        return orderA - orderB;
      });
  }, [settings.dailyCheckItems]);

  const activeStudents = useMemo(
    () => students.filter((s) => s.active),
    [students]
  );

  const dateRecordMap = useMemo(() => {
    const map = new Map<string, (typeof dailyChecks)[number]>();
    for (const r of dailyChecks) {
      if (r.date === selectedDate) {
        map.set(r.studentId, r);
      }
    }
    return map;
  }, [dailyChecks, selectedDate]);

  const currentStudent = useMemo(() => {
    if (!selectedStudentId && activeStudents.length > 0) {
      return activeStudents[0];
    }
    return (
      activeStudents.find((s) => s.studentId === selectedStudentId) ||
      activeStudents[0] ||
      null
    );
  }, [activeStudents, selectedStudentId]);

  const existingRecord = useMemo(() => {
    if (!currentStudent) return null;
    return dateRecordMap.get(currentStudent.studentId) || null;
  }, [currentStudent, dateRecordMap]);

  const [draftChecks, setDraftChecks] = useState<Record<string, boolean>>({});
  const [draftOtherNote, setDraftOtherNote] = useState('');

  useEffect(() => {
    if (!currentStudent) return;
    const rec = dateRecordMap.get(currentStudent.studentId);
    const initial: Record<string, boolean> = {};
    for (const item of checkItems) {
      initial[item.id] = rec ? Boolean(rec.checks[item.id]) : true;
    }
    setDraftChecks(initial);
    setDraftOtherNote(rec?.otherNote ?? '');
  }, [currentStudent?.studentId, selectedDate, dateRecordMap, checkItems]);

  const findStudentByQuery = useCallback(
    (raw: string) => {
      const extracted = extractStudentCodeFromInput(raw);
      if (!extracted) return null;
      const normalized = extracted.replace(/^STD-/, '');
      return (
        activeStudents.find(
          (s) =>
            s.studentId.toUpperCase() === extracted ||
            s.studentId.toUpperCase().replace(/^STD-/, '') === normalized ||
            s.roll.toUpperCase() === extracted ||
            s.name.toLowerCase().includes(extracted.toLowerCase())
        ) ?? null
      );
    },
    [activeStudents]
  );

  const stopFaceModalCamera = useCallback(() => {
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

  const stopModalCamera = useCallback(async () => {
    stopFaceModalCamera();
    const instance = html5QrRef.current;
    html5QrRef.current = null;
    if (!instance) {
      setCameraRunning(false);
      return;
    }
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      // Ignore cleanup errors when stream already stopped
    }
    setCameraRunning(false);
  }, [stopFaceModalCamera]);

  const closeScannerModal = useCallback(async () => {
    scannerOpIdRef.current += 1;
    scannerMountedRef.current = false;
    await stopModalCamera();
    setScannerOpen(false);
    setScanAlert('');
    setCameraError('');
    setFaceLiveHint('');
  }, [stopModalCamera]);

  const handleDecodedCode = useCallback(
    async (decodedText: string) => {
      const code = extractStudentCodeFromInput(decodedText);
      const found = findStudentByQuery(code);
      if (found) {
        playSuccessBeep();
        speakStudentIdentity(found.name);
        setSelectedStudentId(found.studentId);
        setSearchCode('');
        setSearchError('');
        setSaveBanner(
          lang === 'bn'
            ? `আইডি কার্ড স্ক্যান সফল: ${found.name} (${found.studentId})`
            : `ID Card scanned: ${found.name} (${found.studentId})`
        );
        setTimeout(() => setSaveBanner(''), 3500);
        await closeScannerModal();
      } else {
        playWarningBeep();
        setScanAlert(
          lang === 'bn'
            ? `এই কোডে (${code}) কোনো সক্রিয় শিক্ষার্থী পাওয়া যায়নি।`
            : `No active student found for code: ${code}`
        );
      }
    },
    [findStudentByQuery, lang, closeScannerModal]
  );

  const handleFaceMatched = useCallback(
    async (found: Student) => {
      playSuccessBeep();
      speakStudentIdentity(found.name);
      setSelectedStudentId(found.studentId);
      setSearchCode('');
      setSearchError('');
      setSaveBanner(
        lang === 'bn'
          ? `মুখমণ্ডল স্ক্যান সফল: ${found.name} (${found.studentId})`
          : `Face Scan Matched: ${found.name} (${found.studentId})`
      );
      setTimeout(() => setSaveBanner(''), 3500);
      await closeScannerModal();
    },
    [lang, closeScannerModal]
  );

  const handleFaceMatchedRef = useRef(handleFaceMatched);
  useEffect(() => {
    handleFaceMatchedRef.current = handleFaceMatched;
  }, [handleFaceMatched]);

  const handleDecodedRef = useRef(handleDecodedCode);
  useEffect(() => {
    handleDecodedRef.current = handleDecodedCode;
  }, [handleDecodedCode]);

  const runModalFaceLoop = useCallback(
    async (myOpId: number) => {
      while (
        scannerMountedRef.current &&
        faceLoopActiveRef.current &&
        scannerOpIdRef.current === myOpId
      ) {
        const video = faceVideoRef.current;
        const canvas = faceCanvasRef.current;
        if (video && canvas && video.readyState >= 2 && video.videoWidth > 0) {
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
            if (!scannerMountedRef.current || !faceLoopActiveRef.current) break;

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
                      : 'No student photos'
                    : lang === 'bn'
                      ? 'অপরিচিত মুখ'
                      : 'Matching face...';
                ctx.font = 'bold 13px Inter, sans-serif';
                const textWidth = ctx.measureText(label).width;
                const labelY = Math.max(22, y - 6);
                ctx.fillStyle = outcome.match
                  ? 'rgba(6, 95, 70, 0.9)'
                  : 'rgba(15, 23, 42, 0.8)';
                ctx.fillRect(x, labelY - 18, textWidth + 14, 22);
                ctx.fillStyle = '#ffffff';
                ctx.fillText(label, x + 7, labelY - 2);
              }
            }

            if (outcome?.match) {
              faceLoopActiveRef.current = false;
              await handleFaceMatchedRef.current(outcome.match.student);
              break;
            } else if (outcome) {
              setFaceLiveHint(
                faceIndexRef.current.length === 0
                  ? lang === 'bn'
                    ? 'শিক্ষার্থীদের প্রোফাইলে ছবি যোগ করুন'
                    : 'Add student photos in Students & IDs to match'
                  : lang === 'bn'
                    ? 'মুখ শনাক্ত হয়েছে — মিলানো হচ্ছে...'
                    : 'Face detected — matching...'
              );
            } else {
              setFaceLiveHint('');
            }
          } catch {
            // Skip frame error gracefully
          }
        }
        await new Promise((res) => window.setTimeout(res, 260));
      }
    },
    [lang]
  );

  const startModalFaceCamera = useCallback(
    async (mode: 'environment' | 'user', explicitDeviceId?: string) => {
      const myOpId = ++scannerOpIdRef.current;
      setCameraError('');
      setScanAlert('');
      setCameraStarting(true);
      setFaceModelsLoading(true);
      setFaceLiveHint('');

      await stopModalCamera();
      if (!scannerMountedRef.current || scannerOpIdRef.current !== myOpId) return;

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraError(
          lang === 'bn'
            ? 'এই ব্রাউজারে ক্যামেরা/ওয়েবক্যাম অ্যাক্সেস অনুমোদিত নয় বা পাওয়া যায়নি।'
            : 'Webcam / camera access is unavailable or blocked in this browser.'
        );
        setCameraStarting(false);
        setFaceModelsLoading(false);
        return;
      }

      try {
        const index = await buildStudentFaceIndex(students);
        if (!scannerMountedRef.current || scannerOpIdRef.current !== myOpId) return;
        faceIndexRef.current = index;
        setEnrolledFaceCount(index.length);
        setFaceModelsLoading(false);

        let devices: CameraDevice[] = [];
        try {
          devices = await Html5Qrcode.getCameras();
          if (!scannerMountedRef.current || scannerOpIdRef.current !== myOpId) return;
          setCameraDevices(devices);
        } catch {
          // ignore
        }

        const savedPreferred =
          selectedCameraId && devices.some((d) => d.id === selectedCameraId)
            ? selectedCameraId
            : '';
        const chosenId =
          explicitDeviceId || savedPreferred || pickCameraId(devices, mode);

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

        if (!scannerMountedRef.current || scannerOpIdRef.current !== myOpId) {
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
        setCameraError('');
        faceLoopActiveRef.current = true;
        runModalFaceLoop(myOpId);
      } catch (err) {
        if (!scannerMountedRef.current || scannerOpIdRef.current !== myOpId) return;
        setCameraRunning(false);
        setFaceModelsLoading(false);
        const msg = err instanceof Error ? err.message : String(err || '');
        setCameraError(
          msg ||
            (lang === 'bn'
              ? 'ফেস স্ক্যানার ওয়েবক্যাম চালু করা যায়নি।'
              : 'Unable to start face scanner webcam.')
        );
      } finally {
        if (scannerMountedRef.current && scannerOpIdRef.current === myOpId) {
          setCameraStarting(false);
        }
      }
    },
    [lang, selectedCameraId, stopModalCamera, students, runModalFaceLoop]
  );

  const startModalCamera = useCallback(
    async (mode: 'environment' | 'user', explicitDeviceId?: string) => {
      const myOpId = ++scannerOpIdRef.current;
      setCameraError('');
      setScanAlert('');
      setCameraStarting(true);

      await stopModalCamera();
      if (!scannerMountedRef.current || scannerOpIdRef.current !== myOpId) return;

      const el = document.getElementById(DAILY_QR_READER_ID);
      if (!el) {
        setCameraStarting(false);
        return;
      }

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraError(
          lang === 'bn'
            ? 'এই ব্রাউজারে ক্যামেরা/ওয়েবক্যাম অ্যাক্সেস অনুমোদিত নয় বা পাওয়া যায়নি।'
            : 'Webcam / camera access is unavailable or blocked in this browser.'
        );
        setCameraStarting(false);
        return;
      }

      const scanConfig = {
        fps: 12,
        qrbox: (w: number, h: number) => {
          const edge = Math.max(150, Math.min(240, Math.floor(Math.min(w, h) * 0.7)));
          return { width: edge, height: edge };
        },
      };

      try {
        let devices: CameraDevice[] = [];
        try {
          devices = await Html5Qrcode.getCameras();
          if (!scannerMountedRef.current || scannerOpIdRef.current !== myOpId) return;
          setCameraDevices(devices);
        } catch {
          // Fall back to facingMode constraints
        }

        const savedPreferred =
          selectedCameraId && devices.some((d) => d.id === selectedCameraId)
            ? selectedCameraId
            : '';
        const chosenId =
          explicitDeviceId || savedPreferred || pickCameraId(devices, mode);

        const attempts: Array<string | MediaTrackConstraints> = [];
        if (chosenId) attempts.push(chosenId);
        attempts.push({ facingMode: mode });
        attempts.push({ facingMode: mode === 'environment' ? 'user' : 'environment' });

        let started = false;
        let lastErr: unknown = null;

        for (const source of attempts) {
          if (!scannerMountedRef.current || scannerOpIdRef.current !== myOpId) return;
          const qr = new Html5Qrcode(DAILY_QR_READER_ID, {
            verbose: false,
            experimentalFeatures: { useBarCodeDetectorIfSupported: true },
          });
          html5QrRef.current = qr;
          try {
            await qr.start(
              source,
              scanConfig,
              (decodedText) => {
                handleDecodedRef.current(decodedText);
              },
              () => {
                // Ignore empty frame errors
              }
            );
            if (!scannerMountedRef.current || scannerOpIdRef.current !== myOpId) {
              try {
                if (qr.isScanning) await qr.stop();
                qr.clear();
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
                // ignore storage quota errors
              }
            }
            started = true;
            break;
          } catch (err) {
            lastErr = err;
            try {
              if (qr.isScanning) await qr.stop();
              qr.clear();
            } catch {
              // ignore
            }
            html5QrRef.current = null;
          }
        }

        if (!scannerMountedRef.current || scannerOpIdRef.current !== myOpId) return;

        if (started) {
          setCameraRunning(true);
          setCameraError('');
        } else {
          setCameraRunning(false);
          const msg = lastErr instanceof Error ? lastErr.message : String(lastErr || '');
          setCameraError(
            msg ||
              (lang === 'bn'
                ? 'ওয়েবক্যাম চালু করা যায়নি। ক্যামেরা পারমিশন দিন অথবা নিচে থেকে ছবি আপলোড করুন।'
                : 'Unable to start webcam. Grant camera permission or use Phone Camera / QR Image below.')
          );
        }
      } finally {
        if (scannerMountedRef.current && scannerOpIdRef.current === myOpId) {
          setCameraStarting(false);
        }
      }
    },
    [lang, selectedCameraId, stopModalCamera]
  );

  const handleSelectWebcam = async (deviceId: string) => {
    setSelectedCameraId(deviceId);
    try {
      localStorage.setItem('ssa_preferred_webcam_id', deviceId);
    } catch {
      // ignore
    }
    if (modalScanMode === 'face') {
      await startModalFaceCamera(facingMode, deviceId);
    } else {
      await startModalCamera(facingMode, deviceId);
    }
  };

  useEffect(() => {
    if (!scannerOpen) return;
    scannerMountedRef.current = true;
    const timer = window.setTimeout(() => {
      if (modalScanMode === 'face') {
        startModalFaceCamera(facingMode);
      } else {
        startModalCamera(facingMode);
      }
    }, 60);

    return () => {
      window.clearTimeout(timer);
      scannerMountedRef.current = false;
      scannerOpIdRef.current += 1;
      stopModalCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scannerOpen, modalScanMode]);

  const handleImageFileScan = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (modalScanMode === 'face') {
      try {
        const index =
          faceIndexRef.current.length > 0
            ? faceIndexRef.current
            : await buildStudentFaceIndex(students);
        faceIndexRef.current = index;
        setEnrolledFaceCount(index.length);

        const outcome = await matchFaceFromImageFile(file, index);
        if (outcome?.match) {
          await handleFaceMatched(outcome.match.student);
        } else {
          playWarningBeep();
          setScanAlert(
            lang === 'bn'
              ? 'ছবির মুখমণ্ডলের সাথে কোনো নিবন্ধিত শিক্ষার্থীর মিল পাওয়া যায়নি।'
              : 'No registered student matched the face in this photo.'
          );
        }
      } catch {
        playWarningBeep();
        setScanAlert(
          lang === 'bn'
            ? 'মুখমণ্ডলের ছবি পড়া যায়নি। স্পষ্ট ছবি দিয়ে আবার চেষ্টা করুন।'
            : 'Could not read face from photo. Please try a clearer image.'
        );
      }
      return;
    }

    try {
      const tempQr = new Html5Qrcode(DAILY_QR_TEMP_DECODER_ID, { verbose: false });
      const decoded = await tempQr.scanFile(file, false);
      tempQr.clear();
      await handleDecodedCode(decoded);
    } catch {
      playWarningBeep();
      setScanAlert(
        lang === 'bn'
          ? 'ছবিতে কোনো স্পষ্ট QR কোড পাওয়া যায়নি। পরিষ্কার ছবি দিয়ে আবার চেষ্টা করুন।'
          : 'No readable QR code found in the image. Please try a clearer photo.'
      );
    }
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!searchCode.trim()) return;
    const found = findStudentByQuery(searchCode);
    if (found) {
      playSuccessBeep();
      speakStudentIdentity(found.name);
      setSelectedStudentId(found.studentId);
      setSearchCode('');
      setSearchError('');
    } else {
      setSearchError(
        lang === 'bn'
          ? 'এই আইডি বা রোলের কোনো শিক্ষার্থী পাওয়া যায়নি।'
          : 'No student matched that ID, Roll, or Name.'
      );
      setTimeout(() => setSearchError(''), 3000);
    }
  };

  const handleToggleDraft = (itemId: string, val: boolean) => {
    setDraftChecks((prev) => ({
      ...prev,
      [itemId]: val,
    }));
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!currentStudent) return;
    saveDailyCheck(
      selectedDate,
      currentStudent.studentId,
      draftChecks,
      draftOtherNote
    );
    setSaveBanner(
      lang === 'bn'
        ? 'ডেইলি রিপোর্ট সফলভাবে সাবমিট ও সংরক্ষিত হয়েছে'
        : 'Daily Report submitted and saved successfully'
    );
    setTimeout(() => setSaveBanner(''), 3200);
  };

  if (settings.dailyCheckEnabled === false) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <h1 className="text-xl font-bold text-slate-900">{t.dailyCheck.title}</h1>
        <p className="text-sm text-slate-600 mt-2">{t.dailyCheck.disabledNotice}</p>
      </div>
    );
  }

  const makingTeacher =
    existingRecord?.createdBy || existingRecord?.checkedBy || user?.name || 'Md. Rafiqul Islam';
  const lastUpdateTeacher = existingRecord?.checkedBy || user?.name || 'Md. Rafiqul Islam';
  const lastUpdateTime = existingRecord?.updatedAt
    ? formatDateTimeReadout(existingRecord.updatedAt)
    : formatDateTimeReadout(selectedDate);

  const showTrailingRemarksCard = checkItems.length % 3 === 2;

  return (
    <div ref={printAreaRef} className="max-w-5xl mx-auto space-y-5 pb-12">
      {/* Hidden container for file/photo QR decoding */}
      <div id={DAILY_QR_TEMP_DECODER_ID} className="hidden" />

      {/* Print-Only Institutional Header */}
      <div className="hidden print-only border-b border-slate-300 pb-4 mb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src={logoSrc}
              alt={schoolDisplayName}
              className="w-12 h-12 object-cover"
            />
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                {schoolDisplayName}
              </h1>
              <p className="text-xs text-slate-600">{settings.schoolAddress}</p>
            </div>
          </div>
          <div className="text-right text-xs text-slate-600">
            <div className="font-bold text-slate-900 uppercase">
              Daily Report ({selectedDate})
            </div>
            <div>{currentStudent ? `${currentStudent.name} (${currentStudent.studentId})` : ''}</div>
          </div>
        </div>
      </div>

      {/* Compact Search, Scan ID & Tools Strip */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchCode}
              onChange={(e) => setSearchCode(e.target.value)}
              placeholder={
                lang === 'bn'
                  ? 'আইডি, রোল বা নাম দিয়ে খুঁজুন...'
                  : 'Search by ID, Roll, or Name...'
              }
              className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg font-mono-tabular w-56 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>
          <button
            type="submit"
            className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            {lang === 'bn' ? 'সার্চ' : 'Search'}
          </button>

          <button
            type="button"
            onClick={() => {
              setModalScanMode('qr');
              setScannerOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#163983] hover:bg-[#112d69] text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'আইডি কার্ড স্ক্যান' : 'Scan ID Card'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setModalScanMode('face');
              setScannerOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <ScanFace className="w-3.5 h-3.5 text-emerald-700" />
            <span>{lang === 'bn' ? 'ফেস স্ক্যান' : 'Face Scan'}</span>
          </button>

          {searchError && (
            <span className="text-xs font-medium text-rose-600">{searchError}</span>
          )}
        </form>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-slate-200 rounded-lg bg-slate-50/70">
            <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              aria-label={t.common.date}
              className="text-xs font-mono-tabular font-medium text-slate-700 bg-transparent focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() =>
              exportDailyChecksToCsv(
                selectedDate,
                activeStudents,
                dateRecordMap,
                checkItems,
                lang
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-emerald-700" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={() =>
              requestPrint({
                title: `${schoolDisplayName} — Daily Report (${selectedDate})`,
                fileName: `daily_report_${currentStudent?.studentId || 'check'}_${selectedDate}`,
                element: printAreaRef.current,
                orientation: 'portrait',
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600" />
            <span>{lang === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
          </button>
        </div>
      </div>

      {saveBanner && (
        <div className="no-print bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{saveBanner}</span>
        </div>
      )}

      {activeStudents.length === 0 || !currentStudent ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
          {t.common.noData}
        </div>
      ) : (
        <form onSubmit={handleFormSubmit} className="space-y-5">
          {/* Header Row matching mockup */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-1">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {lang === 'bn' ? 'দৈনিক পরিদর্শন রিপোর্ট' : 'Daily Report'}
              </h1>
              <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-white border border-slate-200 text-xs font-medium text-slate-600">
                {lang === 'bn'
                  ? 'ইউনিফর্ম ও পরিচ্ছন্নতা যাচাই'
                  : 'Inspection & Uniform Check'}
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono-tabular text-slate-500">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>{selectedDate}</span>
              <span className="text-slate-300">|</span>
              <span>
                {existingRecord
                  ? formatDateTimeReadout(existingRecord.updatedAt).split(' ').slice(1).join(' ')
                  : '09:30 AM'}
              </span>
            </div>
          </div>

          {/* Top 3-Column Bento Info Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Left Card: Circular Portrait + ID Badge */}
            <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-6 flex flex-col items-center justify-center gap-4">
              <div className="w-24 h-24 rounded-full ring-2 ring-emerald-300 bg-emerald-50 overflow-hidden flex items-center justify-center shrink-0">
                {currentStudent.photoUrl ? (
                  <img
                    src={currentStudent.photoUrl}
                    alt={currentStudent.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-2xl font-bold text-emerald-700 tracking-tight">
                    {getInitials(currentStudent.name)}
                  </span>
                )}
              </div>

              <div className="px-3.5 py-1.5 rounded-md bg-slate-100 border border-slate-200 text-xs font-mono-tabular font-semibold text-slate-700">
                ID No: {currentStudent.studentId.replace(/^STD-/i, '')}
              </div>
            </div>

            {/* Middle Card: Student Info & Selector */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3.5">
              <div>
                <label
                  htmlFor="daily-student-select"
                  className="block text-xs font-medium text-slate-500 mb-1.5"
                >
                  {lang === 'bn' ? 'শিক্ষার্থীর নাম:' : 'Student Name:'}
                </label>
                <select
                  id="daily-student-select"
                  value={currentStudent.studentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-semibold text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/15 focus:border-blue-900 cursor-pointer"
                >
                  {activeStudents.map((s) => (
                    <option key={s.id} value={s.studentId}>
                      {s.name} ({s.roll})
                    </option>
                  ))}
                </select>
              </div>

              <div className="text-sm text-slate-700">
                <span className="text-slate-500">
                  {lang === 'bn' ? 'পিতার নাম: ' : "Father's Name: "}
                </span>
                <span className="font-medium text-slate-800">
                  {currentStudent.fatherName || '—'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="truncate">
                  <span className="text-slate-500">
                    {lang === 'bn' ? 'শ্রেণি: ' : 'Class: '}
                  </span>
                  <span className="font-medium text-slate-800">
                    {formatClassDisplay(currentStudent.className, currentStudent.section)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">
                    {lang === 'bn' ? 'রোল: ' : 'Roll: '}
                  </span>
                  <span className="font-medium font-mono-tabular text-slate-800">
                    {currentStudent.roll}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-slate-500">
                    {lang === 'bn' ? 'শিক্ষাবর্ষ: ' : 'Session: '}
                  </span>
                  <span className="font-medium font-mono-tabular text-slate-800">
                    {settings.academicSession || '2026'}
                  </span>
                </div>
                <div className="truncate">
                  <span className="text-slate-500">
                    {lang === 'bn' ? 'মোবাইল নং: ' : 'Mobile No: '}
                  </span>
                  <span className="font-medium font-mono-tabular text-slate-800">
                    {currentStudent.guardianPhone || '—'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Column: 3 Stacked Teacher Audit Cards */}
            <div className="lg:col-span-4 flex flex-col justify-between gap-3">
              <div className="flex-1 bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col justify-center">
                <span className="text-xs font-medium text-slate-500 mb-1">
                  {lang === 'bn' ? 'তৈরিকারী শিক্ষক' : 'Making Teacher'}
                </span>
                <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 min-w-0">
                  <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{makingTeacher}</span>
                </div>
              </div>

              <div className="flex-1 bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col justify-center">
                <span className="text-xs font-medium text-slate-500 mb-1">
                  {lang === 'bn' ? 'সর্বশেষ আপডেট শিক্ষক' : 'Last Update Teacher'}
                </span>
                <div className="text-sm font-semibold text-slate-900 truncate">
                  {lastUpdateTeacher}
                </div>
              </div>

              <div className="flex-1 bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col justify-center">
                <span className="text-xs font-medium text-slate-500 mb-1">
                  {lang === 'bn'
                    ? 'সর্বশেষ আপডেটের তারিখ ও সময়'
                    : 'Last Update Date & Time'}
                </span>
                <div className="text-sm font-semibold font-mono-tabular text-slate-900 truncate">
                  {lastUpdateTime}
                </div>
              </div>
            </div>
          </div>

          {/* 3-Column Inspection Checklist Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {checkItems.map((item) => {
              const Icon = ITEM_ICON_MAP[item.id] ?? CheckSquare;
              const isChecked = draftChecks[item.id] !== false;
              const itemLabel = lang === 'bn' ? item.labelBn : item.labelEn;

              return (
                <div
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 hover:border-slate-300 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 text-slate-500 shrink-0" />
                    <span className="text-sm font-semibold text-slate-800 truncate">
                      {itemLabel}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleDraft(item.id, true)}
                      aria-label={`${itemLabel} Pass`}
                      aria-pressed={isChecked}
                      className={`w-8 h-8 rounded-lg inline-flex items-center justify-center transition-all cursor-pointer ${
                        isChecked
                          ? 'bg-emerald-500 text-white shadow-2xs'
                          : 'bg-slate-50 border border-slate-200 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600'
                      }`}
                    >
                      <Check className="w-4 h-4 stroke-[2.5]" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleDraft(item.id, false)}
                      aria-label={`${itemLabel} Fail`}
                      aria-pressed={!isChecked}
                      className={`w-8 h-8 rounded-lg inline-flex items-center justify-center transition-all cursor-pointer ${
                        !isChecked
                          ? 'bg-rose-500 text-white shadow-2xs'
                          : 'bg-slate-50 border border-slate-200 text-slate-400 hover:bg-rose-50 hover:text-rose-600'
                      }`}
                    >
                      <X className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  </div>
                </div>
              );
            })}

            {showTrailingRemarksCard && (
              <button
                type="button"
                onClick={() => remarksInputRef.current?.focus()}
                className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center gap-2.5 text-left hover:border-slate-300 transition-colors cursor-pointer"
              >
                <MessageSquare className="w-4 h-4 text-slate-500 shrink-0" />
                <span className="text-sm font-semibold text-slate-800">
                  {lang === 'bn' ? 'মন্তব্য (Remarks)' : 'Remarks'}
                </span>
              </button>
            )}
          </div>

          {/* Remarks Input Box */}
          <div>
            <label
              htmlFor="daily-check-remarks"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              {lang === 'bn' ? 'মন্তব্য (Remarks)' : 'Remarks'}
            </label>
            <input
              ref={remarksInputRef}
              id="daily-check-remarks"
              type="text"
              value={draftOtherNote}
              onChange={(e) => setDraftOtherNote(e.target.value)}
              placeholder="Entry Remark (শিক্ষকের বিশেষ মন্তব্য বা নোট এখানে লিখুন)..."
              className="w-full px-4 py-3 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-900/15 focus:border-blue-900"
            />
          </div>

          {/* Bottom Centered Submit + Right Save Action */}
          <div className="no-print relative flex items-center justify-center gap-4 pt-1">
            <button
              type="submit"
              className="w-full sm:w-auto min-w-[260px] py-2.5 px-10 rounded-xl bg-[#163983] hover:bg-[#112d69] text-white font-semibold text-sm shadow-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{lang === 'bn' ? 'সাবমিট' : 'Submit'}</span>
            </button>

            <button
              type="submit"
              className="hidden sm:inline-flex sm:absolute sm:right-0 items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Save className="w-4 h-4 text-slate-500 shrink-0" />
              <span>{lang === 'bn' ? 'সংরক্ষণ' : 'Save'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Instant Student ID Card QR & Face Scanner Modal */}
      {scannerOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'bn' ? 'আইডি ও ফেস স্ক্যানার' : 'ID & Face Scanner'}
        >
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {modalScanMode === 'face' ? (
                  <ScanFace className="w-4 h-4 text-emerald-700" />
                ) : (
                  <QrCode className="w-4 h-4 text-[#163983]" />
                )}
                <h2 className="text-sm font-bold text-slate-900">
                  {modalScanMode === 'face'
                    ? lang === 'bn'
                      ? 'মুখমণ্ডল স্ক্যান করে শিক্ষার্থী খুঁজুন'
                      : 'Scan Student Face'
                    : lang === 'bn'
                      ? 'আইডি কার্ড স্ক্যান করে শিক্ষার্থী খুঁজুন'
                      : 'Scan Student ID Card'}
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={cameraStarting}
                  onClick={() => {
                    if (cameraDevices.length > 1) {
                      const curIdx = cameraDevices.findIndex(
                        (d) => d.id === selectedCameraId
                      );
                      const nextDev =
                        cameraDevices[(curIdx + 1) % cameraDevices.length];
                      handleSelectWebcam(nextDev.id);
                    } else {
                      const next = facingMode === 'environment' ? 'user' : 'environment';
                      setFacingMode(next);
                      if (modalScanMode === 'face') {
                        startModalFaceCamera(next);
                      } else {
                        startModalCamera(next);
                      }
                    }
                  }}
                  title={lang === 'bn' ? 'ওয়েবক্যাম পরিবর্তন করুন' : 'Switch Webcam'}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={closeScannerModal}
                  aria-label={t.common.close}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 space-y-3">
              {/* QR vs Face Scan Mode Tabs */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalScanMode('qr')}
                  className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    modalScanMode === 'qr'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5 text-[#163983]" />
                  <span>{lang === 'bn' ? 'আইডি কার্ড QR' : 'ID Card QR'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModalScanMode('face')}
                  className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    modalScanMode === 'face'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ScanFace className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{lang === 'bn' ? 'মুখমণ্ডল (Face)' : 'Face Scan'}</span>
                </button>
              </div>

              {/* Linked Webcam Device Selector Bar */}
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                <Video className="w-4 h-4 text-emerald-700 shrink-0" />
                <select
                  aria-label={lang === 'bn' ? 'ওয়েবক্যাম নির্বাচন করুন' : 'Select Webcam'}
                  value={selectedCameraId}
                  disabled={cameraStarting || cameraDevices.length === 0}
                  onChange={(e) => handleSelectWebcam(e.target.value)}
                  className="flex-1 min-w-0 text-xs font-medium text-slate-800 bg-transparent focus:outline-none truncate cursor-pointer"
                >
                  {cameraDevices.length === 0 ? (
                    <option value="">
                      {lang === 'bn' ? 'ডিফল্ট ওয়েবক্যাম খোঁজা হচ্ছে...' : 'Detecting connected webcams...'}
                    </option>
                  ) : (
                    cameraDevices.map((dev, idx) => (
                      <option key={dev.id} value={dev.id}>
                        {dev.label || `Webcam ${idx + 1}`}
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  disabled={cameraStarting}
                  onClick={() =>
                    modalScanMode === 'face'
                      ? startModalFaceCamera(facingMode, selectedCameraId || undefined)
                      : startModalCamera(facingMode, selectedCameraId || undefined)
                  }
                  title={lang === 'bn' ? 'নতুন ওয়েবক্যাম রিফ্রেশ করুন' : 'Refresh Webcams'}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{lang === 'bn' ? 'লিংক' : 'Refresh'}</span>
                </button>
              </div>

              {/* Camera Viewport */}
              <div className="relative bg-slate-900 rounded-xl overflow-hidden min-h-[260px] flex items-center justify-center">
                <div
                  id={DAILY_QR_READER_ID}
                  className={`w-full min-h-[260px] ${
                    modalScanMode === 'qr' ? 'block' : 'hidden'
                  }`}
                />

                <div
                  className={`relative w-full min-h-[260px] flex items-center justify-center ${
                    modalScanMode === 'face' ? 'flex' : 'hidden'
                  }`}
                >
                  <video
                    ref={faceVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full max-h-[300px] object-cover"
                  />
                  <canvas
                    ref={faceCanvasRef}
                    className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                  />
                </div>

                {!cameraRunning && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center bg-slate-900 text-slate-200">
                    {modalScanMode === 'face' ? (
                      <ScanFace className="w-9 h-9 text-emerald-400 mb-2.5" />
                    ) : (
                      <ScanLine className="w-9 h-9 text-emerald-400 mb-2.5" />
                    )}
                    {cameraStarting ? (
                      <p className="text-xs font-medium text-slate-200">
                        {faceModelsLoading
                          ? lang === 'bn'
                            ? 'ফেস স্ক্যানার মডেল লোড হচ্ছে...'
                            : 'Loading face recognition models...'
                          : lang === 'bn'
                            ? 'ওয়েবক্যাম চালু হচ্ছে...'
                            : 'Connecting webcam...'}
                      </p>
                    ) : (
                      <div className="space-y-3 max-w-xs">
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {cameraError ||
                            (modalScanMode === 'face'
                              ? lang === 'bn'
                                ? 'শিক্ষার্থীর মুখমণ্ডল ওয়েবক্যামের সামনে রাখুন।'
                                : 'Position the student face in front of the webcam.'
                              : lang === 'bn'
                                ? 'ওয়েবক্যামের সামনে শিক্ষার্থীর আইডি কার্ডের QR কোড ধরুন।'
                                : 'Hold the student ID card QR code in front of the webcam.')}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            modalScanMode === 'face'
                              ? startModalFaceCamera(facingMode, selectedCameraId || undefined)
                              : startModalCamera(facingMode, selectedCameraId || undefined)
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'ওয়েবক্যাম চালু করুন' : 'Reconnect Webcam'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {cameraRunning && (
                  <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-2 pointer-events-none">
                    <span className="px-2.5 py-1 rounded-md bg-slate-950/75 text-white text-[11px] font-medium truncate max-w-[65%]">
                      {modalScanMode === 'face'
                        ? faceLiveHint ||
                          (lang === 'bn'
                            ? `মুখমণ্ডল স্ক্যান (${enrolledFaceCount} জন)`
                            : `Look at webcam (${enrolledFaceCount} faces ready)`)
                        : lang === 'bn'
                          ? 'আইডি কার্ডের QR কোড স্ক্যান করুন'
                          : 'Point webcam at ID Card QR'}
                    </span>
                    <span className="px-2 py-1 rounded-md bg-slate-950/75 text-emerald-300 text-[11px] font-mono-tabular truncate max-w-[32%]">
                      {modalScanMode === 'face'
                        ? 'FACE AI'
                        : cameraDevices.find((d) => d.id === selectedCameraId)?.label
                          ? 'WEBCAM LIVE'
                          : facingMode === 'environment'
                            ? 'BACK'
                            : 'FRONT'}
                    </span>
                  </div>
                )}
              </div>

              {scanAlert && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg px-3 py-2 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{scanAlert}</span>
                </div>
              )}

              {/* Quick Photo / Gallery Fallbacks */}
              <div className="grid grid-cols-2 gap-2.5">
                <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer whitespace-nowrap">
                  <Camera className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>{lang === 'bn' ? 'ফোন ক্যামেরা' : 'Phone Camera'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleImageFileScan}
                    className="hidden"
                  />
                </label>

                <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer whitespace-nowrap">
                  <ImageUp className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span>
                    {modalScanMode === 'face'
                      ? lang === 'bn'
                        ? 'মুখের ছবি আপলোড'
                        : 'Upload Face Photo'
                      : lang === 'bn'
                        ? 'QR ছবি আপলোড'
                        : 'Upload QR Image'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageFileScan}
                    className="hidden"
                  />
                </label>
              </div>

              <p className="text-[11px] text-slate-500 text-center">
                {modalScanMode === 'face'
                  ? lang === 'bn'
                    ? 'সঠিক ম্যাচিংয়ের জন্য শিক্ষার্থীর প্রোফাইলে স্পষ্ট মুখের ছবি থাকতে হবে।'
                    : 'Students need a clear portrait photo in their profile for accurate face matching.'
                  : lang === 'bn'
                    ? 'টিপস: সরাসরি USB/বারকোড স্ক্যানার দিয়েও সার্চ বক্সে স্ক্যান করতে পারবেন।'
                    : 'Tip: You can also scan directly into the search bar with a USB/Bluetooth QR scanner.'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
