// Synthesized Web Audio API tones + Web Speech API voice announcements
// tuned for clear, accurate pronunciation of Bengali & Bangladeshi English names.

let audioCtx: AudioContext | null = null;
let speechTimer: number | null = null;
let cancelTimer: number | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];

function refreshVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  try {
    const list = window.speechSynthesis.getVoices();
    if (list && list.length > 0) {
      cachedVoices = list;
    }
  } catch {
    // Ignore restricted speech APIs
  }
  return cachedVoices;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  refreshVoices();
  try {
    window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
  } catch {
    // Fallback for older browsers
    window.speechSynthesis.onvoiceschanged = refreshVoices;
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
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

// Common Bangladeshi / South Asian name abbreviations expanded so TTS says the real name
const ENGLISH_NAME_ABBREVIATIONS: Array<[RegExp, string]> = [
  [/\b(?:md|mohd|mhd|muhd)(?:\.\s*|\s+)/gi, 'Mohammad '],
  [/\b(?:mst|mstt)(?:\.\s*|\s+)/gi, 'Mosammat '],
  [/\bsk(?:\.\s*|\s+)/gi, 'Sheikh '],
  [/\bkh(?:\.\s*|\s+)/gi, 'Khandakar '],
  [/\bmrs(?:\.\s*|\s+)/gi, 'Missus '],
  [/\bmr(?:\.\s*|\s+)/gi, 'Mister '],
  [/\bms(?:\.\s*|\s+)/gi, 'Miss '],
  [/\bdr(?:\.\s*|\s+)/gi, 'Doctor '],
  [/\bprof(?:\.\s*|\s+)/gi, 'Professor '],
];

const BENGALI_NAME_ABBREVIATIONS: Array<[RegExp, string]> = [
  [/(?:^|\s)মো[.:ঃ]\s*/g, ' মোহাম্মদ '],
  [/(?:^|\s)মোহা[.:ঃ]\s*/g, ' মোহাম্মদ '],
  [/(?:^|\s)মোসা[.:ঃ]\s*/g, ' মোসাম্মৎ '],
  [/(?:^|\s)মিসেস[.:ঃ]?\s*/g, ' মিসেস '],
  [/(?:^|\s)শে[.:ঃ]\s*/g, ' শেখ '],
  [/(?:^|\s)ডা[.:ঃ]\s*/g, ' ডাক্তার '],
  [/(?:^|\s)ড[.:ঃ]\s*/g, ' ডাক্তার '],
];

const BN_VOWELS: Record<string, string> = {
  'অ': 'o',
  'আ': 'a',
  'ই': 'i',
  'ঈ': 'ee',
  'উ': 'u',
  'ঊ': 'oo',
  'ঋ': 'ri',
  'এ': 'e',
  'ঐ': 'oi',
  'ও': 'o',
  'ঔ': 'ou',
};

const BN_MATRAS: Record<string, string> = {
  'া': 'a',
  'ি': 'i',
  'ী': 'ee',
  'ু': 'u',
  'ূ': 'oo',
  'ৃ': 'ri',
  'ে': 'e',
  'ৈ': 'oi',
  'ো': 'o',
  'ৌ': 'ou',
};

const BN_CONSONANTS: Record<string, string> = {
  'ক': 'k',
  'খ': 'kh',
  'গ': 'g',
  'ঘ': 'gh',
  'ঙ': 'ng',
  'চ': 'ch',
  'ছ': 'chh',
  'জ': 'j',
  'ঝ': 'jh',
  'ঞ': 'n',
  'ট': 't',
  'ঠ': 'th',
  'ড': 'd',
  'ঢ': 'dh',
  'ণ': 'n',
  'ত': 't',
  'থ': 'th',
  'দ': 'd',
  'ধ': 'dh',
  'ন': 'n',
  'প': 'p',
  'ফ': 'f',
  'ব': 'b',
  'ভ': 'v',
  'ম': 'm',
  'য': 'j',
  'র': 'r',
  'ল': 'l',
  'শ': 'sh',
  'ষ': 'sh',
  'স': 's',
  'হ': 'h',
  'ড়': 'r',
  'ঢ়': 'rh',
  'য়': 'y',
  'ৎ': 't',
  'ড়': 'r',
  'ঢ়': 'rh',
  'য়': 'y',
};

const BN_SIGNS: Record<string, string> = {
  'ং': 'ng',
  'ঃ': 'h',
  'ঁ': 'n',
};

function convertBengaliDigitsToLatin(text: string): string {
  const digits = '০১২৩৪৫৬৭৮৯';
  return text.replace(/[০-৯]/g, (ch) => String(digits.indexOf(ch)));
}

function hasBengaliScript(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

/**
 * Lightweight Bengali-to-Latin phonetic transliterator used ONLY when
 * a device has no Bengali TTS voice installed, so Bengali names are still spoken clearly.
 */
function transliterateBengaliWord(word: string): string {
  const chars = Array.from(word);
  let out = '';

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];
    const prev = chars[i - 1];

    // Combine nukta sequences like ড + ় -> ড়
    const combo = next === '়' ? `${ch}${next}` : '';
    const isNukta = Boolean(combo && BN_CONSONANTS[combo]);
    const token = isNukta ? combo : ch;
    const lookahead = isNukta ? chars[i + 2] : next;
    if (isNukta) i += 1;

    if (BN_VOWELS[token]) {
      out += BN_VOWELS[token];
      continue;
    }

    if (BN_MATRAS[token]) {
      out += BN_MATRAS[token];
      continue;
    }

    if (BN_SIGNS[token]) {
      out += BN_SIGNS[token];
      continue;
    }

    if (token === '্') {
      continue;
    }

    if (BN_CONSONANTS[token]) {
      // Handle য-ফলা (ya-phala)
      if (prev === '্' && token === 'য') {
        out += 'y';
        continue;
      }
      // Handle ব-ফলা at start of conjunct
      const base = BN_CONSONANTS[token];
      out += base;

      // Add inherent vowel 'o' when not followed by matra, hasanta, end of word, or sign
      const hasExplicitVowelOrStop =
        !lookahead ||
        lookahead === '্' ||
        Boolean(BN_MATRAS[lookahead]) ||
        Boolean(BN_SIGNS[lookahead]) ||
        Boolean(BN_VOWELS[lookahead]);

      // Skip inherent 'o' before final silent consonant in common endings
      const isLastConsonant =
        i === chars.length - 1 ||
        (i === chars.length - 2 && chars[chars.length - 1] === '্');

      if (!hasExplicitVowelOrStop && !isLastConsonant && prev !== '্') {
        out += 'o';
      }
      continue;
    }

    out += ch;
  }

  return out;
}

