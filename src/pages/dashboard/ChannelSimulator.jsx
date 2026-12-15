/**
 * ChannelSimulator — USSD (*XXX#) and IVR voice conversation.
 *
 * Language control (key fix):
 *   - Session language is stored in a React ref AND state so it never drifts.
 *   - Every ASR session, TTS call, and prompt lookup uses the session language.
 *   - Recognising a word in another language does NOT change the response language.
 *   - Language can only be changed by explicit farmer selection before/during a call.
 *
 * TTS routing:
 *   - English  → browser SpeechSynthesis with explicit English voice (en-US).
 *   - Kinyarwanda → tries /api/tts (server-side Kinya-Flex when available),
 *     falls back to silent display + visible text note when unavailable.
 *   - Neither path uses the wrong-language voice.
 *
 * Kinyarwanda agricultural vocabulary: expanded keyword detection and
 * reviewed agricultural prompts are in KEYWORD_MAP and PROMPTS below.
 * Terms marked [REVIEW] should be verified by a native agricultural speaker.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Phone, Smartphone, AlertCircle, CheckCircle, Activity, BarChart3,
  Mic, MicOff, Volume2, VolumeX, PhoneOff, HelpCircle, MessageSquare,
  RefreshCw, ChevronRight, Loader,
} from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation.js';
import Button from '../../components/Button.jsx';
import Card from '../../components/Card.jsx';
import Alert from '../../components/Alert.jsx';
import Badge from '../../components/Badge.jsx';

// ─────────────────────────────────────────────────────────────────────────────
// TTS routing — language-aware, honest about limitations
// ─────────────────────────────────────────────────────────────────────────────

function getSynth() {
  return typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
}

function getSRClass() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

/** Pick the best matching English voice from the browser */
function getEnglishVoice() {
  const synth = getSynth();
  if (!synth) return null;
  const voices = synth.getVoices();
  // Prefer a named en-US voice; fall back to any English voice
  return (
    voices.find(v => v.lang === 'en-US' && v.name.includes('Google')) ||
    voices.find(v => v.lang === 'en-US') ||
    voices.find(v => v.lang.startsWith('en')) ||
    null
  );
}

/**
 * Speak text in the given language.
 * - English: uses browser SpeechSynthesis with an explicit English voice.
 * - Kinyarwanda: tries /api/tts (Kinya-Flex backend); if unavailable, returns
 *   { ttsUnavailable: true } so the caller can show a visible-text fallback.
 * Returns a Promise that resolves when audio ends, or immediately on failure.
 */
async function speakText(text, lang) {
  if (!text) return {};

  if (lang === 'rw') {
    // Try backend TTS first (Kinya-Flex when configured)
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, lang: 'rw' }),
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('audio')) {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          return new Promise((resolve) => {
            const audio = new Audio(url);
            audio.onended = () => { URL.revokeObjectURL(url); resolve({}); };
            audio.onerror = () => { URL.revokeObjectURL(url); resolve({ ttsUnavailable: true }); };
            audio.play().catch(() => resolve({ ttsUnavailable: true }));
          });
        }
        const json = await res.json().catch(() => null);
        if (json?.available === false) return { ttsUnavailable: true };
      }
    } catch {
      // Network error or timeout — fall through to unavailable
    }
    return { ttsUnavailable: true };
  }

  // English: browser SpeechSynthesis
  const synth = getSynth();
  if (!synth) return { ttsUnavailable: true };
  synth.cancel();
  return new Promise((resolve) => {
    const utt = new SpeechSynthesisUtterance(text);
    // Explicitly set English voice so it never reads English with a foreign accent
    const voice = getEnglishVoice();
    if (voice) utt.voice = voice;
    utt.lang = 'en-US';
    utt.rate = 0.88;
    utt.pitch = 1.05;
    utt.onend = () => resolve({});
    utt.onerror = () => resolve({});
    synth.speak(utt);
  });
}

function stopSpeaking() {
  const s = getSynth();
  if (s) s.cancel();
  // We cannot cancel in-flight Audio() elements, but they will end naturally.
}

// ─────────────────────────────────────────────────────────────────────────────
// NLP — keyword mapping, bilingual (English + Kinyarwanda agricultural terms)
// Terms marked [REVIEW] need native agricultural-extension speaker review.
// ─────────────────────────────────────────────────────────────────────────────

