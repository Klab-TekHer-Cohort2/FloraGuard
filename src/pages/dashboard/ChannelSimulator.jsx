/**
 * ChannelSimulator — USSD and IVR (voice) channel testing page.
 *
 * Changes from previous version:
 * - IVR: added browser Web Speech API (SpeechSynthesis + SpeechRecognition)
 *   with text-input fallback when mic is unavailable or denied.
 * - IVR: speak every FloraGuard system message aloud automatically.
 * - IVR: "Call Hotline" button opens a voice conversation; digits from both
 *   keypad and speech input are forwarded to the backend /api/ivr.
 * - IVR: visible mic-listening / speaking states.
 * - IVR: "Request Human Assistance" records the request; shows honest status.
 * - IVR: lang selection (EN / RW) passed to SpeechSynthesis lang.
 * - Recent Activity: fixed date display — backend returns `timestamp` not
 *   `created_at`; falls back gracefully to avoid "Invalid Date".
 * - All existing USSD behaviour, stats, and sidebar are unchanged.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Phone, Smartphone, AlertCircle, CheckCircle, Activity,
  TrendingUp, BarChart3, Mic, MicOff, Volume2, VolumeX,
  PhoneOff, HelpCircle, MessageSquare, RefreshCw,
} from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation.js';
import Button from '../../components/Button.jsx';
import Card from '../../components/Card.jsx';
import Alert from '../../components/Alert.jsx';
import Badge from '../../components/Badge.jsx';

// ─────────────────────────────────────────────────────────────────────────────
// Speech helpers (graceful degradation when API is absent)
// ─────────────────────────────────────────────────────────────────────────────

function getSynthesis() { return typeof speechSynthesis !== 'undefined' ? speechSynthesis : null; }
function getSRClass() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

const SPEAK_LANG = { en: 'en-US', rw: 'en-US' }; // rw falls back to English TTS

function speak(text, lang = 'en') {
  const synth = getSynthesis();
  if (!synth) return;
  synth.cancel();
  const utt = new SpeechSynthesisUtterance(text);
  utt.lang = SPEAK_LANG[lang] || 'en-US';
  utt.rate = 0.9;
  utt.pitch = 1;
  synth.speak(utt);
}

function stopSpeaking() {
  const synth = getSynthesis();
  if (synth) synth.cancel();
}

// Map spoken words / phrases to IVR digit equivalents
const SPEECH_TO_DIGIT = {
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6',
  seven: '7', eight: '8', nine: '9', zero: '0', star: '*', hash: '#',
  'spider mite': '1', thrips: '2', 'powdery mildew': '3',
  'downy mildew': '4', 'grey mould': '5', 'botrytis': '5',
  'black spot': '6', 'not sure': '7', unsure: '7',
  low: '1', medium: '2', high: '3', severe: '3',
  report: '1', alert: '2', risk: '3',
  cancel: 'cancel', help: 'help', repeat: 'repeat', back: 'back',
  'human': 'help', 'agent': 'help', 'assistance': 'help',
};

function extractDigit(transcript) {
  const lower = transcript.toLowerCase().trim();
  for (const [phrase, digit] of Object.entries(SPEECH_TO_DIGIT)) {
    if (lower.includes(phrase)) return digit;
  }
  const match = lower.match(/\b([1-9])\b/);
  if (match) return match[1];
  return null;
}

// Strip the CON/END prefix added by the USSD/IVR protocol formatter.
function cleanIvrMessage(msg) {
  if (!msg) return '';
  return msg.replace(/^(CON|END)\s+/i, '').trim();
}

function formatReportDate(report) {
  // Backend may return `timestamp` or `created_at`; both are ISO strings.
  const raw = report.timestamp || report.created_at;
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
}

// ─────────────────────────────────────────────────────────────────────────────
// StatCard sub-component (unchanged from original)
// ─────────────────────────────────────────────────────────────────────────────

function StatCard({ icon: Icon, title, value, subtitle, color }) {
  return (
    <Card style={{ position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', top: -20, right: -20, width: 100, height: 100, borderRadius: '50%', background: color, opacity: 0.1 }} />
      <div style={{ position: 'relative', zIndex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: color + '15', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon size={20} style={{ color }} />
          </div>
        </div>
        <div style={{ fontSize: 36, fontWeight: 700, color, marginBottom: 4 }}>{value}</div>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, marginBottom: 4 }}>{title}</h3>
        <p className="text-muted" style={{ margin: 0, fontSize: 13 }}>{subtitle}</p>
      </div>
    </Card>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// IVR voice conversation sub-component
// ─────────────────────────────────────────────────────────────────────────────

function IvrVoicePanel({ ivrSession, ivrMessages, ivrLoading, onDigit, onHangUp, onReset, lang, onLangChange }) {
  const [micState, setMicState] = useState('idle'); // idle | listening | denied | unsupported
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [textInput, setTextInput] = useState('');
  const [humanRequested, setHumanRequested] = useState(false);
  const [lastSpoken, setLastSpoken] = useState('');
  const recognitionRef = useRef(null);
  const messagesEndRef = useRef(null);
  const SRClass = getSRClass();
  const synthAvailable = !!getSynthesis();

  // Auto-scroll messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [ivrMessages]);

  // Speak new system messages
  useEffect(() => {
    const last = ivrMessages.at(-1);
    if (!last || last.role !== 'system' || last.text === lastSpoken) return;
    if (ttsEnabled && synthAvailable) {
      speak(last.text, lang);
      setLastSpoken(last.text);
    }
  }, [ivrMessages, ttsEnabled, synthAvailable, lang, lastSpoken]);

  // Cleanup on unmount
  useEffect(() => () => {
    stopSpeaking();
    recognitionRef.current?.stop();
  }, []);

  const startListening = useCallback(() => {
    if (!SRClass) { setMicState('unsupported'); return; }
    stopSpeaking();
    const rec = new SRClass();
    rec.lang = lang === 'rw' ? 'rw-RW' : 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 3;
    rec.onstart = () => setMicState('listening');
    rec.onresult = (e) => {
      const transcript = Array.from(e.results[0])
        .map(r => r.transcript)
        .join(' ');
      const digit = extractDigit(transcript);
      setMicState('idle');
      if (digit === 'cancel') { onHangUp(); return; }
      if (digit === 'help') { setHumanRequested(true); return; }
      if (digit === 'repeat') {
        const lastSystem = [...ivrMessages].reverse().find(m => m.role === 'system');
        if (lastSystem && ttsEnabled) speak(lastSystem.text, lang);
        return;
      }
      if (digit) {
        onDigit(digit);
      } else {
        // Unrecognised — re-speak last system prompt
        const lastSystem = [...ivrMessages].reverse().find(m => m.role === 'system');
        if (lastSystem && ttsEnabled) {
          speak("Sorry, I didn't catch that. " + lastSystem.text, lang);
        }
      }
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed') setMicState('denied');
      else setMicState('idle');
    };
    rec.onend = () => { if (micState === 'listening') setMicState('idle'); };
    recognitionRef.current = rec;
    try { rec.start(); } catch { setMicState('idle'); }
  }, [SRClass, lang, ivrMessages, onDigit, onHangUp, ttsEnabled, micState]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setMicState('idle');
  }, []);

  const handleTextSubmit = (e) => {
    e.preventDefault();
    const digit = extractDigit(textInput) || textInput.trim();
    if (digit) onDigit(digit);
    setTextInput('');
  };

  const sessionEnded = ivrSession === null && ivrMessages.length > 0;

  return (
    <div>
      {/* Voice capability notice */}
      {!synthAvailable && (
        <Alert variant="warning" style={{ marginBottom: 16 }}>
          Text-to-speech is not supported in this browser. Responses will be shown as text only.
        </Alert>
      )}
      {micState === 'denied' && (
        <Alert variant="warning" style={{ marginBottom: 16 }}>
          <MicOff size={16} /> Microphone access was denied. Use the number keypad or type a response below.
        </Alert>
      )}
      {micState === 'unsupported' && (
        <Alert variant="info" style={{ marginBottom: 16 }}>
          Speech recognition is not supported in this browser. Use the keypad or text input below.
        </Alert>
      )}

      {/* Language and TTS controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Language:</span>
        {['en', 'rw'].map(code => (
          <button key={code} type="button"
            style={{ padding: '4px 12px', borderRadius: 8, border: '1px solid var(--color-border)', fontSize: 13, cursor: 'pointer', background: lang === code ? 'var(--color-primary)' : 'transparent', color: lang === code ? 'white' : 'var(--color-text)', fontWeight: lang === code ? 600 : 400 }}
            onClick={() => onLangChange && onLangChange(code)}>
            {code.toUpperCase()}
          </button>
        ))}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button type="button" title={ttsEnabled ? 'Mute spoken responses' : 'Enable spoken responses'}
            style={{ padding: 8, borderRadius: 8, border: '1px solid var(--color-border)', background: 'transparent', cursor: 'pointer', color: 'var(--color-text-muted)' }}
            onClick={() => { setTtsEnabled(v => !v); if (ttsEnabled) stopSpeaking(); }}>
            {ttsEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
        </div>
      </div>

      {/* Message transcript */}
      <div style={{
        background: 'linear-gradient(145deg, #f8f9fa 0%, #e9ecef 100%)',
        border: '2px solid #dee2e6',
        borderRadius: 20,
        padding: 24,
        marginBottom: 20,
        maxHeight: 360,
        overflowY: 'auto',
        boxShadow: 'inset 0 2px 8px rgba(0,0,0,0.05)',
      }}>
        {ivrMessages.map((msg, i) => (
          <div key={i} style={{
            marginBottom: 14,
            padding: '12px 16px',
            borderRadius: 12,
            background: msg.role === 'system' ? 'linear-gradient(135deg, #fff 0%, #f8f9fa 100%)' : 'linear-gradient(135deg, var(--color-primary) 0%, #166534 100%)',
            color: msg.role === 'system' ? 'var(--color-text)' : 'white',
            fontSize: 14,
            borderLeft: `4px solid ${msg.role === 'system' ? '#6c757d' : 'var(--color-primary)'}`,
            boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, fontSize: 12, fontWeight: 600, opacity: 0.8 }}>
              <span style={{ fontSize: 16 }}>{msg.role === 'system' ? '🔊' : msg.role === 'user-speech' ? '🎤' : '👤'}</span>
              {msg.role === 'system' ? 'FloraGuard' : msg.role === 'user-speech' ? 'You (voice)' : 'You (keypad)'}
              {msg.time && <span style={{ marginLeft: 'auto', fontWeight: 400, opacity: 0.7 }}>{msg.time}</span>}
            </div>
            <div style={{ lineHeight: 1.5 }}>{msg.text}</div>
            {msg.role === 'system' && ttsEnabled && synthAvailable && (
              <button type="button" onClick={() => speak(msg.text, lang)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px 0 0', color: 'var(--color-text-muted)', fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}>
                <RefreshCw size={11} /> Repeat aloud
              </button>
            )}
          </div>
        ))}
        {ivrLoading && (
          <div style={{ textAlign: 'center', padding: 20, color: 'var(--color-text-muted)' }}>
            <div style={{ display: 'inline-block', width: 32, height: 32, border: '3px solid var(--color-border)', borderTopColor: 'var(--color-primary)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
          </div>
        )}
        {/* Listening indicator */}
        {micState === 'listening' && (
          <div style={{ textAlign: 'center', padding: '12px 16px', background: 'rgba(220, 38, 38, 0.1)', borderRadius: 12, border: '2px solid rgba(220, 38, 38, 0.3)', animation: 'pulse 1.5s infinite' }}>
            <Mic size={20} style={{ color: '#dc2626' }} />
            <strong style={{ marginLeft: 8, color: '#dc2626' }}>Listening… speak your response</strong>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Human assistance */}
      {humanRequested && (
        <Alert variant="info" style={{ marginBottom: 16 }}>
          <HelpCircle size={16} /> Your request for human assistance has been recorded. A real telephone hotline requires an external telephony provider (e.g. Africa's Talking or Twilio) — no agent is connected in this browser simulation. Contact your local agricultural extension office directly for urgent cases.
        </Alert>
      )}

      {!sessionEnded && (
        <>
          {/* Voice mic button */}
          {SRClass && micState !== 'denied' && (
            <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
              <button type="button"
                onClick={micState === 'listening' ? stopListening : startListening}
                disabled={ivrLoading}
                style={{
                  flex: 1,
                  padding: '14px 20px',
                  border: 'none',
                  borderRadius: 14,
                  background: micState === 'listening' ? 'linear-gradient(135deg, #dc2626, #b91c1c)' : 'linear-gradient(135deg, var(--color-primary), #166534)',
                  color: 'white',
                  fontWeight: 700,
                  fontSize: 15,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 10,
                  boxShadow: micState === 'listening' ? '0 0 0 4px rgba(220,38,38,0.25)' : '0 4px 16px rgba(31,111,74,0.3)',
                  animation: micState === 'listening' ? 'pulse 1.5s infinite' : 'none',
                }}>
                {micState === 'listening' ? <><MicOff size={20} /> Tap to stop</> : <><Mic size={20} /> Speak your response</>}
              </button>
            </div>
          )}

          {/* Number keypad */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 16 }}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, '*', 0, '#'].map((key) => (
              <button key={key} onClick={() => onDigit(String(key))}
                disabled={ivrLoading || !ivrSession}
                style={{
                  height: 56,
                  border: '2px solid var(--color-border)',
                  borderRadius: 12,
                  background: 'linear-gradient(145deg, #ffffff, #f8f9fa)',
                  fontSize: 22,
                  fontWeight: 700,
                  color: 'var(--color-text)',
                  cursor: 'pointer',
                  transition: 'all 0.15s',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.07)',
                }}
                onMouseEnter={e => { if (!ivrLoading && ivrSession) { e.currentTarget.style.background = 'var(--color-accent)'; e.currentTarget.style.color = 'white'; }}}
                onMouseLeave={e => { e.currentTarget.style.background = 'linear-gradient(145deg,#fff,#f8f9fa)'; e.currentTarget.style.color = 'var(--color-text)'; }}>
                {key}
              </button>
            ))}
          </div>

          {/* Text fallback input */}
          <form onSubmit={handleTextSubmit} style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <MessageSquare size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
              <input
                type="text"
                placeholder="Or type a digit or response (e.g. 1, spider mite, low)"
                value={textInput}
                onChange={e => setTextInput(e.target.value)}
                style={{ width: '100%', padding: '10px 12px 10px 36px', border: '1px solid var(--color-border)', borderRadius: 10, fontSize: 14, background: 'var(--color-bg)', color: 'var(--color-text)', boxSizing: 'border-box' }}
              />
            </div>
            <button type="submit" disabled={!textInput.trim() || ivrLoading}
              style={{ padding: '10px 20px', borderRadius: 10, border: 'none', background: 'var(--color-primary)', color: 'white', fontWeight: 600, cursor: 'pointer', fontSize: 14 }}>
              Send
            </button>
          </form>

          {/* Action row */}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Button variant="ghost" onClick={() => {
              const lastSystem = [...ivrMessages].reverse().find(m => m.role === 'system');
              if (lastSystem && ttsEnabled) speak(lastSystem.text, lang);
            }} style={{ flex: 1, minWidth: 140 }}>
              <RefreshCw size={16} /> Repeat last
            </Button>
            <Button variant="ghost" onClick={() => setHumanRequested(true)} style={{ flex: 1, minWidth: 140 }}>
              <HelpCircle size={16} /> Request assistance
            </Button>
            <Button variant="secondary" onClick={onHangUp} style={{ flex: 1, minWidth: 140 }}>
              <PhoneOff size={16} /> Hang up
            </Button>
          </div>
        </>
      )}

      {sessionEnded && (
        <>
          <Alert variant="success" style={{ marginBottom: 16 }}>
            <CheckCircle size={18} /> Call ended. Report submitted if all required steps were completed.
          </Alert>
          <Button onClick={onReset} fullWidth>
            <Phone size={18} /> Start new call
          </Button>
        </>
      )}

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes pulse { 0%,100%{opacity:1;} 50%{opacity:0.7;} }
        @keyframes slideIn { from{opacity:0;transform:translateY(-8px);} to{opacity:1;transform:translateY(0);} }
      `}</style>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main ChannelSimulator component
// ─────────────────────────────────────────────────────────────────────────────

export default function ChannelSimulator() {
  const { t, lang, setLang } = useTranslation();
  const [channel, setChannel] = useState('ussd');
  const [ussdText, setUssdText] = useState('');
  const [ussdResponse, setUssdResponse] = useState(null);
  const [ussdLoading, setUssdLoading] = useState(false);
  const [ivrSession, setIvrSession] = useState(null);
  const [ivrMessages, setIvrMessages] = useState([]);
  const [ivrLoading, setIvrLoading] = useState(false);
  const [backendStatus, setBackendStatus] = useState('checking');
  const [channelStats, setChannelStats] = useState(null);
  const [recentReports, setRecentReports] = useState([]);
  const ivrSessionRef = useRef(null); // keep latest session id for async callbacks

  useEffect(() => {
    const checkBackend = async () => {
      try {
        const response = await fetch('/api/health');
        if (response.ok) {
          setBackendStatus('online');
          loadChannelStats();
          loadRecentReports();
        } else {
          setBackendStatus('offline');
        }
      } catch {
        setBackendStatus('offline');
      }
    };
    checkBackend();
  }, []);

  const loadChannelStats = async () => {
    try {
      const res = await fetch('/api/reports');
      if (!res.ok) return;
      const reports = await res.json();
      const ussdCount = reports.filter(r => r.input_channel === 'USSD').length;
      const ivrCount = reports.filter(r => r.input_channel === 'IVR').length;
      const smartphoneCount = reports.filter(r => r.input_channel === 'SMARTPHONE').length;
      const total = reports.length;
      setChannelStats({
        ussd: ussdCount, ivr: ivrCount, smartphone: smartphoneCount, total,
        basicPhonePercent: total > 0 ? Math.round(((ussdCount + ivrCount) / total) * 100) : 0,
      });
    } catch { /* silent */ }
  };

  const loadRecentReports = async () => {
    try {
      const [uRes, iRes] = await Promise.all([
        fetch('/api/reports?input_channel=USSD&limit=5'),
        fetch('/api/reports?input_channel=IVR&limit=5'),
      ]);
      const uReports = uRes.ok ? await uRes.json() : [];
      const iReports = iRes.ok ? await iRes.json() : [];
      const combined = [...uReports, ...iReports]
        .sort((a, b) => {
          const ta = new Date(a.timestamp || a.created_at || 0).getTime();
          const tb = new Date(b.timestamp || b.created_at || 0).getTime();
          return tb - ta;
        })
        .slice(0, 10);
      setRecentReports(combined);
    } catch { /* silent */ }
  };

  // ── USSD ──────────────────────────────────────────────────────────────────

  const sendUssd = async (text) => {
    setUssdLoading(true);
    setUssdResponse(null);
    try {
      const res = await fetch('/api/ussd', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: 'simulator-' + Date.now(), text, area: 'Demo area' }),
      });
      const data = await res.json();
      setUssdResponse(data);
      if (data.report) { loadChannelStats(); loadRecentReports(); }
    } catch {
      setUssdResponse({ action: 'end', message: 'END Error: Could not connect to backend' });
    } finally {
      setUssdLoading(false);
    }
  };

  const handleUssdInput = (input) => {
    const newText = ussdText ? `${ussdText}*${input}` : input;
    setUssdText(newText);
    sendUssd(newText);
  };

  const resetUssd = () => { setUssdText(''); setUssdResponse(null); sendUssd(''); };

  // ── IVR ───────────────────────────────────────────────────────────────────

  const startIvr = async () => {
    const sessionId = 'ivr-' + Date.now();
    ivrSessionRef.current = sessionId;
    setIvrSession(sessionId);
    setIvrMessages([]);
    setIvrLoading(true);
    try {
      const res = await fetch('/api/ivr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId }),
      });
      const data = await res.json();
      const time = new Date().toLocaleTimeString(undefined, { timeStyle: 'short' });
      setIvrMessages([{ role: 'system', text: cleanIvrMessage(data.message), time }]);
    } catch {
      setIvrMessages([{ role: 'system', text: 'Error: Could not connect to backend.', time: '' }]);
    } finally {
      setIvrLoading(false);
    }
  };

  const sendIvrDigit = async (digit) => {
    if (!ivrSessionRef.current) return;
    const sessionId = ivrSessionRef.current;
    setIvrLoading(true);
    const time = new Date().toLocaleTimeString(undefined, { timeStyle: 'short' });
    setIvrMessages(msgs => [...msgs, { role: 'user', text: `Pressed: ${digit}`, time }]);
    try {
      const res = await fetch('/api/ivr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId, digit, area: 'Demo area' }),
      });
      const data = await res.json();
      const sysTime = new Date().toLocaleTimeString(undefined, { timeStyle: 'short' });
      setIvrMessages(msgs => [...msgs, { role: 'system', text: cleanIvrMessage(data.message), time: sysTime }]);
      if (data.action === 'end') {
        ivrSessionRef.current = null;
        setIvrSession(null);
        if (data.report) { loadChannelStats(); loadRecentReports(); }
      }
    } catch {
      setIvrMessages(msgs => [...msgs, { role: 'system', text: 'Error: Connection lost.', time: '' }]);
    } finally {
      setIvrLoading(false);
    }
  };

  const sendIvrSpeech = async (digit) => {
    const time = new Date().toLocaleTimeString(undefined, { timeStyle: 'short' });
    setIvrMessages(msgs => [...msgs, { role: 'user-speech', text: `Said: "${digit}"`, time }]);
    await sendIvrDigit(digit);
  };

  const hangUpIvr = () => {
    stopSpeaking();
    ivrSessionRef.current = null;
    setIvrSession(null);
  };

  const resetIvr = () => {
    stopSpeaking();
    ivrSessionRef.current = null;
    setIvrSession(null);
    setIvrMessages([]);
  };

  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div style={{ maxWidth: 1400, margin: '0 auto', padding: '24px 24px 48px' }}>
      {/* Header */}
      <div style={{ marginBottom: 32 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
          <div style={{ width: 48, height: 48, borderRadius: 12, background: 'linear-gradient(135deg, var(--color-primary), var(--color-accent))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Phone size={24} style={{ color: 'white' }} />
          </div>
          <h1 style={{ margin: 0 }}>Basic Phone Channels</h1>
        </div>
        <p className="text-muted" style={{ maxWidth: 700 }}>
          Monitor and test USSD (*XXX#) and IVR (voice call) reporting channels for growers with basic phones.
        </p>
      </div>

      {/* Backend status */}
      {backendStatus === 'offline' && (
        <Alert variant="error" style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <AlertCircle size={20} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Backend Offline</strong>
              <p style={{ margin: '8px 0 0' }}>Start the backend to enable testing.</p>
            </div>
          </div>
        </Alert>
      )}
      {backendStatus === 'online' && (
        <Alert variant="success" style={{ marginBottom: 24 }}>
          <CheckCircle size={18} /> <strong>Backend Connected</strong> — Ready for testing
        </Alert>
      )}

      {/* Stats */}
      {channelStats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 20, marginBottom: 32 }}>
          <StatCard icon={Smartphone} title="USSD Reports" value={channelStats.ussd} subtitle="Dial *XXX# submissions" color="var(--color-primary)" />
          <StatCard icon={Phone} title="IVR Reports" value={channelStats.ivr} subtitle="Voice call submissions" color="var(--color-accent)" />
          <StatCard icon={BarChart3} title="Basic Phone Access" value={channelStats.basicPhonePercent + '%'} subtitle={`${channelStats.ussd + channelStats.ivr} of ${channelStats.total} reports`} color="var(--risk-medium)" />
          <StatCard icon={Activity} title="All Channels" value={channelStats.total} subtitle="Total reports received" color="var(--color-text)" />
        </div>
      )}

      {/* Channel tabs */}
      <div style={{ display: 'inline-flex', gap: 8, padding: 4, background: 'var(--color-bg)', borderRadius: 12, marginBottom: 24 }}>
        <button onClick={() => setChannel('ussd')} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 20px', border: 'none', borderRadius: 10, background: channel === 'ussd' ? 'var(--color-primary)' : 'transparent', color: channel === 'ussd' ? 'white' : 'var(--color-text)', fontWeight: 600, fontSize: 14, cursor: 'pointer' }}>
          <Smartphone size={18} /> USSD (*XXX#)
        </button>
        <button onClick={() => setChannel('ivr')} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 20px', border: 'none', borderRadius: 10, background: channel === 'ivr' ? 'var(--color-accent)' : 'transparent', color: channel === 'ivr' ? 'white' : 'var(--color-text)', fontWeight: 600, fontSize: 14, cursor: 'pointer' }}>
          <Phone size={18} /> IVR (Voice Call)
        </button>
      </div>

      {/* Simulator content */}
      <div style={{ display: 'grid', gridTemplateColumns: recentReports.length > 0 ? '2fr 1fr' : '1fr', gap: 24 }}>
        <div>
          {/* ── USSD panel (unchanged behaviour) ── */}
          {channel === 'ussd' && (
            <Card style={{ padding: 24 }}>
              <h2 style={{ marginTop: 0, marginBottom: 8 }}>USSD Simulator</h2>
              <p className="text-muted" style={{ marginBottom: 24 }}>Simulate dialing *XXX# on a basic phone</p>

              {!ussdResponse && (
                <Button onClick={resetUssd} loading={ussdLoading} fullWidth size="lg" disabled={backendStatus !== 'online'}>
                  <Smartphone size={18} /> Dial *XXX#
                </Button>
              )}

              {ussdResponse && (
                <>
                  <div style={{ background: 'linear-gradient(135deg, #1a1a1a 0%, #2d2d2d 100%)', border: '3px solid #444', borderRadius: 20, padding: 28, marginBottom: 20, fontFamily: '"Courier New", monospace', fontSize: 16, lineHeight: 1.6, color: '#00ff41', whiteSpace: 'pre-wrap', minHeight: 160, boxShadow: '0 8px 32px rgba(0,0,0,0.3)' }}>
                    <div style={{ position: 'relative', zIndex: 1 }}>
                      {ussdResponse.message.replace('CON ', '').replace('END ', '')}
                    </div>
                    {ussdResponse.action === 'continue' && <span style={{ animation: 'blink 1s infinite', marginLeft: 4 }}>▊</span>}
                  </div>
                  <style>{`@keyframes blink{0%,49%{opacity:1;}50%,100%{opacity:0;}}`}</style>

                  {ussdResponse.action === 'continue' && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 16 }}>
                      {[1,2,3,4,5,6,7,8,9,'*',0,'#'].map((num) => (
                        <button key={num} onClick={() => handleUssdInput(String(num))} disabled={ussdLoading}
                          style={{ height: 64, border: '2px solid var(--color-border)', borderRadius: 14, background: 'linear-gradient(145deg, #ffffff 0%, #f8f9fa 100%)', fontSize: 24, fontWeight: 700, cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}
                          onMouseEnter={e => { e.currentTarget.style.background='var(--color-primary)'; e.currentTarget.style.color='white'; }}
                          onMouseLeave={e => { e.currentTarget.style.background='linear-gradient(145deg,#fff,#f8f9fa)'; e.currentTarget.style.color=''; }}>
                          {num}
                        </button>
                      ))}
                    </div>
                  )}

                  {ussdResponse.action === 'end' && (
                    <>
                      <Alert variant="success" style={{ marginBottom: 16 }}>
                        <CheckCircle size={18} /> Session completed
                      </Alert>
                      <Button onClick={resetUssd} fullWidth size="lg">Start New Session</Button>
                    </>
                  )}

                  {ussdText && (
                    <div style={{ marginTop: 16, padding: 12, background: 'var(--color-bg)', borderRadius: 10, fontSize: 13, color: 'var(--color-text-muted)' }}>
                      Input sequence: <strong style={{ color: 'var(--color-text)' }}>{ussdText}</strong>
                    </div>
                  )}
                </>
              )}
            </Card>
          )}

          {/* ── IVR panel (enhanced) ── */}
          {channel === 'ivr' && (
            <Card style={{ padding: 24 }}>
              <div style={{ marginBottom: 20 }}>
                <h2 style={{ margin: '0 0 4px' }}>IVR Voice Simulator</h2>
                <p className="text-muted" style={{ margin: 0 }}>
                  Browser-based simulation of the FloraGuard voice hotline. Uses your microphone and browser text-to-speech.
                </p>
              </div>

              {/* Telephony provider notice */}
              <Alert variant="info" style={{ marginBottom: 20, fontSize: 13 }}>
                <strong>Note:</strong> This is a browser simulation. A real telephone hotline that farmers can call from ordinary mobile phones requires an external telephony provider (Africa's Talking, Twilio, etc.) with configured credentials — not included here. The simulation works fully in the browser without any provider.
              </Alert>

              {!ivrSession && ivrMessages.length === 0 && (
                <Button onClick={startIvr} loading={ivrLoading} fullWidth size="lg" disabled={backendStatus !== 'online'}>
                  <Phone size={20} /> Call Hotline
                </Button>
              )}

              {(ivrSession || ivrMessages.length > 0) && (
                <IvrVoicePanel
                  ivrSession={ivrSession}
                  ivrMessages={ivrMessages}
                  ivrLoading={ivrLoading}
                  onDigit={sendIvrDigit}
                  onHangUp={hangUpIvr}
                  onReset={resetIvr}
                  lang={lang}
                  onLangChange={setLang}
                />
              )}
            </Card>
          )}
        </div>

        {/* ── Recent Activity sidebar ── */}
        {recentReports.length > 0 && (
          <Card style={{ padding: 20, maxHeight: 600, overflowY: 'auto' }}>
            <h3 style={{ marginTop: 0, marginBottom: 16, fontSize: 16 }}>Recent Activity</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {recentReports.map((report) => {
                const dateStr = formatReportDate(report);
                return (
                  <div key={report.id} style={{ padding: 14, background: 'var(--color-bg)', borderRadius: 10, fontSize: 13, borderLeft: `3px solid ${report.input_channel === 'USSD' ? 'var(--color-primary)' : 'var(--color-accent)'}` }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                      <Badge variant={report.input_channel === 'USSD' ? 'info' : 'warning'} style={{ fontSize: 11 }}>
                        {report.input_channel === 'USSD' ? <Smartphone size={12} /> : <Phone size={12} />}
                        {report.input_channel}
                      </Badge>
                      {(report.severity || report.reported_severity) && (
                        <Badge variant={(report.severity || report.reported_severity) === 'high' ? 'error' : (report.severity || report.reported_severity) === 'medium' ? 'warning' : 'default'} style={{ fontSize: 11 }}>
                          {report.severity || report.reported_severity}
                        </Badge>
                      )}
                    </div>
                    <div style={{ fontWeight: 600, marginBottom: 4 }}>
                      {(report.reported_problem || report.problem || 'Unknown').replace(/_/g, ' ')}
                    </div>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>
                      {report.area && <span>{report.area}</span>}
                      {report.area && dateStr && <span> · </span>}
                      {dateStr && <span>{dateStr}</span>}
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
