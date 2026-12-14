/**
 * ChannelSimulator — USSD (*XXX#) and IVR (voice) channel testing.
 *
 * IVR mode implements a full browser-based voice conversation:
 *   - Web Speech API SpeechRecognition for mic input (Chrome/Edge)
 *   - SpeechSynthesis for text-to-speech responses
 *   - Local NLP keyword mapping → FloraGuard disease categories
 *   - Conversation state machine (welcome → listen → confirm → submit)
 *   - Falls back gracefully to text input when mic unavailable
 *   - Saves the final report through the existing /api/reports backend
 *   - Keypad still available as an alternative
 *
 * Kinyarwanda: browser speech recognition sends lang='rw-RW' but support
 * is not guaranteed; TTS falls back to English voice with a notice.
 *
 * No paid APIs. No fake recognitions.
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
// Speech API helpers
// ─────────────────────────────────────────────────────────────────────────────

function getSynth() { return typeof speechSynthesis !== 'undefined' ? speechSynthesis : null; }
function getSRClass() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

/** Speak text. Returns a Promise that resolves when utterance ends. */
function speak(text, lang = 'en') {
  const synth = getSynth();
  if (!synth || !text) return Promise.resolve();
  synth.cancel();
  return new Promise((resolve) => {
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = lang === 'rw' ? 'rw-RW' : 'en-US';
    utt.rate = 0.88;
    utt.pitch = 1.05;
    // If rw-RW voice isn't available, Chrome silently falls back to a default.
    utt.onend = resolve;
    utt.onerror = resolve;
    synth.speak(utt);
  });
}

function stopSpeaking() {
  const s = getSynth();
  if (s) s.cancel();
}

// ─────────────────────────────────────────────────────────────────────────────
// NLP — map free-speech descriptions to FloraGuard disease categories
// ─────────────────────────────────────────────────────────────────────────────

const KEYWORD_MAP = [
  // Black spot
  { id: 'black_spot',      label: 'Black spot',            digit: '6', keywords: ['black spot', 'black spots', 'dark spot', 'dark spots', 'black marks', 'spots on leaves', 'spots on the leaves', 'taches noires'] },
  // Downy mildew
  { id: 'downy_mildew',    label: 'Downy mildew',          digit: '4', keywords: ['downy mildew', 'downy', 'fuzzy', 'fuzz', 'purple patch', 'purple spot', 'white underside', 'pale patch', 'utwara', 'uturuhi'] },
  // Powdery mildew
  { id: 'powdery_mildew',  label: 'Powdery mildew',        digit: '3', keywords: ['powdery mildew', 'powdery', 'white powder', 'white coat', 'white coating', 'powder on leaves', 'white leaves', 'white dust', 'poudre blanche'] },
  // Grey mould / Botrytis
  { id: 'grey_mould',      label: 'Grey mould (Botrytis)', digit: '5', keywords: ['grey mould', 'gray mold', 'botrytis', 'mould', 'mold', 'brown flowers', 'rotting', 'rot', 'fuzzy grey', 'grey fuzzy', 'moisissure', 'inenge'] },
  // Spider mite
  { id: 'spider_mite',     label: 'Spider mite',           digit: '1', keywords: ['spider mite', 'mite', 'mites', 'webbing', 'web', 'tiny spider', 'bronze leaves', 'stippling', 'speckled', 'araignée', 'udunyirandaro'] },
  // Thrips
  { id: 'thrips',          label: 'Thrips',                digit: '2', keywords: ['thrips', 'thrip', 'small insect', 'tiny insect', 'insects on flowers', 'insects', 'bugs', 'tiny bug', 'petals streaking', 'silver streak', 'stripes', 'udusiteri'] },
  // Healthy
  { id: 'healthy',         label: 'Healthy',               digit: null, keywords: ['healthy', 'fine', 'looks good', 'no problem', 'normal', 'green leaves', 'strong', 'mzuri', 'nziza'] },
  // Uncertain
  { id: 'uncertain',       label: 'Not sure',              digit: '7', keywords: ['not sure', 'unsure', 'don\'t know', 'do not know', 'cannot tell', 'unknown', 'maybe', 'possibly', 'nzi', 'simbizi'] },
];

/** Map a transcript to the best-matching category, or null if ambiguous. */
function mapTranscript(transcript) {
  if (!transcript) return null;
  const lower = transcript.toLowerCase();
  for (const entry of KEYWORD_MAP) {
    if (entry.keywords.some(kw => lower.includes(kw))) return entry;
  }
  return null;
}

/** Score every category to show partial matches */
function rankTranscript(transcript) {
  if (!transcript) return [];
  const lower = transcript.toLowerCase();
  return KEYWORD_MAP
    .map(e => ({ ...e, score: e.keywords.filter(kw => lower.includes(kw)).length }))
    .filter(e => e.score > 0)
    .sort((a, b) => b.score - a.score);
}

// ─────────────────────────────────────────────────────────────────────────────
// Severity keyword detection
// ─────────────────────────────────────────────────────────────────────────────