function transliterateBengaliText(text: string): string {
  return convertBengaliDigitsToLatin(text)
    .split(/(\s+)/)
    .map((part) => (hasBengaliScript(part) ? transliterateBengaliWord(part) : part))
    .join('');
}

function toTitleCaseIfAllCaps(text: string): string {
  const lettersOnly = text.replace(/[^A-Za-z]/g, '');
  if (lettersOnly.length >= 2 && lettersOnly === lettersOnly.toUpperCase()) {
    return text.toLowerCase().replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
  }
  return text;
}

/**
 * Clean and normalize a student name so speech synthesis pronounces every word
 * naturally instead of spelling ALL-CAPS names letter-by-letter or garbling abbreviations.
 */
function normalizeNameForSpeech(rawName: string): string {
  let name = rawName
    .replace(/[_/|*#()[\]{}]+/g, ' ')
    .replace(/\s*-\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!name) return '';

  // Expand Bengali abbreviations first
  for (const [pattern, replacement] of BENGALI_NAME_ABBREVIATIONS) {
    name = name.replace(pattern, replacement);
  }

  // Expand English abbreviations (Md., Mst., Sk., Dr., etc.)
  for (const [pattern, replacement] of ENGLISH_NAME_ABBREVIATIONS) {
    name = name.replace(pattern, replacement);
  }

  // Replace remaining dots between letters with spaces
  name = name.replace(/\.+/g, ' ').replace(/\s+/g, ' ').trim();

  // Convert ALL-CAPS English names (e.g. "SOHEL HOSSEN") into Title Case ("Sohel Hossen")
  // so TTS voices never read them as acronyms letter-by-letter.
  name = name
    .split(' ')
    .map((token) => toTitleCaseIfAllCaps(token))
    .join(' ');

  return name.trim();
}

function toEnglishPhoneticFallback(text: string): string {
  let out = convertBengaliDigitsToLatin(text);
  for (const [pattern, replacement] of BENGALI_CLASS_PHONETIC_MAP) {
    out = out.replace(pattern, replacement);
  }
  if (hasBengaliScript(out)) {
    out = transliterateBengaliText(out);
  }
  return out.replace(/\s+/g, ' ').trim();
}

function pickBestBengaliVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | undefined {
  return (
    voices.find((v) => v.lang.toLowerCase() === 'bn-bd') ||
    voices.find((v) => v.lang.toLowerCase() === 'bn-in') ||
    voices.find((v) => v.lang.toLowerCase().startsWith('bn'))
  );
}

/**
 * Prefer South Asian English (en-IN) first because it pronounces Bangladeshi names
 * far more accurately than US/UK voices, while preferring Google/Microsoft natural voices.
 */
function pickBestEnglishNameVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | undefined {
  const rank = (v: SpeechSynthesisVoice): number => {
    const lang = v.lang.toLowerCase();
    const name = v.name.toLowerCase();
    const isNatural = /google|microsoft|natural|neural|online|enhanced/.test(name) ? 10 : 0;
    if (lang === 'en-in') return 100 + isNatural;
    if (lang.startsWith('en-in')) return 95 + isNatural;
    if (lang === 'en-gb') return 70 + isNatural;
    if (lang === 'en-us') return 60 + isNatural;
    if (lang.startsWith('en')) return 40 + isNatural;
    return 0;
  };

  let best: SpeechSynthesisVoice | undefined;
  let bestScore = 0;
  for (const v of voices) {
    const s = rank(v);
    if (s > bestScore) {
      bestScore = s;
      best = v;
    }
  }
  return best;
}

function buildNameUtterance(
  rawName: string,
  voices: SpeechSynthesisVoice[],
  rate = 0.8
): SpeechSynthesisUtterance | null {
  const normalized = normalizeNameForSpeech(rawName);
  if (!normalized) return null;

  const isBengali = hasBengaliScript(normalized);
  const bnVoice = pickBestBengaliVoice(voices);
  const enVoice = pickBestEnglishNameVoice(voices);

  let textToSpeak = normalized;
  let selectedVoice: SpeechSynthesisVoice | undefined;
  let fallbackLang = 'en-IN';

  if (isBengali) {
    if (bnVoice) {
      selectedVoice = bnVoice;
      fallbackLang = bnVoice.lang;
    } else {
      // No Bengali voice on this device — transliterate cleanly so the name is still audible
      textToSpeak = transliterateBengaliText(normalized);
      selectedVoice = enVoice;
      fallbackLang = enVoice?.lang || 'en-IN';
    }
  } else {
    selectedVoice = enVoice;
    fallbackLang = enVoice?.lang || 'en-IN';
  }

  const utterance = new SpeechSynthesisUtterance(textToSpeak);
  if (selectedVoice) {
    utterance.voice = selectedVoice;
    utterance.lang = selectedVoice.lang;
  } else {
    utterance.lang = fallbackLang;
  }
  utterance.rate = rate;
  utterance.pitch = 1;
  utterance.volume = 1;
  return utterance;
}

function clearPendingSpeech(): void {
  if (speechTimer !== null) {
    window.clearTimeout(speechTimer);
    speechTimer = null;
  }
  if (cancelTimer !== null) {
    window.clearTimeout(cancelTimer);
    cancelTimer = null;
  }
}

function speakSequence(
  utterances: SpeechSynthesisUtterance[],
  delayMs: number
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  if (utterances.length === 0) return;

  clearPendingSpeech();
  const synth = window.speechSynthesis;

  const queueSpeak = () => {
    try {
      synth.cancel();
      // Tiny gap after cancel prevents Chromium from clipping the first syllable
      cancelTimer = window.setTimeout(() => {
        for (const u of utterances) {
          synth.speak(u);
        }
      }, 25);
    } catch {
      // Ignore speech synthesis errors on restricted browsers
    }
  };

  if (delayMs > 0) {
    speechTimer = window.setTimeout(queueSpeak, delayMs);
  } else {
    queueSpeak();
  }
}

export function speakStudentEntry(
  studentName: string,
  className: string,
  section?: string,
  delayMs = 200
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  if (!studentName.trim()) return;

  const voices = refreshVoices();
  const normalizedName = normalizeNameForSpeech(studentName);
  if (!normalizedName) return;

  const isBnName = hasBengaliScript(normalizedName);
  const bnVoice = pickBestBengaliVoice(voices);
  const enVoice = pickBestEnglishNameVoice(voices);

  const nameText = isBnName && !bnVoice ? transliterateBengaliText(normalizedName) : normalizedName;
  const nameVoice = isBnName && bnVoice ? bnVoice : enVoice;
  const nameLang = nameVoice?.lang || (isBnName && bnVoice ? 'bn-BD' : 'en-IN');

  const rawClass = (section ? `${className} ${section}` : className)
    .replace(/[-_()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!rawClass) {
    const u = buildNameUtterance(studentName, voices, 1.08);
    if (u) speakSequence([u], delayMs);
    return;
  }

  const isBnClass = hasBengaliScript(rawClass);
  const useBnForClass = isBnClass && Boolean(bnVoice);
  const classVoice = useBnForClass ? bnVoice : enVoice;
  const classLang = classVoice?.lang || (useBnForClass ? 'bn-BD' : 'en-IN');

  const classText = useBnForClass
    ? rawClass
    : (() => {
        const spokenClass = isBnClass ? toEnglishPhoneticFallback(rawClass) : rawClass;
        const hasClassWord = /\bclass\b|semester/i.test(spokenClass);
        return hasClassWord ? spokenClass : `Class ${spokenClass}`;
      })();

  const sameVoice = nameLang.toLowerCase() === classLang.toLowerCase();

  // Single crisp utterance finishes far faster (well under 3s) with no browser gap between chunks
  if (sameVoice) {
    const combined = new SpeechSynthesisUtterance(`${nameText}, ${classText}`);
    if (nameVoice) {
      combined.voice = nameVoice;
      combined.lang = nameVoice.lang;
    } else {
      combined.lang = nameLang;
    }
    combined.rate = 1.08;
    combined.pitch = 1;
    combined.volume = 1;
    speakSequence([combined], delayMs);
    return;
  }

  const utterances: SpeechSynthesisUtterance[] = [];
  const nameUtterance = buildNameUtterance(studentName, voices, 1.08);
  if (nameUtterance) utterances.push(nameUtterance);

  const classUtterance = new SpeechSynthesisUtterance(classText);
  if (classVoice) {
    classUtterance.voice = classVoice;
    classUtterance.lang = classVoice.lang;
  } else {
    classUtterance.lang = classLang;
  }
  classUtterance.rate = 1.12;
  classUtterance.pitch = 1;
  classUtterance.volume = 1;
  utterances.push(classUtterance);

  speakSequence(utterances, delayMs);
}

export function speakStudentIdentity(
  studentName: string,
  delayMs = 200
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  if (!studentName.trim()) return;

  const voices = refreshVoices();
  const nameUtterance = buildNameUtterance(studentName, voices, 1.08);
  if (nameUtterance) {
    speakSequence([nameUtterance], delayMs);
  }
}