const KEYWORD_MAP = [
  {
    id: 'black_spot', label: 'Black spot', labelRw: 'Indwara ya Black Spot (Diplocarpon rosae)', digit: '6',
    keywords: [
      // English
      'black spot', 'black spots', 'dark spot', 'dark spots', 'black marks', 'spots on leaves',
      'black dots', 'dark marks', 'black patch',
      // Kinyarwanda — [REVIEW] utunyoro twumukara = small black spots
      'utunyoro', 'utudomo', 'utudomo tw\'umukara', 'amababi afite utudomo',
      'ibara ry\'umukara', 'amababi ameze nabi', 'amababi yagwa',
      // Mixed common usage
      'taches noires',
    ],
    severityHints: {
      en: ['black', 'spot', 'drop', 'fall', 'yellow', 'bare'],
      rw: ['gwa', 'gutwa', 'guhwa'],
    },
  },
  {
    id: 'downy_mildew', label: 'Downy mildew', labelRw: 'Indwara ya Downy Mildew (Peronospora sparsa)', digit: '4',
    keywords: [
      'downy mildew', 'downy', 'purple patch', 'purple spot', 'white underside',
      'pale patch', 'dark lesion', 'angular spot', 'brown stem',
      // Kinyarwanda — [REVIEW] uturuhi = small fuzzy growth; ibara ry\'icyatsi = purple/dark colour
      'uturuhi', 'utunyoro tw\'ibara ry\'icyatsi', 'inzira', 'imiterere itukura',
      'amababi yitukura', 'yitukurira', 'stem yumye',
    ],
  },
  {
    id: 'powdery_mildew', label: 'Powdery mildew', labelRw: 'Indwara ya Powdery Mildew (Sphaerotheca pannosa)', digit: '3',
    keywords: [
      'powdery mildew', 'powdery', 'white powder', 'white coat', 'white coating',
      'powder on leaves', 'white leaves', 'white dust', 'white film', 'chalky',
      // Kinyarwanda — [REVIEW] umukungugu mweru = white powder/dust
      'umukungugu', 'umukungugu mweru', 'umupfu mweru', 'amababi meza yerabeye',
      'amababi afite umukungugu', 'ibara ryera', 'yafunzwe umukungugu',
    ],
  },
  {
    id: 'grey_mould', label: 'Grey mould (Botrytis)', labelRw: 'Indwara ya Grey Mould / Botrytis (Botrytis cinerea)', digit: '5',
    keywords: [
      'grey mould', 'gray mold', 'botrytis', 'mould', 'mold', 'brown flowers',
      'rotting', 'rot', 'fuzzy grey', 'grey fuzzy', 'blight', 'flower rot',
      'stem canker', 'brown petals',
      // Kinyarwanda — [REVIEW] inenge = rot/decay; indabyo zibora = flowers rotting
      'inenge', 'ibora', 'indabyo zibora', 'amababi abandura', 'buri hehe hari',
      'yomye buhoro', 'yagiye ibara', 'imibuto ibora',
    ],
  },
  {
    id: 'spider_mite', label: 'Spider mite', labelRw: 'Idunyirandaro (Tetranychus urticae)', digit: '1',
    keywords: [
      'spider mite', 'mite', 'mites', 'webbing', 'web', 'tiny spider',
      'bronze leaves', 'stippling', 'speckled', 'yellowing',
      'tiny dots', 'pale leaves', 'silk thread', 'fine web',
      // Kinyarwanda — [REVIEW] udunyirandaro = tiny spider-like insects; inyunja = silk/thread
      'udunyirandaro', 'inzoka nto', 'ubu bwayi', 'inyunja', 'amababi yacye ibara',
      'amababi yabaye umuhondo', 'inzoka iko', 'nto cyane ku mavumba',
    ],
  },
  {
    id: 'thrips', label: 'Thrips', labelRw: 'Udusiteri (Frankliniella occidentalis)', digit: '2',
    keywords: [
      'thrips', 'thrip', 'small insect', 'tiny insect', 'insects on flowers',
      'insects', 'bugs', 'tiny bug', 'petals streaking', 'silver streak',
      'stripes on petals', 'flower damage', 'distorted flower',
      // Kinyarwanda — [REVIEW] udusiteri = thrips; ibibazo ku rubyaro = damage on petals
      'udusiteri', 'udutangura', 'inzoka nto ku ndabyo', 'ku rubyaro',
      'amarangire ku ndabyo', 'indabyo zigoramye', 'indabyo zanduye',
      'indabyo zasibye', 'inzoka ku maghufa',
    ],
  },
  {
    id: 'healthy', label: 'Healthy', labelRw: 'Indabyo Mfite Ubuzima (nta ndwara)',  digit: null,
    keywords: [
      'healthy', 'fine', 'looks good', 'no problem', 'normal', 'green leaves',
      'strong', 'growing well', 'no issue', 'nothing wrong', 'all good',
      // Kinyarwanda
      'nziza', 'mzuri', 'bikora neza', 'nta kibazo', 'ibibazo nta cyo', 'bikura neza',
      'bisa neza', 'byiza', 'nta ngorane', 'ibibazo ntacyo',
    ],
  },
  {
    id: 'uncertain', label: 'Not sure', labelRw: 'Simbizi neza', digit: '7',
    keywords: [
      'not sure', 'unsure', "don't know", 'do not know', 'cannot tell',
      'unknown', 'maybe', 'possibly', 'hard to say', 'not clear',
      // Kinyarwanda
      'simbizi', 'mbizi neza', 'ntazi', 'simbyumve', 'birashobora',
      'byaba bishoboka', 'nzi', 'sinashobora kubibona',
    ],
  },
];

/** Returns the best-matching disease entry for a transcript, or null */
function mapTranscript(transcript) {
  if (!transcript) return null;
  const lower = transcript.toLowerCase();
  for (const entry of KEYWORD_MAP) {
    if (entry.keywords.some(kw => lower.includes(kw.toLowerCase()))) return entry;
  }
  return null;
}

/** Returns all entries scored by keyword match count, descending */
function rankTranscript(transcript) {
  if (!transcript) return [];
  const lower = transcript.toLowerCase();
  return KEYWORD_MAP
    .map(e => ({ ...e, score: e.keywords.filter(kw => lower.includes(kw.toLowerCase())).length }))
    .filter(e => e.score > 0)
    .sort((a, b) => b.score - a.score);
}

// ─────────────────────────────────────────────────────────────────────────────
// Severity keyword detection — bilingual
// ─────────────────────────────────────────────────────────────────────────────