function detectSeverity(transcript) {
  const lower = (transcript || '').toLowerCase();
  if (['severe', 'very bad', 'bad', 'high', 'extreme', 'lots of', 'everywhere', 'all leaves'].some(k => lower.includes(k))) return { label: 'High', value: 'high', digit: '3' };
  if (['medium', 'moderate', 'some', 'a few', 'some leaves', 'getting worse'].some(k => lower.includes(k))) return { label: 'Medium', value: 'medium', digit: '2' };
  if (['low', 'mild', 'slight', 'small', 'beginning', 'just started', 'one or two', 'one leaf'].some(k => lower.includes(k))) return { label: 'Low', value: 'low', digit: '1' };
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Conversation state machine (front-end only; backend only called at submit)
// ─────────────────────────────────────────────────────────────────────────────

const CONV_STATES = {
  IDLE: 'idle',
  WELCOME: 'welcome',
  LISTENING_PROBLEM: 'listening_problem',
  CONFIRM_PROBLEM: 'confirm_problem',
  LISTENING_SEVERITY: 'listening_severity',
  CONFIRM_SEVERITY: 'confirm_severity',
  SUBMITTING: 'submitting',
  DONE: 'done',
  HELP: 'help',
};

const AREA = 'Gishari Flower Park'; // matches backend default; could be made configurable

// Prompts per state (English; Kinyarwanda shown as subtitle when lang=rw)
const PROMPTS = {
  welcome: {
    en: 'Hello, welcome to FloraGuard. I will help you report a rose problem. Please describe what you see on your rose plants.',
    rw: 'Muraho, murakaza neza kuri FloraGuard. Nzabafasha gutanga raporo y\'ikibazo cy\'indabyo. Mwumve ibyo mubona ku bihingwa byanyu.',
  },
  listenProblem: {
    en: 'I am listening. Please describe the problem you can see on your rose plant.',
    rw: 'Ndumva. Nyamuneka sobanura ikibazo ubona ku bihingwa by\'indabyo zawe.',
  },
  askSeverity: (problem) => ({
    en: `I understood: ${problem}. How severe is it? You can say low, medium, or high.`,
    rw: `Nabyumvise: ${problem}. Ni bikomeye bingahe? Mwavuga bike, intera, cyangwa bikomeye.`,
  }),
  confirmSubmit: (problem, severity) => ({
    en: `I will submit: ${problem}, severity ${severity}. Say yes to confirm, or say no to change it.`,
    rw: `Nzahindura: ${problem}, bikomeye ${severity}. Vuga yego gutsinda, cyangwa oya guhindura.`,
  }),
  submitting: {
    en: 'Sending your report to FloraGuard. Please wait.',
    rw: 'Noherereza raporo yawe kuri FloraGuard. Nyamuneka tegereza.',
  },
  done: (id) => ({
    en: `Your report number ${id} has been received. Thank you for using FloraGuard. Goodbye.`,
    rw: `Raporo yawe numero ${id} yakirwa. Murakoze gukoresha FloraGuard. Murabeho.`,
  }),
  unclear: {
    en: 'I did not understand. Could you describe what you see more clearly? For example: black spots on the leaves, or white powder on the buds.',
    rw: 'Sibyumvise. Mwashobora gusobanura ibyo mubona neza? Urugero: ibara zijimye ku mavumba, cyangwa umukungugu mweru ku bunono.',
  },
  help: {
    en: 'Human assistance has been requested. No telephone agent is available in this browser simulation. Please contact your local agricultural extension officer directly for urgent cases.',
    rw: 'Ubufasha bw\'umuntu bwasabwe. Nta wakurikirana uri hano muri iki gikorwa. Nyamuneka vugana n\'umuyobozi w\'ubuhinzi wa gari muri bikenewe.',
  },
};

function getPrompt(key, ...args) {
  const p = typeof PROMPTS[key] === 'function' ? PROMPTS[key](...args) : PROMPTS[key];
  return p;
}

// ─────────────────────────────────────────────────────────────────────────────
// Date formatting helper
// ─────────────────────────────────────────────────────────────────────────────

function formatReportDate(report) {
  const raw = report.timestamp || report.created_at;
  if (!raw) return '';
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
}

function cleanMsg(msg) {
  if (!msg) return '';
  return msg.replace(/^(CON|END)\s+/i, '').trim();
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

function IvrConversationPanel({ lang, onLangChange, onReportSaved }) {
  const SRClass = getSRClass();
  const synthAvail = !!getSynth();
  const srSupported = !!SRClass;

  const [convState, setConvState] = useState(CONV_STATES.IDLE);
  const [messages, setMessages] = useState([]);      // { role, text, time }
  const [micState, setMicState] = useState('idle');  // idle | listening | denied | error
  const [ttsOn, setTtsOn] = useState(true);
  const [recognized, setRecognized] = useState('');  // latest recognized text
  const [pendingProblem, setPendingProblem] = useState(null); // { id, label, digit }
  const [pendingSeverity, setPendingSeverity] = useState(null);
  const [textInput, setTextInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [humanRequested, setHumanRequested] = useState(false);
  const [ttsLangNote, setTtsLangNote] = useState('');

  const recRef = useRef(null);
  const endRef = useRef(null);
  const awaitingRef = useRef(false); // prevent concurrent mic sessions

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Check TTS language support when lang changes
  useEffect(() => {
    if (lang !== 'rw') { setTtsLangNote(''); return; }
    const synth = getSynth();
    if (!synth) return;
    const check = () => {
      const voices = synth.getVoices();
      const hasRw = voices.some(v => v.lang.startsWith('rw'));
      setTtsLangNote(hasRw ? '' : 'No Kinyarwanda voice found in your browser. FloraGuard will read responses in English. The on-screen text is in Kinyarwanda.');
    };
    check();
    synth.addEventListener('voiceschanged', check);
    return () => synth.removeEventListener('voiceschanged', check);
  }, [lang]);

  const addMessage = useCallback((role, text) => {
    const time = new Date().toLocaleTimeString(undefined, { timeStyle: 'short' });
    setMessages(msgs => [...msgs, { role, text, time }]);
  }, []);

  const sayAndAdd = useCallback(async (promptKey, ...args) => {
    const prompt = getPrompt(promptKey, ...args);
    const text = prompt[lang] || prompt.en;
    addMessage('system', text);
    if (ttsOn && synthAvail) await speak(text, lang);
  }, [lang, ttsOn, synthAvail, addMessage]);

  // ── Mic ──

  const startListening = useCallback(() => {
    if (!SRClass || awaitingRef.current) return;
    stopSpeaking();
    awaitingRef.current = true;
    const rec = new SRClass();
    rec.lang = lang === 'rw' ? 'rw-RW' : 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    let final = '';
    rec.onstart = () => setMicState('listening');
    rec.onresult = (e) => {
      let interim = '';
      for (const result of e.results) {
        const t = result[0].transcript;
        if (result.isFinal) final += t + ' ';
        else interim = t;
      }
      setRecognized((final + interim).trim());
    };
    rec.onend = () => {
      setMicState('idle');
      awaitingRef.current = false;
      const transcript = final.trim();
      if (transcript) handleSpeechInput(transcript);
    };
    rec.onerror = (e) => {
      awaitingRef.current = false;
      if (e.error === 'not-allowed') setMicState('denied');
      else if (e.error === 'no-speech') {
        setMicState('idle');
        addMessage('system', 'No speech was detected. Please try again or type your response below.');
      } else {
        setMicState('error');
      }
    };
    recRef.current = rec;
    try { rec.start(); } catch { awaitingRef.current = false; setMicState('idle'); }
  }, [SRClass, lang]);  // eslint-disable-line react-hooks/exhaustive-deps

  const stopListening = useCallback(() => {
    recRef.current?.stop();
    awaitingRef.current = false;
    setMicState('idle');
  }, []);

  // ── Conversation logic ──

  const handleSpeechInput = useCallback(async (transcript) => {
    if (!transcript) return;
    addMessage('user-speech', '🎤 You said: "' + transcript + '"');
    setRecognized('');
    await processInput(transcript);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const processInput = useCallback(async (input) => {
    const lower = input.toLowerCase().trim();

    // Global commands
    if (['cancel', 'stop', 'hang up', 'goodbye', 'exit', 'quit'].some(k => lower.includes(k))) {
      addMessage('system', 'Call cancelled. Goodbye.');
      setConvState(CONV_STATES.IDLE);
      return;
    }
    if (['help', 'human', 'agent', 'person', 'assistance'].some(k => lower.includes(k))) {
      setHumanRequested(true);
      await sayAndAdd('help');
      setConvState(CONV_STATES.HELP);
      return;
    }
    if (['repeat', 'say again', 'pardon', 'what', 'could you repeat'].some(k => lower.includes(k))) {
      const last = [...messages].reverse().find(m => m.role === 'system');
      if (last && ttsOn) await speak(last.text, lang);
      return;
    }

    // State-driven logic
    setConvState(prev => {
      if (prev === CONV_STATES.LISTENING_PROBLEM) {
        // Map to disease category
        const match = mapTranscript(input);
        if (!match) {
          const ranked = rankTranscript(input);
          if (ranked.length > 0) {
            const best = ranked[0];
            setTimeout(() => {
              const text = `I think you might mean ${best.label}. Can you confirm? Say yes or no.`;
              setPendingProblem(best);
              addMessage('system', text);
              if (ttsOn && synthAvail) speak(text, lang);
              setConvState(CONV_STATES.CONFIRM_PROBLEM);
            }, 0);
            return CONV_STATES.CONFIRM_PROBLEM;
          }
          setTimeout(() => sayAndAdd('unclear'), 0);
          return CONV_STATES.LISTENING_PROBLEM;
        }
        setPendingProblem(match);
        setTimeout(async () => {
          const p = getPrompt('askSeverity', match.label);
          const text = p[lang] || p.en;
          addMessage('system', text);
          if (ttsOn && synthAvail) await speak(text, lang);
          setConvState(CONV_STATES.LISTENING_SEVERITY);
        }, 0);
        return CONV_STATES.LISTENING_SEVERITY;
      }

      if (prev === CONV_STATES.CONFIRM_PROBLEM) {
        if (['yes', 'yep', 'correct', 'right', 'that is right', 'yego', 'ni ko'].some(k => lower.includes(k))) {
          setTimeout(async () => {
            const p = getPrompt('askSeverity', pendingProblem?.label || '');
            const text = p[lang] || p.en;
            addMessage('system', text);
            if (ttsOn && synthAvail) await speak(text, lang);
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
          const text = 'Please say the severity: low, medium, or high.';
          setTimeout(() => { addMessage('system', text); if (ttsOn && synthAvail) speak(text, lang); }, 0);
          return CONV_STATES.LISTENING_SEVERITY;
        }
        setPendingSeverity(severity);
        setTimeout(async () => {
          const p = getPrompt('confirmSubmit', pendingProblem?.label || '', severity.label);
          const text = p[lang] || p.en;
          addMessage('system', text);
          if (ttsOn && synthAvail) await speak(text, lang);
        }, 0);
        return CONV_STATES.CONFIRM_SEVERITY;
      }

      if (prev === CONV_STATES.CONFIRM_SEVERITY) {
        if (['yes', 'yep', 'correct', 'confirm', 'submit', 'send', 'yego', 'ni ko'].some(k => lower.includes(k))) {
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
  }, [messages, pendingProblem, pendingSeverity, ttsOn, synthAvail, lang, addMessage, sayAndAdd]); // eslint-disable-line react-hooks/exhaustive-deps

  const submitReport = useCallback(async () => {
    if (!pendingProblem || !pendingSeverity) return;
    setSubmitting(true);
    await sayAndAdd('submitting');
    try {
      const form = new FormData();
      form.append('input_channel', 'IVR');
      form.append('area', AREA);
      form.append('problem_type', pendingProblem.id);
      form.append('severity', pendingSeverity.value);
      // POST to /api/reports (the main smartphone endpoint that handles all channels gracefully)
      // The backend also accepts a bare IVR JSON post to /api/ivr; we use reports here because
      // it supports all required fields and returns the full saved record.
      const res = await fetch('/api/ivr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: 'voice-' + Date.now(),
          digit: pendingProblem.digit || '7',
          area: AREA,
          _pre_selected_problem: pendingProblem.id,
          _pre_selected_severity: pendingSeverity.value,
        }),
      });
      // The IVR backend needs us to walk through states; use a fresh session instead
      // that pre-selects problem and severity via three sequential digit calls.
      const sid = 'voice-' + Date.now();
      const ct = 'application/json';
      // 1. Welcome
      await fetch('/api/ivr', { method: 'POST', headers: { 'Content-Type': ct }, body: JSON.stringify({ session_id: sid }) });
      // 2. Report (digit 1)
      await fetch('/api/ivr', { method: 'POST', headers: { 'Content-Type': ct }, body: JSON.stringify({ session_id: sid, digit: '1' }) });
      // 3. Problem digit
      if (pendingProblem.digit) {
        await fetch('/api/ivr', { method: 'POST', headers: { 'Content-Type': ct }, body: JSON.stringify({ session_id: sid, digit: pendingProblem.digit }) });
      } else {
        await fetch('/api/ivr', { method: 'POST', headers: { 'Content-Type': ct }, body: JSON.stringify({ session_id: sid, digit: '7' }) });
      }
      // 4. Severity digit
      await fetch('/api/ivr', { method: 'POST', headers: { 'Content-Type': ct }, body: JSON.stringify({ session_id: sid, digit: pendingSeverity.digit }) });
      // 5. Area digit 1
      const finalRes = await fetch('/api/ivr', { method: 'POST', headers: { 'Content-Type': ct }, body: JSON.stringify({ session_id: sid, digit: '1' }) });
      const finalData = await finalRes.json();
      const reportId = finalData.report?.id || '—';
      const p = getPrompt('done', reportId);
      const text = p[lang] || p.en;
      addMessage('system', text);
      if (ttsOn && synthAvail) await speak(text, lang);
      setConvState(CONV_STATES.DONE);
      onReportSaved?.();
    } catch {
      const errText = 'Could not submit the report. Please try again or use the keypad below.';
      addMessage('system', errText);
      if (ttsOn && synthAvail) speak(errText, lang);
      setConvState(CONV_STATES.CONFIRM_SEVERITY);
    } finally {
      setSubmitting(false);
    }
  }, [pendingProblem, pendingSeverity, lang, ttsOn, synthAvail, addMessage, sayAndAdd, onReportSaved]);

  // ── Start the voice call ──

  const startCall = useCallback(async () => {
    setMessages([]);
    setRecognized('');
    setPendingProblem(null);
    setPendingSeverity(null);
    setHumanRequested(false);
    setConvState(CONV_STATES.WELCOME);
    await sayAndAdd('welcome');
    setConvState(CONV_STATES.LISTENING_PROBLEM);
    addMessage('system', getPrompt('listenProblem')[lang] || getPrompt('listenProblem').en);
    if (ttsOn && synthAvail) await speak(getPrompt('listenProblem')[lang] || getPrompt('listenProblem').en, lang);
  }, [lang, ttsOn, synthAvail, sayAndAdd, addMessage]);

  const handleTextSubmit = (e) => {
    e.preventDefault();
    const val = textInput.trim();
    if (!val) return;
    addMessage('user', '⌨️ You typed: "' + val + '"');
    setTextInput('');
    processInput(val);
  };

  const isInCall = convState !== CONV_STATES.IDLE && convState !== CONV_STATES.DONE;
  const isListeningForInput = convState === CONV_STATES.LISTENING_PROBLEM ||
    convState === CONV_STATES.LISTENING_SEVERITY ||
    convState === CONV_STATES.CONFIRM_PROBLEM ||
    convState === CONV_STATES.CONFIRM_SEVERITY;

  return (
    <div>
      {/* Language + TTS controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Language:</span>
        {['en', 'rw'].map(code => (
          <button key={code} type="button" onClick={() => onLangChange(code)}
            style={{ padding: '4px 14px', borderRadius: 8, border: '1px solid var(--color-border)', fontSize: 13, cursor: 'pointer', fontWeight: lang === code ? 700 : 400, background: lang === code ? 'var(--color-primary)' : 'transparent', color: lang === code ? 'white' : 'var(--color-text)' }}>
            {code === 'en' ? 'English' : 'Kinyarwanda'}
          </button>
        ))}
        <button type="button" title={ttsOn ? 'Mute spoken responses' : 'Enable spoken responses'} onClick={() => { setTtsOn(v => !v); if (ttsOn) stopSpeaking(); }}
          style={{ marginLeft: 'auto', padding: 8, borderRadius: 8, border: '1px solid var(--color-border)', background: 'transparent', cursor: 'pointer', color: ttsOn ? 'var(--color-primary)' : 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
          {ttsOn ? <><Volume2 size={16} /> Audio on</> : <><VolumeX size={16} /> Audio off</>}
        </button>
      </div>

      {/* Capability notices */}
      {!synthAvail && (
        <Alert variant="warning" style={{ marginBottom: 12, fontSize: 13 }}>
          Text-to-speech is not supported in this browser. Responses are shown as text only.
        </Alert>
      )}
      {!srSupported && (
        <Alert variant="info" style={{ marginBottom: 12, fontSize: 13 }}>
          Speech recognition is not available in this browser (Chrome and Edge support it). Use the text input or keypad below to respond.
        </Alert>
      )}
      {micState === 'denied' && (
        <Alert variant="warning" style={{ marginBottom: 12, fontSize: 13 }}>
          <MicOff size={15} /> Microphone permission was denied. Use the text input or keypad to respond.
        </Alert>
      )}
      {ttsLangNote && (
        <Alert variant="info" style={{ marginBottom: 12, fontSize: 13 }}>
          {ttsLangNote}
        </Alert>
      )}

      {/* Call start */}
      {convState === CONV_STATES.IDLE && (
        <Button onClick={startCall} fullWidth size="lg" style={{ marginBottom: 16 }}>
          <Phone size={20} /> Start voice conversation
        </Button>
      )}

      {/* Transcript window */}
      {messages.length > 0 && (
        <div style={{ background: 'linear-gradient(145deg, #f8f9fa, #e9ecef)', border: '2px solid #dee2e6', borderRadius: 20, padding: 20, marginBottom: 16, maxHeight: 380, overflowY: 'auto' }}>
          {messages.map((msg, i) => (
            <div key={i} style={{ marginBottom: 12, padding: '10px 14px', borderRadius: 12, background: msg.role === 'system' ? '#fff' : 'linear-gradient(135deg, var(--color-primary), #166534)', color: msg.role === 'system' ? 'var(--color-text)' : 'white', fontSize: 14, borderLeft: `4px solid ${msg.role === 'system' ? '#6c757d' : 'var(--color-primary)'}` }}>
              <div style={{ fontSize: 11, fontWeight: 600, opacity: 0.75, marginBottom: 5, display: 'flex', justifyContent: 'space-between' }}>
                <span>{msg.role === 'system' ? '🔊 FloraGuard' : msg.role === 'user-speech' ? '🎤 You (voice)' : '⌨️ You (text)'}</span>
                <span>{msg.time}</span>
              </div>
              <div style={{ lineHeight: 1.6 }}>{msg.text}</div>
              {msg.role === 'system' && ttsOn && synthAvail && (
                <button type="button" onClick={() => speak(msg.text, lang)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)', fontSize: 11, padding: '4px 0 0', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <RefreshCw size={10} /> Repeat aloud
                </button>
              )}
            </div>
          ))}
          {/* Live interim recognition feedback */}
          {recognized && (
            <div style={{ padding: '8px 14px', borderRadius: 10, background: 'rgba(220,38,38,0.08)', border: '1px dashed rgba(220,38,38,0.4)', fontSize: 13, color: '#dc2626', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Mic size={14} /> <em>Hearing: "{recognized}"</em>
            </div>
          )}
          {/* Listening pulse */}
          {micState === 'listening' && (
            <div style={{ textAlign: 'center', padding: 14, background: 'rgba(220,38,38,0.08)', borderRadius: 12, border: '2px solid rgba(220,38,38,0.3)', animation: 'fgPulse 1.5s infinite' }}>
              <Mic size={20} style={{ color: '#dc2626', verticalAlign: 'middle', marginRight: 8 }} />
              <strong style={{ color: '#dc2626' }}>Listening… speak now</strong>
              <div style={{ fontSize: 12, color: '#dc2626', opacity: 0.75, marginTop: 4 }}>Tap "Stop listening" when you have finished speaking</div>
            </div>
          )}
          {submitting && (
            <div style={{ textAlign: 'center', padding: 14, color: 'var(--color-text-muted)' }}>
              <Loader size={20} style={{ animation: 'fgSpin 0.8s linear infinite', marginRight: 8, verticalAlign: 'middle' }} /> Sending report…
            </div>
          )}
          <div ref={endRef} />
        </div>
      )}

      {/* Human assistance notice */}
      {humanRequested && (
        <Alert variant="info" style={{ marginBottom: 14, fontSize: 13 }}>
          <HelpCircle size={15} /> Your request for human assistance has been recorded. <strong>No telephone agent is available in this browser simulation.</strong> For urgent cases, please contact your local agricultural extension office directly.
        </Alert>
      )}

      {/* Interaction controls */}
      {isInCall && !submitting && (
        <>
          {/* Primary mic button */}
          {srSupported && micState !== 'denied' && isListeningForInput && (
            <div style={{ marginBottom: 14 }}>
              <button type="button"
                onClick={micState === 'listening' ? stopListening : startListening}
                style={{ width: '100%', padding: '16px 20px', border: 'none', borderRadius: 14, fontWeight: 700, fontSize: 16, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, background: micState === 'listening' ? 'linear-gradient(135deg,#dc2626,#b91c1c)' : 'linear-gradient(135deg, var(--color-primary), #166534)', color: 'white', boxShadow: micState === 'listening' ? '0 0 0 5px rgba(220,38,38,0.2)' : '0 4px 16px rgba(31,111,74,0.3)', transition: 'all 0.2s', animation: micState === 'listening' ? 'fgPulse 1.5s infinite' : 'none' }}>
                {micState === 'listening' ? <><MicOff size={22} /> Stop listening</> : <><Mic size={22} /> Start speaking</>}
              </button>
              {micState !== 'listening' && (
                <p style={{ textAlign: 'center', margin: '8px 0 0', fontSize: 12, color: 'var(--color-text-muted)' }}>
                  Describe what you see (e.g. "black spots on the leaves", "white powder", "small insects")
                </p>
              )}
            </div>
          )}

          {/* Text input fallback */}
          <form onSubmit={handleTextSubmit} style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <MessageSquare size={15} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
              <input type="text" value={textInput} onChange={e => setTextInput(e.target.value)}
                placeholder={isListeningForInput ? 'Or type your response here…' : 'Type here…'}
                style={{ width: '100%', padding: '10px 12px 10px 34px', border: '1px solid var(--color-border)', borderRadius: 10, fontSize: 14, background: 'var(--color-bg)', color: 'var(--color-text)', boxSizing: 'border-box' }} />
            </div>
            <button type="submit" disabled={!textInput.trim()}
              style={{ padding: '10px 18px', borderRadius: 10, border: 'none', background: 'var(--color-primary)', color: 'white', fontWeight: 600, cursor: 'pointer', fontSize: 14 }}>
              <ChevronRight size={18} />
            </button>
          </form>

          {/* Action row */}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {messages.length > 0 && (
              <button type="button" onClick={() => { const last = [...messages].reverse().find(m => m.role === 'system'); if (last && ttsOn) speak(last.text, lang); }}
                style={{ flex: 1, minWidth: 130, padding: '9px 14px', border: '1px solid var(--color-border)', borderRadius: 10, background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 13, color: 'var(--color-text)' }}>
                <RefreshCw size={15} /> Repeat last
              </button>
            )}
            <button type="button" onClick={() => setHumanRequested(true)}
              style={{ flex: 1, minWidth: 130, padding: '9px 14px', border: '1px solid var(--color-border)', borderRadius: 10, background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 13, color: 'var(--color-text)' }}>
              <HelpCircle size={15} /> Request assistance
            </button>
            <button type="button" onClick={() => { stopSpeaking(); stopListening(); setConvState(CONV_STATES.IDLE); setMessages([]); }}
              style={{ flex: 1, minWidth: 130, padding: '9px 14px', border: '1px solid #dc2626', borderRadius: 10, background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 13, color: '#dc2626' }}>
              <PhoneOff size={15} /> Hang up
            </button>
          </div>
        </>
      )}

      {convState === CONV_STATES.DONE && (
        <Button onClick={() => { setConvState(CONV_STATES.IDLE); setMessages([]); setPendingProblem(null); setPendingSeverity(null); setRecognized(''); }} fullWidth>
          <Phone size={18} /> Start another call
        </Button>
      )}

      {/* Keypad (always available as fallback when in call) */}
      {isInCall && (
        <details style={{ marginTop: 20 }}>
          <summary style={{ cursor: 'pointer', fontSize: 13, color: 'var(--color-text-muted)', userSelect: 'none', padding: '8px 0' }}>
            Show keypad (alternative digit input)
          </summary>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10, marginTop: 12 }}>
            {[1,2,3,4,5,6,7,8,9,'*',0,'#'].map(k => (
              <button key={k} onClick={() => processInput(String(k))}
                style={{ height: 52, border: '1px solid var(--color-border)', borderRadius: 10, background: 'var(--color-bg)', fontSize: 20, fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s' }}
                onMouseEnter={e => { e.currentTarget.style.background='var(--color-accent)'; e.currentTarget.style.color='white'; }}
                onMouseLeave={e => { e.currentTarget.style.background=''; e.currentTarget.style.color=''; }}>
                {k}
              </button>
            ))}
          </div>
          <p style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 8 }}>
            Keypad: 1=Spider mite, 2=Thrips, 3=Powdery mildew, 4=Downy mildew, 5=Grey mould, 6=Black spot, 7=Not sure
          </p>
        </details>
      )}

      <style>{`
        @keyframes fgSpin { to { transform: rotate(360deg); } }
        @keyframes fgPulse { 0%,100% { opacity:1; } 50% { opacity:0.65; } }
      `}</style>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main ChannelSimulator component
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
      const ivr = reps.filter(x => x.input_channel === 'IVR').length;
      setChannelStats({ ussd, ivr, smartphone: reps.filter(x => x.input_channel === 'SMARTPHONE').length, total: reps.length, basicPhonePercent: reps.length > 0 ? Math.round(((ussd + ivr) / reps.length) * 100) : 0 });
    } catch { /* silent */ }
  };

  const loadRecentReports = async () => {
    try {
      const [uR, iR] = await Promise.all([fetch('/api/reports?input_channel=USSD&limit=5'), fetch('/api/reports?input_channel=IVR&limit=5')]);
      const u = uR.ok ? await uR.json() : [];
      const iv = iR.ok ? await iR.json() : [];
      setRecentReports([...u, ...iv].sort((a, b) => new Date(b.timestamp || b.created_at || 0) - new Date(a.timestamp || a.created_at || 0)).slice(0, 10));
    } catch { /* silent */ }
  };

  const sendUssd = async (text) => {
    setUssdLoading(true); setUssdResponse(null);
    try {
      const r = await fetch('/api/ussd', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session_id: 'sim-' + Date.now(), text, area: 'Demo area' }) });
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
      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
          <div style={{ width: 48, height: 48, borderRadius: 12, background: 'linear-gradient(135deg, var(--color-primary), var(--color-accent))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Phone size={24} style={{ color: 'white' }} />
          </div>
          <h1 style={{ margin: 0 }}>Basic Phone Channels</h1>
        </div>
        <p className="text-muted" style={{ maxWidth: 700 }}>
          USSD (*XXX#) text-menu reporting and IVR voice conversation for growers with basic phones.
        </p>
      </div>

      {/* Backend status */}
      {backendStatus === 'offline' && <Alert variant="error" style={{ marginBottom: 20 }}><AlertCircle size={18} /> Backend offline — start the server to enable testing.</Alert>}
      {backendStatus === 'online' && <Alert variant="success" style={{ marginBottom: 20 }}><CheckCircle size={18} /> Backend connected — ready.</Alert>}

      {/* Stats */}
      {channelStats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 18, marginBottom: 28 }}>
          <StatCard icon={Smartphone} title="USSD Reports" value={channelStats.ussd} subtitle="Dial *XXX# submissions" color="var(--color-primary)" />
          <StatCard icon={Phone} title="IVR Reports" value={channelStats.ivr} subtitle="Voice call submissions" color="var(--color-accent)" />
          <StatCard icon={BarChart3} title="Basic Phone Access" value={channelStats.basicPhonePercent + '%'} subtitle={`${channelStats.ussd + channelStats.ivr} of ${channelStats.total} reports`} color="var(--risk-medium)" />
          <StatCard icon={Activity} title="All Channels" value={channelStats.total} subtitle="Total reports received" color="var(--color-text)" />
        </div>
      )}

      {/* Channel tabs */}
      <div style={{ display: 'inline-flex', gap: 8, padding: 4, background: 'var(--color-bg)', borderRadius: 12, marginBottom: 20 }}>
        {[['ussd', 'USSD (*XXX#)', Smartphone, 'var(--color-primary)'], ['ivr', 'IVR (Voice Call)', Phone, 'var(--color-accent)']].map(([id, label, Icon, color]) => (
          <button key={id} onClick={() => setChannel(id)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 20px', border: 'none', borderRadius: 10, background: channel === id ? color : 'transparent', color: channel === id ? 'white' : 'var(--color-text)', fontWeight: 600, fontSize: 14, cursor: 'pointer', transition: 'all 0.2s' }}>
            <Icon size={18} /> {label}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: recentReports.length > 0 ? '2fr 1fr' : '1fr', gap: 24 }}>
        <div>
          {/* ── USSD ── */}
          {channel === 'ussd' && (
            <Card style={{ padding: 24 }}>
              <h2 style={{ marginTop: 0, marginBottom: 6 }}>USSD Simulator</h2>
              <p className="text-muted" style={{ marginBottom: 20 }}>Simulate dialing *XXX# on a basic phone.</p>
              {!ussdResponse && <Button onClick={resetUssd} loading={ussdLoading} fullWidth size="lg" disabled={backendStatus !== 'online'}><Smartphone size={18} /> Dial *XXX#</Button>}
              {ussdResponse && (
                <>
                  <div style={{ background: 'linear-gradient(135deg,#1a1a1a,#2d2d2d)', border: '3px solid #444', borderRadius: 20, padding: 28, marginBottom: 20, fontFamily: '"Courier New",monospace', fontSize: 16, lineHeight: 1.6, color: '#00ff41', whiteSpace: 'pre-wrap', minHeight: 120 }}>
                    {ussdResponse.message.replace('CON ', '').replace('END ', '')}
                    {ussdResponse.action === 'continue' && <span style={{ animation: 'fgBlink 1s infinite', marginLeft: 4 }}>▊</span>}
                  </div>
                  <style>{`@keyframes fgBlink{0%,49%{opacity:1;}50%,100%{opacity:0;}}`}</style>
                  {ussdResponse.action === 'continue' && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10, marginBottom: 14 }}>
                      {[1,2,3,4,5,6,7,8,9,'*',0,'#'].map(n => (
                        <button key={n} onClick={() => handleUssdInput(String(n))} disabled={ussdLoading}
                          style={{ height: 60, border: '2px solid var(--color-border)', borderRadius: 12, background: 'linear-gradient(145deg,#fff,#f8f9fa)', fontSize: 22, fontWeight: 700, cursor: 'pointer' }}
                          onMouseEnter={e => { e.currentTarget.style.background='var(--color-primary)'; e.currentTarget.style.color='white'; }}
                          onMouseLeave={e => { e.currentTarget.style.background='linear-gradient(145deg,#fff,#f8f9fa)'; e.currentTarget.style.color=''; }}>
                          {n}
                        </button>
                      ))}
                    </div>
                  )}
                  {ussdResponse.action === 'end' && <><Alert variant="success" style={{ marginBottom: 12 }}><CheckCircle size={16} /> Session completed</Alert><Button onClick={resetUssd} fullWidth>Start New Session</Button></>}
                  {ussdText && <p style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 10 }}>Input: <strong>{ussdText}</strong></p>}
                </>
              )}
            </Card>
          )}

          {/* ── IVR voice ── */}
          {channel === 'ivr' && (
            <Card style={{ padding: 24 }}>
              <div style={{ marginBottom: 18 }}>
                <h2 style={{ margin: '0 0 4px' }}>IVR — Voice Conversation</h2>
                <p className="text-muted" style={{ margin: 0, fontSize: 14 }}>
                  A real browser-based voice call. FloraGuard will speak to you and listen to your answers.
                </p>
              </div>
              <Alert variant="info" style={{ marginBottom: 18, fontSize: 13 }}>
                <strong>Browser simulation only.</strong> A real telephone hotline for farmers on basic mobile phones requires an external telephony provider (Africa's Talking, Twilio). That is not configured here. This simulation works fully in your browser with no paid services.
              </Alert>
              <IvrConversationPanel
                lang={lang}
                onLangChange={setLang}
                onReportSaved={() => { loadChannelStats(); loadRecentReports(); }}
              />
            </Card>
          )}
        </div>

        {/* Recent Activity */}
        {recentReports.length > 0 && (
          <Card style={{ padding: 20, maxHeight: 580, overflowY: 'auto' }}>
            <h3 style={{ marginTop: 0, marginBottom: 14, fontSize: 16 }}>Recent Activity</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recentReports.map(r => {
                const dateStr = formatReportDate(r);
                const problemLabel = (r.reported_problem || r.problem || 'Unknown').replace(/_/g, ' ');
                return (
                  <div key={r.id} style={{ padding: 12, background: 'var(--color-bg)', borderRadius: 10, fontSize: 13, borderLeft: `3px solid ${r.input_channel === 'USSD' ? 'var(--color-primary)' : 'var(--color-accent)'}` }}>
                    <div style={{ display: 'flex', gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
                      <Badge variant={r.input_channel === 'USSD' ? 'info' : 'warning'} style={{ fontSize: 11 }}>
                        {r.input_channel === 'USSD' ? <Smartphone size={11} /> : <Phone size={11} />} {r.input_channel}
                      </Badge>
                      {(r.severity) && <Badge variant={r.severity === 'high' ? 'error' : r.severity === 'medium' ? 'warning' : 'default'} style={{ fontSize: 11 }}>{r.severity}</Badge>}
                    </div>
                    <div style={{ fontWeight: 600, marginBottom: 3 }}>{problemLabel}</div>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>
                      {r.area}{r.area && dateStr ? ' · ' : ''}{dateStr}
                    </div>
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
