// Synthesized Web Audio API tones + Web Speech API voice announcements
// so gate & ID card scanner feedback works offline with zero external audio assets.

let audioCtx: AudioContext | null = null;
let speechTimer: number | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playSuccessBeep(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const gain = ctx.createGain();

  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(880, now); // A5
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(1174.66, now + 0.09); // D6

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

  osc1.connect(gain);
  osc2.connect(gain);
  gain.connect(ctx.destination);

  osc1.start(now);
  osc1.stop(now + 0.09);
  osc2.start(now + 0.09);
  osc2.stop(now + 0.28);
}

export function playWarningBeep(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(340, now);
  osc.frequency.setValueAtTime(260, now + 0.14);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.22, now + 0.02);
  gain.gain.setValueAtTime(0.18, now + 0.14);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + 0.35);
}

const BENGALI_CLASS_PHONETIC_MAP: Array<[RegExp, string]> = [
  [/প্রথম\s*সেমিস্টার/g, '1st Semester'],
  [/দ্বিতীয়\s*সেমিস্টার|দ্বিতীয়\s*সেমিস্টার/g, '2nd Semester'],
  [/তৃতীয়\s*সেমিস্টার|তৃতীয়\s*সেমিস্টার/g, '3rd Semester'],
  [/৪র্থ\s*সেমিস্টার|চতুর্থ\s*সেমিস্টার/g, '4th Semester'],
  [/৫ম\s*সেমিস্টার|পঞ্চম\s*সেমিস্টার/g, '5th Semester'],
  [/৬ষ্ঠ\s*সেমিস্টার|ষষ্ঠ\s*সেমিস্টার/g, '6th Semester'],
  [/৭ম\s*সেমিস্টার|সপ্তম\s*সেমিস্টার/g, '7th Semester'],
  [/৮ম\s*সেমিস্টার|অষ্টম\s*সেমিস্টার/g, '8th Semester'],
  [/সেমিস্টার/g, 'Semester'],
  [/কম্পিউটার/g, 'Computer'],
  [/সিভিল/g, 'Civil'],
  [/ইলেকট্রিক্যাল/g, 'Electrical'],
  [/মেকানিক্যাল/g, 'Mechanical'],
  [/ইলেকট্রনিক্স/g, 'Electronics'],
  [/আর্কিটেকচার/g, 'Architecture'],
  [/ষষ্ঠ/g, '6'],
  [/সপ্তম/g, '7'],
  [/অষ্টম/g, '8'],
  [/নবম/g, '9'],
  [/দশম/g, '10'],
  [/একাদশ/g, '11'],
  [/দ্বাদশ/g, '12'],
  [/শ্রেণি/g, 'Class'],
  [/শাখা/g, 'Section'],
  [/বিজ্ঞান/g, 'Science'],
  [/ব্যবসায়\s*শিক্ষা|ব্যবসায়\s*শিক্ষা/g, 'Business Studies'],
  [/মানবিক/g, 'Humanities'],
  [/^এ$|\sএ\b/g, ' A'],
  [/^বি$|\sবি\b/g, ' B'],
  [/^সি$|\sসি\b/g, ' C'],
  [/^ডি$|\sডি\b/g, ' D'],
];

function convertBengaliDigitsToLatin(text: string): string {
  const digits = '০১২৩৪৫৬৭৮৯';
  return text.replace(/[০-৯]/g, (ch) => String(digits.indexOf(ch)));
}

function toEnglishPhoneticFallback(text: string): string {
  let out = convertBengaliDigitsToLatin(text);
  for (const [pattern, replacement] of BENGALI_CLASS_PHONETIC_MAP) {
    out = out.replace(pattern, replacement);
  }
  return out.replace(/\s+/g, ' ').trim();
}

export function speakStudentEntry(
  studentName: string,
  className: string,
  section?: string,
  delayMs = 240
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

  if (speechTimer !== null) {
    window.clearTimeout(speechTimer);
    speechTimer = null;
  }

  const synth = window.speechSynthesis;
  const cleanName = studentName.trim();
  const rawClass = (section ? `${className} ${section}` : className)
    .replace(/[-_()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanName) return;

  const runSpeak = () => {
    try {
      synth.cancel();

      const voices = synth.getVoices();
      const bnVoice = voices.find((v) => v.lang.toLowerCase().startsWith('bn'));
      const enVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith('en-gb')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en-us')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));

      const hasBengaliClass = /[\u0980-\u09FF]/.test(rawClass);
      const canSpeakBengali = Boolean(bnVoice);

      const spokenClass =
        hasBengaliClass && !canSpeakBengali
          ? toEnglishPhoneticFallback(rawClass)
          : rawClass;

      const hasClassWord = /\bclass\b|শ্রেণি|সেমিস্টার|semester/i.test(spokenClass);
      const classPhrase = spokenClass
        ? hasClassWord
          ? `entry ${spokenClass}`
          : `entry class ${spokenClass}`
        : 'entry';

      const utterance = new SpeechSynthesisUtterance(`${cleanName}, ${classPhrase}`);

      if (hasBengaliClass && bnVoice) {
        utterance.voice = bnVoice;
        utterance.lang = bnVoice.lang;
      } else if (enVoice) {
        utterance.voice = enVoice;
        utterance.lang = enVoice.lang;
      } else {
        utterance.lang = 'en-US';
      }

      utterance.rate = 0.96;
      utterance.pitch = 1;
      utterance.volume = 1;

      synth.speak(utterance);
    } catch {
      // Ignore speech synthesis errors on restricted browsers
    }
  };

  if (delayMs > 0) {
    speechTimer = window.setTimeout(runSpeak, delayMs);
  } else {
    runSpeak();
  }
}

export function speakStudentIdentity(
  studentName: string,
  delayMs = 240
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

  if (speechTimer !== null) {
    window.clearTimeout(speechTimer);
    speechTimer = null;
  }

  const synth = window.speechSynthesis;
  const cleanName = studentName.trim();
  if (!cleanName) return;

  const runSpeak = () => {
    try {
      synth.cancel();

      const voices = synth.getVoices();
      const enVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith('en-gb')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en-us')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));

      const utterance = new SpeechSynthesisUtterance(`This is ${cleanName}`);

      if (enVoice) {
        utterance.voice = enVoice;
        utterance.lang = enVoice.lang;
      } else {
        utterance.lang = 'en-US';
      }

      utterance.rate = 0.96;
      utterance.pitch = 1;
      utterance.volume = 1;

      synth.speak(utterance);
    } catch {
      // Ignore speech synthesis errors on restricted browsers
    }
  };

  if (delayMs > 0) {
    speechTimer = window.setTimeout(runSpeak, delayMs);
  } else {
    runSpeak();
  }
}