function detectSeverity(transcript) {
  const lower = (transcript || '').toLowerCase();
  const high = ['severe', 'very bad', 'bad', 'high', 'extreme', 'lots', 'everywhere',
    'all leaves', 'bikomeye cyane', 'bibi cyane', 'bikabije', 'buri hehe'];
  const medium = ['medium', 'moderate', 'some', 'a few', 'some leaves', 'getting worse',
    'intera', 'hagati', 'byagiye', 'byongeye', 'bikerereye'];
  const low = ['low', 'mild', 'slight', 'small', 'beginning', 'just started',
    'one or two', 'one leaf', 'bike', 'gutangira', 'nke', 'bito'];
  if (high.some(k => lower.includes(k))) return { label: 'High', labelRw: 'Bikomeye cyane', value: 'high', digit: '3' };
  if (medium.some(k => lower.includes(k))) return { label: 'Medium', labelRw: 'Hagati', value: 'medium', digit: '2' };
  if (low.some(k => lower.includes(k))) return { label: 'Low', labelRw: 'Bike', value: 'low', digit: '1' };
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Reviewed Kinyarwanda agricultural prompts
// [REVIEW] markers indicate terms that need native-speaker confirmation.
// ─────────────────────────────────────────────────────────────────────────────

const PROMPTS = {
  welcome: {
    en: "Hello, welcome to FloraGuard. I will help you report a rose problem. Please describe what you see on your rose plants — for example, black spots on leaves, white powder, or small insects.",
    rw: "Muraho, murakaza neza kuri FloraGuard. Nzabafasha gutanga raporo y'ikibazo cy'indabyo zawe. Nyamuneka sobanura ibyo mubona ku bihingwa by'indabyo — urugero, utudomo tw'umukara ku mavumba, umukungugu mweru, cyangwa inzoka nto.",
  },
  listenProblem: {
    en: "I am listening. Please describe the problem you can see on your rose plant. You can say things like: black spots on the leaves, white powder, small insects, brown flowers, or I am not sure.",
    rw: "Ndumva. Nyamuneka sobanura ikibazo ubona ku bihingwa by'indabyo zawe. Urashobora kuvuga nka: utudomo tw'umukara ku mavumba, umukungugu mweru, inzoka nto, indabyo zibora, cyangwa simbizi neza. [REVIEW: consult agricultural extension officer for preferred Kinyarwanda phrasing]",
  },
  askSeverity: (problem, problemRw) => ({
    en: `I understood: ${problem}. How severe is it? Please say low, medium, or high — or describe it in your own words.`,
    rw: `Nabyumvise: ${problemRw || problem}. Ni bikomeye bingahe? Vuga bike, hagati, cyangwa bikomeye cyane — cyangwa bisobanure mu magambo yawe.`,
  }),
  confirmSubmit: (problem, severity, problemRw, severityRw) => ({
    en: `Ready to submit: ${problem}, severity ${severity}. Say yes to confirm, or say no to change.`,
    rw: `Nitegura kohereza: ${problemRw || problem}, bikomeye ${severityRw || severity}. Vuga yego gutsinda, cyangwa oya guhindura.`,
  }),
  submitting: {
    en: 'Sending your report to FloraGuard. Please wait.',
    rw: "Noherereza raporo yawe kuri FloraGuard. Nyamuneka tegereza.",
  },
  done: (id) => ({
    en: `Your report number ${id} has been received. Thank you for using FloraGuard. Goodbye.`,
    rw: `Raporo yawe numero ${id} yakirwa. Murakoze gukoresha FloraGuard. Murabeho.`,
  }),
  unclear: {
    en: "I did not understand. Could you describe what you see more clearly? For example: black spots on the leaves, white powder on the buds, small insects in the flowers, or brown rotting petals.",
    rw: "Sibyumvise neza. Mwashobora gusobanura ibyo mubona neza? Urugero: utudomo tw'umukara ku mavumba, umukungugu mweru ku bunono, inzoka nto mu ndabyo, cyangwa indabyo zibiye ibara. [REVIEW]",
  },
  help: {
    en: "Human assistance has been requested. No telephone agent is available in this browser simulation. For urgent cases, please contact your local agricultural extension officer directly.",
    rw: "Ubufasha bw'umuntu bwasabwe. Nta wakurikirana uri hano. Muri bikenewe, vugana n'umuyobozi w'ubuhinzi wa gari wawe.",
  },
  noSpeech: {
    en: "No speech was detected. Please try again or type your response below.",
    rw: "Nta ijwi ryaboneka. Nyamuneka ongera ugerageze cyangwa andika igisubizo hasi.",
  },
  repeatPrompt: {
    en: "I will repeat the last question.",
    rw: "Nzasubirira ikibazo cya nyuma.",
  },
  cancelPrompt: {
    en: "Call cancelled. Goodbye.",
    rw: "Ikiganiro kirangiye. Murabeho.",
  },
};

function getPrompt(key, ...args) {
  const p = typeof PROMPTS[key] === 'function' ? PROMPTS[key](...args) : PROMPTS[key];
  return p;
}

function promptText(key, lang, ...args) {
  const p = getPrompt(key, ...args);
  return p[lang] || p.en;
}

// ─────────────────────────────────────────────────────────────────────────────
// Conversation states
// ─────────────────────────────────────────────────────────────────────────────

const CONV_STATES = {
  IDLE: 'idle',
  LISTENING_PROBLEM: 'listening_problem',
  CONFIRM_PROBLEM: 'confirm_problem',
  LISTENING_SEVERITY: 'listening_severity',
  CONFIRM_SEVERITY: 'confirm_severity',
  SUBMITTING: 'submitting',
  DONE: 'done',
  HELP: 'help',
};

const AREA = 'Gishari Flower Park';

// ─────────────────────────────────────────────────────────────────────────────
// Date helper
// ─────────────────────────────────────────────────────────────────────────────

function formatReportDate(report) {
  const raw = report.timestamp || report.created_at;
  if (!raw) return '';
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
}

function cleanMsg(msg) {
  return (msg || '').replace(/^(CON|END)\s+/i, '').trim();
}

// ─────────────────────────────────────────────────────────────────────────────
// StatCard
// ─────────────────────────────────────────────────────────────────────────────

function StatCard({ icon: Icon, title, value, subtitle, color }) {
  return (
    <Card style={{ position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', top: -20, right: -20, width: 100, height: 100, borderRadius: '50%', background: color, opacity: 0.1 }} />
      <div style={{ position: 'relative', zIndex: 1 }}>
        <div style={{ width: 40, height: 40, borderRadius: 10, background: color + '20', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
          <Icon size={20} style={{ color }} />
        </div>
        <div style={{ fontSize: 34, fontWeight: 700, color, marginBottom: 4 }}>{value}</div>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, marginBottom: 4 }}>{title}</h3>
        <p className="text-muted" style={{ margin: 0, fontSize: 13 }}>{subtitle}</p>
      </div>
    </Card>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// IVR Voice Conversation Panel
// ─────────────────────────────────────────────────────────────────────────────

function IvrConversationPanel({ lang: propLang, onLangChange, onReportSaved }) {
  // Session language is stored in BOTH a ref (for immediate callbacks) and
  // state (for re-rendering). It is ONLY changed by explicit farmer selection.
  const sessionLangRef = useRef(propLang);
  const [sessionLang, setSessionLang] = useState(propLang);

  const SRClass = getSRClass();
  const synthAvail = !!getSynth();
  const srSupported = !!SRClass;

  const [convState, setConvState] = useState(CONV_STATES.IDLE);
  const [messages, setMessages] = useState([]);
  const [micState, setMicState] = useState('idle'); // idle | listening | denied | error
  const [ttsOn, setTtsOn] = useState(true);
  const [recognized, setRecognized] = useState('');
  const [pendingProblem, setPendingProblem] = useState(null);
  const [pendingSeverity, setPendingSeverity] = useState(null);
  const [textInput, setTextInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [humanRequested, setHumanRequested] = useState(false);
  const [ttsStatus, setTtsStatus] = useState(''); // notice shown when rw TTS unavailable
  const [backendTtsChecked, setBackendTtsChecked] = useState(false);
  const [backendTtsAvailable, setBackendTtsAvailable] = useState(false);

  const recRef = useRef(null);
  const endRef = useRef(null);
  const awaitingRef = useRef(false);

  // Probe backend TTS once on mount
  useEffect(() => {
    (async () => {
      try {
        const r = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: 'test', lang: 'rw' }),
          signal: AbortSignal.timeout(3000),
        });
        const ct = r.headers.get('content-type') || '';
        setBackendTtsAvailable(r.ok && ct.includes('audio'));
      } catch {
        setBackendTtsAvailable(false);
      }
      setBackendTtsChecked(true);
    })();
  }, []);

  // Sync session lang when prop changes (before a call starts)
  useEffect(() => {
    if (convState === CONV_STATES.IDLE) {
      sessionLangRef.current = propLang;
      setSessionLang(propLang);
    }
  }, [propLang, convState]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const changeLang = useCallback((code) => {
    // During a call: update session lang immediately
    sessionLangRef.current = code;
    setSessionLang(code);
    onLangChange?.(code);
    if (ttsStatus && code === 'en') setTtsStatus('');
  }, [onLangChange, ttsStatus]);

  const addMessage = useCallback((role, text) => {
    const time = new Date().toLocaleTimeString(undefined, { timeStyle: 'short' });
    setMessages(msgs => [...msgs, { role, text, time }]);
  }, []);

  /**
   * Say text using the session language. Never uses the wrong-language voice.
   * When rw TTS is unavailable, shows a notice rather than speaking in English.
   */
  const sayText = useCallback(async (text) => {
    const lang = sessionLangRef.current;
    if (!ttsOn) return;
    const result = await speakText(text, lang);
    if (result?.ttsUnavailable && lang === 'rw') {
      setTtsStatus(
        backendTtsAvailable === false
          ? 'Ijwi rya Kinyarwanda ntiritangwa muri iki gikoresho. Igisubizo kirababarira mu nyandiko hasi. Kugira ngo wumve Kinyarwanda, Kinya-Flex TTS igomba gushyirwa mu bigo. [Kinyarwanda voice not available — text shown above. See DEPLOYMENT.md to enable Kinya-Flex TTS.]'
          : 'Ijwi rya Kinyarwanda ryagiye. Reba inyandiko hasi.'
      );
    }
  }, [ttsOn, backendTtsAvailable]);

  const sayAndAdd = useCallback(async (key, ...args) => {
    const lang = sessionLangRef.current;
    const text = promptText(key, lang, ...args);
    addMessage('system', text);
    await sayText(text);
  }, [addMessage, sayText]);

  // ── ASR — language is set to the session language and NEVER changes response lang ──

  const startListening = useCallback(() => {
    if (!SRClass || awaitingRef.current) return;
    stopSpeaking();
    awaitingRef.current = true;
    const rec = new SRClass();
    // ASR lang matches session lang — recognises Kinyarwanda when rw selected
    rec.lang = sessionLangRef.current === 'rw' ? 'rw-RW' : 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    let final = '';
    rec.onstart = () => setMicState('listening');
    rec.onresult = (e) => {
      let interim = '';
      for (const r of e.results) {
        const t = r[0].transcript;
        if (r.isFinal) final += t + ' ';
        else interim = t;
      }
      setRecognized((final + interim).trim());
    };
    rec.onend = () => {
      setMicState('idle');
      awaitingRef.current = false;
      const transcript = final.trim();
      if (transcript) handleSpeechInput(transcript);
      else {
        const noSpeechText = promptText('noSpeech', sessionLangRef.current);
        addMessage('system', noSpeechText);
        sayText(noSpeechText);
      }
    };
    rec.onerror = (e) => {
      awaitingRef.current = false;
      if (e.error === 'not-allowed') setMicState('denied');
      else if (e.error === 'no-speech') {
        setMicState('idle');
        const t = promptText('noSpeech', sessionLangRef.current);
        addMessage('system', t);
        sayText(t);
      } else setMicState('error');
    };
    recRef.current = rec;
    try { rec.start(); } catch { awaitingRef.current = false; setMicState('idle'); }
  }, [SRClass, addMessage, sayText]); // eslint-disable-line react-hooks/exhaustive-deps

  const stopListening = useCallback(() => {
    recRef.current?.stop();
    awaitingRef.current = false;
    setMicState('idle');
  }, []);

  // ── Conversation logic — response language = sessionLangRef.current always ──

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const handleSpeechInput = useCallback(async (transcript) => {
    if (!transcript) return;
    addMessage('user-speech', '🎤 ' + (sessionLangRef.current === 'rw' ? 'Wavuze: ' : 'You said: ') + '"' + transcript + '"');
    setRecognized('');
    await processInput(transcript);
  }, []); // deps added in processInput via closure

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const processInput = useCallback(async (input) => {
    const lang = sessionLangRef.current;
    const lower = input.toLowerCase().trim();

    // ── Global commands (bilingual) ──
    if (['cancel','stop','hang up','goodbye','exit','quit',
         'rangiza','hagarara','reka','murabeho','siga'].some(k => lower.includes(k))) {
      const t = promptText('cancelPrompt', lang);
      addMessage('system', t);
      await sayText(t);
      setConvState(CONV_STATES.IDLE);
      return;
    }
    if (['help','human','agent','person','assistance',
         'ubufasha','umuntu','umuyobozi','saba ubufasha'].some(k => lower.includes(k))) {
      setHumanRequested(true);
      await sayAndAdd('help');
      setConvState(CONV_STATES.HELP);
      return;
    }
    if (['repeat','say again','pardon','what','ongera',
         'ongera uvuge','subirira'].some(k => lower.includes(k))) {
      const last = [...messages].reverse().find(m => m.role === 'system');
      if (last) await sayText(last.text);
      return;
    }

    // ── State-driven input processing ──
    setConvState(prev => {
      if (prev === CONV_STATES.LISTENING_PROBLEM) {
        const match = mapTranscript(input);
        if (!match) {
          const ranked = rankTranscript(input);
          if (ranked.length > 0) {
            const best = ranked[0];
            const displayName = lang === 'rw' ? (best.labelRw || best.label) : best.label;
            const confirmText = lang === 'rw'
              ? `Nabonye ko bishobora kuba: ${displayName}. Ni byo? Vuga yego cyangwa oya.`
              : `I think you might mean: ${best.label}. Is that correct? Say yes or no.`;
            setTimeout(() => {
              setPendingProblem(best);
              addMessage('system', confirmText);
              sayText(confirmText);
            }, 0);
            return CONV_STATES.CONFIRM_PROBLEM;
          }
          setTimeout(() => sayAndAdd('unclear'), 0);
          return CONV_STATES.LISTENING_PROBLEM;
        }
        setPendingProblem(match);
        setTimeout(async () => {
          const displayName = lang === 'rw' ? (match.labelRw || match.label) : match.label;
          const text = promptText('askSeverity', lang, match.label, match.labelRw);
          addMessage('system', text);
          await sayText(text);
          setConvState(CONV_STATES.LISTENING_SEVERITY);
        }, 0);
        return CONV_STATES.LISTENING_SEVERITY;
      }

      if (prev === CONV_STATES.CONFIRM_PROBLEM) {
        const yes = ['yes','yep','correct','right','yego','ni ko','nibyo'].some(k => lower.includes(k));
        if (yes) {
          setTimeout(async () => {
            const text = promptText('askSeverity', lang,
              pendingProblem?.label, pendingProblem?.labelRw);
            addMessage('system', text);
            await sayText(text);
            setConvState(CONV_STATES.LISTENING_SEVERITY);
          }, 0);
          return CONV_STATES.LISTENING_SEVERITY;
        } else {
          setTimeout(() => sayAndAdd('listenProblem'), 0);
          return CONV_STATES.LISTENING_PROBLEM;
        }
      }

      if (prev === CONV_STATES.LISTENING_SEVERITY) {
        const severity = detectSeverity(input);
        if (!severity) {
          const t = lang === 'rw'
            ? 'Vuga bike, hagati, cyangwa bikomeye cyane. [REVIEW]'
            : 'Please say the severity: low, medium, or high.';
          setTimeout(() => { addMessage('system', t); sayText(t); }, 0);
          return CONV_STATES.LISTENING_SEVERITY;
        }
        setPendingSeverity(severity);
        setTimeout(async () => {
          const pLabel = lang === 'rw' ? (pendingProblem?.labelRw || pendingProblem?.label || '') : (pendingProblem?.label || '');
          const sLabel = lang === 'rw' ? severity.labelRw : severity.label;
          const text = promptText('confirmSubmit', lang,
            pendingProblem?.label, severity.label,
            pendingProblem?.labelRw, severity.labelRw);
          addMessage('system', text);
          await sayText(text);
        }, 0);
        return CONV_STATES.CONFIRM_SEVERITY;
      }

      if (prev === CONV_STATES.CONFIRM_SEVERITY) {
        const yes = ['yes','yep','correct','confirm','submit','send',
                     'yego','ni ko','nibyo','egera','ohereza'].some(k => lower.includes(k));
        if (yes) {
          setTimeout(() => submitReport(), 0);
          return CONV_STATES.SUBMITTING;
        } else {
          setTimeout(() => sayAndAdd('listenProblem'), 0);
          setPendingProblem(null);
          setPendingSeverity(null);
          return CONV_STATES.LISTENING_PROBLEM;
        }
      }

      return prev;
    });
  }, [messages, pendingProblem, addMessage, sayText, sayAndAdd]); // eslint-disable-line react-hooks/exhaustive-deps

  const submitReport = useCallback(async () => {
    if (!pendingProblem || !pendingSeverity) return;
    const lang = sessionLangRef.current;
    setSubmitting(true);
    const submitText = promptText('submitting', lang);
    addMessage('system', submitText);
    await sayText(submitText);

    try {
      // Drive the IVR backend through its state machine to create the report
      const sid = 'voice-' + Date.now();
      const h = { 'Content-Type': 'application/json' };
      await fetch('/api/ivr', { method: 'POST', headers: h, body: JSON.stringify({ session_id: sid }) });
      await fetch('/api/ivr', { method: 'POST', headers: h, body: JSON.stringify({ session_id: sid, digit: '1' }) });
      const digit = pendingProblem.digit || '7';
      await fetch('/api/ivr', { method: 'POST', headers: h, body: JSON.stringify({ session_id: sid, digit }) });
      await fetch('/api/ivr', { method: 'POST', headers: h, body: JSON.stringify({ session_id: sid, digit: pendingSeverity.digit }) });
      const finalRes = await fetch('/api/ivr', { method: 'POST', headers: h, body: JSON.stringify({ session_id: sid, digit: '1' }) });
      const finalData = await finalRes.json();
      const reportId = finalData.report?.id || '—';
      const doneText = promptText('done', lang, reportId);
      addMessage('system', doneText);
      await sayText(doneText);
      setConvState(CONV_STATES.DONE);
      onReportSaved?.();
    } catch {
      const errText = lang === 'rw'
        ? 'Raporo ntiyashyikirijwe. Nyamuneka ongera ugerageze cyangwa koresha imbaho hasi.'
        : 'Could not submit the report. Please try again or use the keypad below.';
      addMessage('system', errText);
      await sayText(errText);
      setConvState(CONV_STATES.CONFIRM_SEVERITY);
    } finally {
      setSubmitting(false);
    }
  }, [pendingProblem, pendingSeverity, addMessage, sayText, onReportSaved]);

  const startCall = useCallback(async () => {
    // Lock the session language at the moment the call starts
    const lang = sessionLangRef.current;
    setMessages([]);
    setRecognized('');
    setPendingProblem(null);
    setPendingSeverity(null);
    setHumanRequested(false);
    setTtsStatus('');
    setConvState(CONV_STATES.LISTENING_PROBLEM);
    const welcomeText = promptText('welcome', lang);
    addMessage('system', welcomeText);
    await sayText(welcomeText);
    if (convState !== CONV_STATES.IDLE) return; // guard re-entrance
    const listenText = promptText('listenProblem', lang);
    addMessage('system', listenText);
    await sayText(listenText);
  }, [addMessage, sayText, convState]);

  const handleTextSubmit = (e) => {
    e.preventDefault();
    const val = textInput.trim();
    if (!val) return;
    const lang = sessionLangRef.current;
    addMessage('user', '⌨️ ' + (lang === 'rw' ? 'Wanditse: ' : 'You typed: ') + '"' + val + '"');
    setTextInput('');
    processInput(val);
  };

  const isInCall = convState !== CONV_STATES.IDLE && convState !== CONV_STATES.DONE;
  const isListeningForInput = [CONV_STATES.LISTENING_PROBLEM, CONV_STATES.LISTENING_SEVERITY,
    CONV_STATES.CONFIRM_PROBLEM, CONV_STATES.CONFIRM_SEVERITY].includes(convState);

  return (
    <div>
      {/* Language selector — always visible, explicit session-language lock */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>
          {isInCall ? '🔒 Session language:' : 'Select language:'}
        </span>
        {[['en', 'English'], ['rw', 'Kinyarwanda']].map(([code, label]) => (
          <button key={code} type="button" onClick={() => changeLang(code)}
            style={{ padding: '5px 16px', borderRadius: 20, border: '2px solid', fontSize: 13, cursor: 'pointer', fontWeight: 700, transition: 'all 0.15s',
              borderColor: sessionLang === code ? 'var(--color-primary)' : 'var(--color-border)',
              background: sessionLang === code ? 'var(--color-primary)' : 'transparent',
              color: sessionLang === code ? 'white' : 'var(--color-text)' }}>
            {label} {sessionLang === code && isInCall ? '✓' : ''}
          </button>
        ))}
        <button type="button" title={ttsOn ? 'Mute audio' : 'Enable audio'}
          onClick={() => { setTtsOn(v => !v); if (ttsOn) stopSpeaking(); }}
          style={{ marginLeft: 'auto', padding: '5px 12px', borderRadius: 20, border: '1px solid var(--color-border)', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: ttsOn ? 'var(--color-primary)' : 'var(--color-text-muted)' }}>
          {ttsOn ? <><Volume2 size={15} /> Audio on</> : <><VolumeX size={15} /> Audio off</>}
        </button>
      </div>

      {/* TTS status notices */}
      {!getSynth() && sessionLang === 'en' && (
        <Alert variant="warning" style={{ marginBottom: 10, fontSize: 13 }}>
          Text-to-speech not supported in this browser. Text responses shown only.
        </Alert>
      )}
      {!srSupported && (
        <Alert variant="info" style={{ marginBottom: 10, fontSize: 13 }}>
          Speech recognition is not available in this browser (Chrome/Edge support it). Use text input or keypad.
        </Alert>
      )}
      {micState === 'denied' && (
        <Alert variant="warning" style={{ marginBottom: 10, fontSize: 13 }}>
          <MicOff size={14} /> Microphone permission was denied. Use text input or keypad.
        </Alert>
      )}
      {backendTtsChecked && sessionLang === 'rw' && !backendTtsAvailable && (
        <Alert variant="info" style={{ marginBottom: 10, fontSize: 13 }}>
          <strong>Kinyarwanda TTS (Kinya-Flex):</strong> Not yet configured on this server. All Kinyarwanda responses are shown as text. To enable natural Kinyarwanda speech, see <strong>DEPLOYMENT.md → Kinya-Flex TTS setup</strong>.
        </Alert>
      )}
      {ttsStatus && (
        <Alert variant="info" style={{ marginBottom: 10, fontSize: 13 }}>{ttsStatus}</Alert>
      )}

      {/* Call start */}
      {convState === CONV_STATES.IDLE && (
        <Button onClick={startCall} fullWidth size="lg" style={{ marginBottom: 14 }}>
          <Phone size={20} /> {sessionLang === 'rw' ? 'Tangira ikiganiro cy\'ijwi' : 'Start voice conversation'}
        </Button>
      )}

      {/* Transcript window */}
      {messages.length > 0 && (
        <div style={{ background: 'linear-gradient(145deg,#f8f9fa,#e9ecef)', border: '2px solid #dee2e6', borderRadius: 20, padding: 18, marginBottom: 14, maxHeight: 380, overflowY: 'auto' }}>
          {messages.map((msg, i) => (
            <div key={i} style={{ marginBottom: 10, padding: '10px 14px', borderRadius: 12, fontSize: 14, lineHeight: 1.6,
              background: msg.role === 'system' ? '#fff' : 'linear-gradient(135deg, var(--color-primary), #166534)',
              color: msg.role === 'system' ? 'var(--color-text)' : 'white',
              borderLeft: `4px solid ${msg.role === 'system' ? '#6c757d' : 'var(--color-primary)'}` }}>
              <div style={{ fontSize: 11, fontWeight: 600, opacity: 0.75, marginBottom: 4, display: 'flex', justifyContent: 'space-between' }}>
                <span>{msg.role === 'system' ? '🔊 FloraGuard' : msg.role === 'user-speech' ? '🎤 ' + (sessionLang === 'rw' ? 'Wowe (ijwi)' : 'You (voice)') : '⌨️ ' + (sessionLang === 'rw' ? 'Wowe (inyandiko)' : 'You (text)')}</span>
                <span>{msg.time}</span>
              </div>
              <div>{msg.text}</div>
              {msg.role === 'system' && ttsOn && (
                <button type="button" onClick={() => sayText(msg.text)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)', fontSize: 11, padding: '3px 0 0', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <RefreshCw size={10} /> {sessionLang === 'rw' ? 'Subirira' : 'Repeat'}
                </button>
              )}
            </div>
          ))}
          {recognized && (
            <div style={{ padding: '7px 12px', borderRadius: 10, background: 'rgba(220,38,38,0.08)', border: '1px dashed rgba(220,38,38,0.4)', fontSize: 13, color: '#dc2626', display: 'flex', gap: 8, alignItems: 'center' }}>
              <Mic size={13} /> <em>{sessionLang === 'rw' ? 'Numvise: ' : 'Hearing: '}"{recognized}"</em>
            </div>
          )}
          {micState === 'listening' && (
            <div style={{ textAlign: 'center', padding: 12, background: 'rgba(220,38,38,0.08)', borderRadius: 12, border: '2px solid rgba(220,38,38,0.3)', animation: 'fgPulse 1.5s infinite', marginTop: 8 }}>
              <Mic size={18} style={{ color: '#dc2626', marginRight: 8, verticalAlign: 'middle' }} />
              <strong style={{ color: '#dc2626' }}>{sessionLang === 'rw' ? 'Ndumva… vuga none' : 'Listening… speak now'}</strong>
              <div style={{ fontSize: 12, color: '#dc2626', opacity: 0.75, marginTop: 3 }}>
                {sessionLang === 'rw' ? 'Kanda "Hagarara" igihe urangije kuvuga' : 'Tap Stop when finished speaking'}
              </div>
            </div>
          )}
          {submitting && (
            <div style={{ textAlign: 'center', padding: 12, color: 'var(--color-text-muted)' }}>
              <Loader size={18} style={{ animation: 'fgSpin 0.8s linear infinite', marginRight: 8, verticalAlign: 'middle' }} />
              {sessionLang === 'rw' ? 'Nohereza raporo…' : 'Sending report…'}
            </div>
          )}
          <div ref={endRef} />
        </div>
      )}

      {humanRequested && (
        <Alert variant="info" style={{ marginBottom: 12, fontSize: 13 }}>
          <HelpCircle size={14} />
          {sessionLang === 'rw'
            ? ' Ubufasha bw\'umuntu bwasabwe. Nta wakurikirana uri hano muri iki gikorwa cy\'uburyo. Vugana n\'umuyobozi w\'ubuhinzi wa gari wawe muri bikenewe.'
            : ' Human assistance requested. No live agent is available in this browser simulation. Contact your local agricultural extension office for urgent cases.'}
        </Alert>
      )}

      {/* Controls when in call */}
      {isInCall && !submitting && (
        <>
          {srSupported && micState !== 'denied' && isListeningForInput && (
            <div style={{ marginBottom: 12 }}>
              <button type="button"
                onClick={micState === 'listening' ? stopListening : startListening}
                style={{ width: '100%', padding: '15px 20px', border: 'none', borderRadius: 14, fontWeight: 700, fontSize: 16, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, transition: 'all 0.2s',
                  background: micState === 'listening'
                    ? 'linear-gradient(135deg,#dc2626,#b91c1c)'
                    : 'linear-gradient(135deg,var(--color-primary),#166534)',
                  color: 'white',
                  boxShadow: micState === 'listening'
                    ? '0 0 0 5px rgba(220,38,38,0.2)'
                    : '0 4px 16px rgba(31,111,74,0.3)',
                  animation: micState === 'listening' ? 'fgPulse 1.5s infinite' : 'none' }}>
                {micState === 'listening'
                  ? <><MicOff size={22} /> {sessionLang === 'rw' ? 'Hagarara' : 'Stop listening'}</>
                  : <><Mic size={22} /> {sessionLang === 'rw' ? 'Tangira kuvuga' : 'Start speaking'}</>}
              </button>
              {micState !== 'listening' && (
                <p style={{ textAlign: 'center', margin: '6px 0 0', fontSize: 12, color: 'var(--color-text-muted)' }}>
                  {sessionLang === 'rw'
                    ? 'Sobanura ibyo ubona (urugero: "utudomo tw\'umukara ku mavumba", "umukungugu mweru") [REVIEW]'
                    : 'Describe what you see (e.g. "black spots on the leaves", "white powder", "small insects")'}
                </p>
              )}
            </div>
          )}

          <form onSubmit={handleTextSubmit} style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <MessageSquare size={14} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
              <input type="text" value={textInput} onChange={e => setTextInput(e.target.value)}
                placeholder={sessionLang === 'rw' ? 'Andika igisubizo hano…' : 'Or type your response here…'}
                style={{ width: '100%', padding: '10px 12px 10px 32px', border: '1px solid var(--color-border)', borderRadius: 10, fontSize: 14, background: 'var(--color-bg)', color: 'var(--color-text)', boxSizing: 'border-box' }} />
            </div>
            <button type="submit" disabled={!textInput.trim()}
              style={{ padding: '10px 16px', borderRadius: 10, border: 'none', background: 'var(--color-primary)', color: 'white', fontWeight: 700, cursor: 'pointer' }}>
              <ChevronRight size={18} />
            </button>
          </form>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" onClick={() => { const last = [...messages].reverse().find(m => m.role === 'system'); if (last) sayText(last.text); }}
              style={{ flex: 1, minWidth: 120, padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 10, background: 'transparent', cursor: 'pointer', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, color: 'var(--color-text)' }}>
              <RefreshCw size={14} /> {sessionLang === 'rw' ? 'Subirira' : 'Repeat last'}
            </button>
            <button type="button" onClick={() => setHumanRequested(true)}
              style={{ flex: 1, minWidth: 120, padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 10, background: 'transparent', cursor: 'pointer', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, color: 'var(--color-text)' }}>
              <HelpCircle size={14} /> {sessionLang === 'rw' ? 'Saba ubufasha' : 'Request help'}
            </button>
            <button type="button" onClick={() => { stopSpeaking(); stopListening(); setConvState(CONV_STATES.IDLE); setMessages([]); }}
              style={{ flex: 1, minWidth: 120, padding: '8px 12px', border: '1px solid #dc2626', borderRadius: 10, background: 'transparent', cursor: 'pointer', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, color: '#dc2626' }}>
              <PhoneOff size={14} /> {sessionLang === 'rw' ? 'Rangiza' : 'Hang up'}
            </button>
          </div>
        </>
      )}

      {convState === CONV_STATES.DONE && (
        <Button onClick={() => { setConvState(CONV_STATES.IDLE); setMessages([]); setPendingProblem(null); setPendingSeverity(null); setRecognized(''); setTtsStatus(''); }} fullWidth>
          <Phone size={18} /> {sessionLang === 'rw' ? 'Tangira ikiganiro gishya' : 'Start another call'}
        </Button>
      )}

      {/* Keypad — always available as digit fallback */}
      {isInCall && (
        <details style={{ marginTop: 18 }}>
          <summary style={{ cursor: 'pointer', fontSize: 13, color: 'var(--color-text-muted)', userSelect: 'none', padding: '6px 0' }}>
            {sessionLang === 'rw' ? 'Reba imbaho y\'imibare (uburyo bwa hifashishwa)' : 'Show keypad (alternative digit input)'}
          </summary>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, marginTop: 10 }}>
            {[1,2,3,4,5,6,7,8,9,'*',0,'#'].map(k => (
              <button key={k} onClick={() => processInput(String(k))}
                style={{ height: 50, border: '1px solid var(--color-border)', borderRadius: 10, background: 'var(--color-bg)', fontSize: 20, fontWeight: 700, cursor: 'pointer' }}
                onMouseEnter={e => { e.currentTarget.style.background='var(--color-accent)'; e.currentTarget.style.color='white'; }}
                onMouseLeave={e => { e.currentTarget.style.background=''; e.currentTarget.style.color=''; }}>
                {k}
              </button>
            ))}
          </div>
          <p style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 6 }}>
            1=Spider mite · 2=Thrips · 3=Powdery mildew · 4=Downy mildew · 5=Grey mould · 6=Black spot · 7=Not sure
          </p>
        </details>
      )}

      <style>{`
        @keyframes fgSpin { to { transform:rotate(360deg); } }
        @keyframes fgPulse { 0%,100%{opacity:1;} 50%{opacity:0.65;} }
      `}</style>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main ChannelSimulator
// ─────────────────────────────────────────────────────────────────────────────

export default function ChannelSimulator() {
  const { lang, setLang } = useTranslation();
  const [channel, setChannel] = useState('ussd');
  const [ussdText, setUssdText] = useState('');
  const [ussdResponse, setUssdResponse] = useState(null);
  const [ussdLoading, setUssdLoading] = useState(false);
  const [backendStatus, setBackendStatus] = useState('checking');
  const [channelStats, setChannelStats] = useState(null);
  const [recentReports, setRecentReports] = useState([]);

  useEffect(() => {
    (async () => {
      try {
        const r = await fetch('/api/health');
        if (r.ok) { setBackendStatus('online'); loadChannelStats(); loadRecentReports(); }
        else setBackendStatus('offline');
      } catch { setBackendStatus('offline'); }
    })();
  }, []);

  const loadChannelStats = async () => {
    try {
      const r = await fetch('/api/reports');
      if (!r.ok) return;
      const reps = await r.json();
      const ussd = reps.filter(x => x.input_channel === 'USSD').length;
      const ivr  = reps.filter(x => x.input_channel === 'IVR').length;
      setChannelStats({ ussd, ivr, smartphone: reps.filter(x => x.input_channel === 'SMARTPHONE').length, total: reps.length,
        basicPhonePercent: reps.length > 0 ? Math.round(((ussd+ivr)/reps.length)*100) : 0 });
    } catch { /* silent */ }
  };

  const loadRecentReports = async () => {
    try {
      const [uR, iR] = await Promise.all([
        fetch('/api/reports?input_channel=USSD&limit=5'),
        fetch('/api/reports?input_channel=IVR&limit=5'),
      ]);
      const u = uR.ok ? await uR.json() : [];
      const iv = iR.ok ? await iR.json() : [];
      setRecentReports([...u,...iv]
        .sort((a,b) => new Date(b.timestamp||b.created_at||0)-new Date(a.timestamp||a.created_at||0))
        .slice(0,10));
    } catch { /* silent */ }
  };

  const sendUssd = async (text) => {
    setUssdLoading(true); setUssdResponse(null);
    try {
      const r = await fetch('/api/ussd', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: 'sim-'+Date.now(), text, area: 'Demo area' }) });
      const d = await r.json();
      setUssdResponse(d);
      if (d.report) { loadChannelStats(); loadRecentReports(); }
    } catch { setUssdResponse({ action: 'end', message: 'END Error: Could not connect to backend' }); }
    finally { setUssdLoading(false); }
  };

  const handleUssdInput = (input) => { const t = ussdText ? `${ussdText}*${input}` : input; setUssdText(t); sendUssd(t); };
  const resetUssd = () => { setUssdText(''); setUssdResponse(null); sendUssd(''); };

  return (
    <div style={{ maxWidth: 1400, margin: '0 auto', padding: '24px 24px 48px' }}>
      <div style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
          <div style={{ width: 48, height: 48, borderRadius: 12, background: 'linear-gradient(135deg,var(--color-primary),var(--color-accent))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Phone size={24} style={{ color: 'white' }} />
          </div>
          <h1 style={{ margin: 0 }}>Basic Phone Channels</h1>
        </div>
        <p className="text-muted" style={{ maxWidth: 700 }}>USSD (*XXX#) text-menu reporting and IVR voice conversation for growers with basic phones.</p>
      </div>

      {backendStatus === 'offline' && <Alert variant="error" style={{ marginBottom: 18 }}><AlertCircle size={16} /> Backend offline — start the server.</Alert>}
      {backendStatus === 'online'  && <Alert variant="success" style={{ marginBottom: 18 }}><CheckCircle size={16} /> Backend connected — ready.</Alert>}

      {channelStats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 16, marginBottom: 24 }}>
          <StatCard icon={Smartphone} title="USSD Reports"       value={channelStats.ussd}                             subtitle="Dial *XXX# submissions"                       color="var(--color-primary)" />
          <StatCard icon={Phone}      title="IVR Reports"        value={channelStats.ivr}                              subtitle="Voice call submissions"                       color="var(--color-accent)" />
          <StatCard icon={BarChart3}  title="Basic Phone Access" value={channelStats.basicPhonePercent+'%'}            subtitle={`${channelStats.ussd+channelStats.ivr} of ${channelStats.total} reports`} color="var(--risk-medium)" />
          <StatCard icon={Activity}   title="All Channels"       value={channelStats.total}                            subtitle="Total reports received"                       color="var(--color-text)" />
        </div>
      )}

      <div style={{ display: 'inline-flex', gap: 8, padding: 4, background: 'var(--color-bg)', borderRadius: 12, marginBottom: 20 }}>
        {[['ussd','USSD (*XXX#)',Smartphone,'var(--color-primary)'],['ivr','IVR (Voice Call)',Phone,'var(--color-accent)']].map(([id,label,Icon,color]) => (
          <button key={id} onClick={() => setChannel(id)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 20px', border: 'none', borderRadius: 10, background: channel===id ? color : 'transparent', color: channel===id ? 'white' : 'var(--color-text)', fontWeight: 600, fontSize: 14, cursor: 'pointer', transition: 'all 0.2s' }}>
            <Icon size={18} /> {label}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: recentReports.length > 0 ? '2fr 1fr' : '1fr', gap: 24 }}>
        <div>
          {channel === 'ussd' && (
            <Card style={{ padding: 24 }}>
              <h2 style={{ marginTop: 0, marginBottom: 6 }}>USSD Simulator</h2>
              <p className="text-muted" style={{ marginBottom: 20 }}>Simulate dialing *XXX# on a basic phone.</p>
              {!ussdResponse && <Button onClick={resetUssd} loading={ussdLoading} fullWidth size="lg" disabled={backendStatus!=='online'}><Smartphone size={18} /> Dial *XXX#</Button>}
              {ussdResponse && (
                <>
                  <div style={{ background: 'linear-gradient(135deg,#1a1a1a,#2d2d2d)', border: '3px solid #444', borderRadius: 20, padding: 28, marginBottom: 20, fontFamily: '"Courier New",monospace', fontSize: 16, lineHeight: 1.6, color: '#00ff41', whiteSpace: 'pre-wrap', minHeight: 100 }}>
                    {ussdResponse.message.replace('CON ','').replace('END ','')}
                    {ussdResponse.action==='continue' && <span style={{ animation: 'fgBlink 1s infinite', marginLeft: 4 }}>▊</span>}
                  </div>
                  <style>{`@keyframes fgBlink{0%,49%{opacity:1;}50%,100%{opacity:0;}}`}</style>
                  {ussdResponse.action==='continue' && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10, marginBottom: 12 }}>
                      {[1,2,3,4,5,6,7,8,9,'*',0,'#'].map(n => (
                        <button key={n} onClick={() => handleUssdInput(String(n))} disabled={ussdLoading}
                          style={{ height: 58, border: '2px solid var(--color-border)', borderRadius: 12, background: 'linear-gradient(145deg,#fff,#f8f9fa)', fontSize: 22, fontWeight: 700, cursor: 'pointer' }}
                          onMouseEnter={e => { e.currentTarget.style.background='var(--color-primary)'; e.currentTarget.style.color='white'; }}
                          onMouseLeave={e => { e.currentTarget.style.background='linear-gradient(145deg,#fff,#f8f9fa)'; e.currentTarget.style.color=''; }}>
                          {n}
                        </button>
                      ))}
                    </div>
                  )}
                  {ussdResponse.action==='end' && <><Alert variant="success" style={{ marginBottom: 10 }}><CheckCircle size={15} /> Session completed</Alert><Button onClick={resetUssd} fullWidth>Start New Session</Button></>}
                  {ussdText && <p style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 8 }}>Input: <strong>{ussdText}</strong></p>}
                </>
              )}
            </Card>
          )}

          {channel === 'ivr' && (
            <Card style={{ padding: 24 }}>
              <div style={{ marginBottom: 16 }}>
                <h2 style={{ margin: '0 0 4px' }}>IVR — Voice Conversation</h2>
                <p className="text-muted" style={{ margin: 0, fontSize: 13 }}>
                  Browser-based voice simulation with locked language control. English TTS uses your browser voice. Kinyarwanda TTS requires Kinya-Flex configuration (see DEPLOYMENT.md).
                </p>
              </div>
              <Alert variant="info" style={{ marginBottom: 16, fontSize: 13 }}>
                <strong>Browser simulation only.</strong> A real telephone hotline for farmers on basic phones requires a telephony provider (Africa's Talking, Twilio). That is not configured here.
              </Alert>
              <IvrConversationPanel lang={lang} onLangChange={setLang} onReportSaved={() => { loadChannelStats(); loadRecentReports(); }} />
            </Card>
          )}
        </div>

        {recentReports.length > 0 && (
          <Card style={{ padding: 20, maxHeight: 580, overflowY: 'auto' }}>
            <h3 style={{ marginTop: 0, marginBottom: 12, fontSize: 16 }}>Recent Activity</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recentReports.map(r => {
                const dateStr = formatReportDate(r);
                return (
                  <div key={r.id} style={{ padding: 12, background: 'var(--color-bg)', borderRadius: 10, fontSize: 13, borderLeft: `3px solid ${r.input_channel==='USSD' ? 'var(--color-primary)' : 'var(--color-accent)'}` }}>
                    <div style={{ display: 'flex', gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
                      <Badge variant={r.input_channel==='USSD' ? 'info' : 'warning'} style={{ fontSize: 11 }}>
                        {r.input_channel==='USSD' ? <Smartphone size={11}/> : <Phone size={11}/>} {r.input_channel}
                      </Badge>
                      {r.severity && <Badge variant={r.severity==='high'?'error':r.severity==='medium'?'warning':'default'} style={{ fontSize: 11 }}>{r.severity}</Badge>}
                    </div>
                    <div style={{ fontWeight: 600, marginBottom: 3 }}>{(r.reported_problem||r.problem||'Unknown').replace(/_/g,' ')}</div>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>{r.area}{r.area&&dateStr?' · ':''}{dateStr}</div>
                  </div>
                );
              })}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
