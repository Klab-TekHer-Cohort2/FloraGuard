import { useState, useEffect } from 'react';
import { Phone, Smartphone, AlertCircle, CheckCircle, Activity, BarChart3 } from 'lucide-react';
import Button from '../../components/Button.jsx';
import Card from '../../components/Card.jsx';
import Alert from '../../components/Alert.jsx';
import Badge from '../../components/Badge.jsx';

export default function ChannelSimulator() {
  const [channel, setChannel] = useState('ussd');
  const [ussdText, setUssdText] = useState('');
  const [ussdResponse, setUssdResponse] = useState(null);
  const [ussdLoading, setUssdLoading] = useState(false);
  const [ivrSession, setIvrSession] = useState(null);
  const [ivrMessages, setIvrMessages] = useState([]);
  const [ivrLoading, setIvrLoading] = useState(false);
  const [backendStatus, setBackendStatus] = useState('checking');
  const [backendHealth, setBackendHealth] = useState(null);
  const [telephonyStatus, setTelephonyStatus] = useState(null);
  const [channelStats, setChannelStats] = useState(null);
  const [recentReports, setRecentReports] = useState([]);
  const [ivrCalls, setIvrCalls] = useState([]);

  const cleanIvrMessage = (message) =>
    typeof message === 'string' ? message.replace(/^(CON|END)\s*/, '').trim() : '';

  useEffect(() => {
    const checkBackend = async () => {
      try {
        const response = await fetch('/api/health', { method: 'GET' });
        if (response.ok) {
          setBackendHealth(await response.json());
          setBackendStatus('online');
          loadChannelStats();
          loadRecentReports();
          loadIvrCalls();
        } else {
          setBackendStatus('offline');
        }
      } catch {
        setBackendStatus('offline');
      }
      try {
        const response = await fetch('/api/telephony/status');
        if (response.ok) setTelephonyStatus(await response.json());
      } catch {
        setTelephonyStatus(null);
      }
    };
    checkBackend();
  }, []);

  const loadChannelStats = async () => {
    try {
      const response = await fetch('/api/reports');
      if (response.ok) {
        const reports = await response.json();
        const ussdCount = reports.filter(r => r.input_channel === 'USSD').length;
        const ivrCount = reports.filter(r => r.input_channel === 'IVR').length;
        const smartphoneCount = reports.filter(r => r.input_channel === 'SMARTPHONE').length;
        const total = reports.length;
        setChannelStats({
          ussd: ussdCount,
          ivr: ivrCount,
          smartphone: smartphoneCount,
          total,
          basicPhonePercent: total > 0 ? Math.round(((ussdCount + ivrCount) / total) * 100) : 0,
        });
      }
    } catch (error) {
      console.error('Failed to load channel stats:', error);
    }
  };

  const loadRecentReports = async () => {
    try {
      const [ussdRes, ivrRes] = await Promise.all([
        fetch('/api/reports?input_channel=USSD&limit=5'),
        fetch('/api/reports?input_channel=IVR&limit=5'),
      ]);
      const ussdReports = ussdRes.ok ? await ussdRes.json() : [];
      const ivrReports = ivrRes.ok ? await ivrRes.json() : [];
      const combined = [...ussdReports, ...ivrReports]
        .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
        .slice(0, 10);
      setRecentReports(combined);
    } catch (error) {
      console.error('Failed to load recent reports:', error);
    }
  };

  const loadIvrCalls = async () => {
    try {
      const response = await fetch('/api/telephony/calls');
      if (response.ok) {
        const data = await response.json();
        setIvrCalls(data.calls || []);
      }
    } catch (error) {
      console.error('Failed to load IVR calls:', error);
    }
  };

  const sendUssd = async (text) => {
    setUssdLoading(true);
    setUssdResponse(null);
    try {
      const response = await fetch('/api/ussd', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: 'simulator-' + Date.now(),
          text,
          area: 'Demo area',
        }),
      });
      const data = await response.json();
      setUssdResponse(data);
      if (data.report) {
        loadChannelStats();
        loadRecentReports();
      }
    } catch (error) {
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

  const resetUssd = () => {
    setUssdText('');
    setUssdResponse(null);
    sendUssd('');
  };

  const startIvr = async () => {
    const sessionId = 'ivr-simulator-' + Date.now();
    setIvrSession(sessionId);
    setIvrMessages([]);
    setIvrLoading(true);
    try {
      const response = await fetch('/api/ivr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          area: 'Demo area',
        }),
      });
      const data = await response.json();
      setIvrMessages([{ role: 'system', text: cleanIvrMessage(data.message) }]);
      loadIvrCalls();
    } catch (error) {
      setIvrMessages([{ role: 'system', text: 'Error: Could not connect to backend' }]);
    } finally {
      setIvrLoading(false);
    }
  };

  const sendIvrDigit = async (digit) => {
    if (!ivrSession) return;
    setIvrLoading(true);
    setIvrMessages((msgs) => [...msgs, { role: 'user', text: `Pressed: ${digit}` }]);
    try {
      const response = await fetch('/api/ivr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: ivrSession,
          digit,
          area: 'Demo area',
        }),
      });
      const data = await response.json();
      setIvrMessages((msgs) => [...msgs, { role: 'system', text: cleanIvrMessage(data.message) }]);
      if (data.action === 'end') {
        setIvrMessages((msgs) => [...msgs, { role: 'system', text: '[Call ended]' }]);
        setIvrSession(null);
        loadIvrCalls();
        if (data.report) {
          loadChannelStats();
          loadRecentReports();
        }
      }
    } catch (error) {
      setIvrMessages((msgs) => [...msgs, { role: 'system', text: 'Error: Connection lost' }]);
    } finally {
      setIvrLoading(false);
    }
  };

  const resetIvr = async () => {
    if (ivrSession) {
      try {
        await fetch('/api/ivr/hangup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_id: ivrSession }),
        });
      } catch (error) {
        console.error('Failed to end IVR session:', error);
      }
    }
    setIvrSession(null);
    setIvrMessages([]);
    loadIvrCalls();
  };

  const StatCard = ({ icon: Icon, title, value, subtitle, color }) => (
    <Card style={{ position: 'relative', overflow: 'hidden' }}>
      <div style={{
        position: 'absolute',
        top: -20,
        right: -20,
        width: 100,
        height: 100,
        borderRadius: '50%',
        background: color,
        opacity: 0.1,
      }} />
      <div style={{ position: 'relative', zIndex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div style={{
            width: 40,
            height: 40,
            borderRadius: 10,
            background: color + '15',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            <Icon size={20} style={{ color }} />
          </div>
        </div>
        <div style={{ fontSize: 36, fontWeight: 700, color, marginBottom: 4 }}>{value}</div>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, marginBottom: 4 }}>{title}</h3>
        <p className="text-muted" style={{ margin: 0, fontSize: 13 }}>{subtitle}</p>
      </div>
    </Card>
  );

  return (
    <div style={{ maxWidth: 1400, margin: '0 auto', padding: '24px 24px 48px' }}>
      {/* Header */}
      <div style={{ marginBottom: 32 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
          <div style={{
            width: 48,
            height: 48,
            borderRadius: 12,
            background: 'linear-gradient(135deg, var(--color-primary), var(--color-accent))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
            <Phone size={24} style={{ color: 'white' }} />
          </div>
          <h1 style={{ margin: 0 }}>Basic Phone Channels</h1>
        </div>
        <p className="text-muted" style={{ maxWidth: 700 }}>
          Monitor and test USSD (*XXX#) and IVR (voice call) reporting channels for growers with basic phones.
        </p>
      </div>

      {/* Backend Status */}
      {backendStatus === 'offline' && (
        <Alert severity="error" style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <AlertCircle size={20} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Backend Offline</strong>
              <p style={{ margin: '8px 0' }}>Start the backend server to enable testing:</p>
              <pre style={{
                margin: 0,
                padding: 12,
                background: 'rgba(0,0,0,0.05)',
                borderRadius: 8,
                fontSize: 13,
                fontFamily: 'monospace',
              }}>
python -m uvicorn backend.app.main:app --reload --port 8000
              </pre>
            </div>
          </div>
        </Alert>
      )}

      {backendStatus === 'online' && (
        <Alert severity="success" style={{ marginBottom: 24 }}>
          <CheckCircle size={18} /> <strong>Backend Connected</strong>
          {' — '}
          {backendHealth?.database_writable
            ? 'Database reads and writes are available'
            : 'Database write access needs attention'}
        </Alert>
      )}

      {telephonyStatus && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 12,
          marginBottom: 24,
        }}>
          {[
            ['IVR keypad simulator', 'Available', 'Browser-only simulation'],
            ['Africa\'s Talking', telephonyStatus.configured ? 'Configured' : 'Credentials pending', telephonyStatus.configured ? 'Webhook integration configured' : 'Real calls require account credentials'],
            ['Text-to-speech',
              telephonyStatus.text_to_speech_configured
                ? (telephonyStatus.text_to_speech_live_verified ? 'Live verified' : 'Configured — live test pending')
                : 'Pending',
              'Africa\'s Talking voice instructions'],
            ['Speech recognition', 'Not configured', 'DTMF keypad fallback remains available'],
            ['Database writes', backendHealth?.database_writable ? 'Working' : 'Unavailable', backendHealth?.database_writable ? 'Reports and IVR sessions persist' : 'Check database permissions'],
          ].map(([title, status, detail]) => (
            <Card key={title} style={{ padding: 16 }}>
              <strong style={{ display: 'block', marginBottom: 6 }}>{title}</strong>
              <Badge variant={status === 'Available' || status === 'Configured' || status === 'Enabled' || status === 'Working' ? 'success' : 'warning'}>
                {status}
              </Badge>
              <p className="text-muted" style={{ margin: '8px 0 0', fontSize: 13 }}>{detail}</p>
            </Card>
          ))}
        </div>
      )}

      {/* Stats Grid */}
      {channelStats && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: 20,
          marginBottom: 32,
        }}>
          <StatCard
            icon={Smartphone}
            title="USSD Reports"
            value={channelStats.ussd}
            subtitle="Dial *XXX# submissions"
            color="var(--color-primary)"
          />
          <StatCard
            icon={Phone}
            title="IVR Reports"
            value={channelStats.ivr}
            subtitle="Voice call submissions"
            color="var(--color-accent)"
          />
          <StatCard
            icon={BarChart3}
            title="Basic Phone Access"
            value={channelStats.basicPhonePercent + '%'}
            subtitle={`${channelStats.ussd + channelStats.ivr} of ${channelStats.total} reports`}
            color="var(--risk-medium)"
          />
          <StatCard
            icon={Activity}
            title="All Channels"
            value={channelStats.total}
            subtitle="Total reports received"
            color="var(--color-text)"
          />
        </div>
      )}

      {/* Channel Tabs */}
      <div style={{
        display: 'inline-flex',
        gap: 8,
        padding: 4,
        background: 'var(--color-bg)',
        borderRadius: 12,
        marginBottom: 24,
      }}>
        <button
          onClick={() => setChannel('ussd')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 20px',
            border: 'none',
            borderRadius: 10,
            background: channel === 'ussd' ? 'var(--color-primary)' : 'transparent',
            color: channel === 'ussd' ? 'white' : 'var(--color-text)',
            fontWeight: 600,
            fontSize: 14,
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
        >
          <Smartphone size={18} />
          USSD (*XXX#)
        </button>
        <button
          onClick={() => setChannel('ivr')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 20px',
            border: 'none',
            borderRadius: 10,
            background: channel === 'ivr' ? 'var(--color-accent)' : 'transparent',
            color: channel === 'ivr' ? 'white' : 'var(--color-text)',
            fontWeight: 600,
            fontSize: 14,
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
        >
          <Phone size={18} />
          IVR (Voice Call)
        </button>
      </div>

      {/* Simulator Content */}
      <div style={{ display: 'grid', gridTemplateColumns: (recentReports.length > 0 || ivrCalls.length > 0) ? '2fr 1fr' : '1fr', gap: 24 }}>
        <div>
          {channel === 'ussd' && (
            <Card style={{ padding: 24 }}>
              <h2 style={{ marginTop: 0, marginBottom: 8 }}>USSD Simulator</h2>
              <p className="text-muted" style={{ marginBottom: 24 }}>
                Simulate dialing *XXX# on a basic phone
              </p>

              {!ussdResponse && (
                <Button
                  onClick={resetUssd}
                  loading={ussdLoading}
                  fullWidth
                  size="lg"
                  disabled={backendStatus !== 'online'}
                  icon={Smartphone}
                >
                  Dial *XXX#
                </Button>
              )}

              {ussdResponse && (
                <>
                  <div style={{
                    background: 'linear-gradient(135deg, #1a1a1a 0%, #2d2d2d 100%)',
                    border: '3px solid #444',
                    borderRadius: 20,
                    padding: 28,
                    marginBottom: 20,
                    fontFamily: '"Courier New", monospace',
                    fontSize: 16,
                    lineHeight: 1.6,
                    color: '#00ff41',
                    whiteSpace: 'pre-wrap',
                    minHeight: 160,
                    boxShadow: '0 8px 32px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.1)',
                    position: 'relative',
                    overflow: 'hidden',
                  }}>
                    {/* Phone screen glare effect */}
                    <div style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      height: '40%',
                      background: 'linear-gradient(180deg, rgba(255,255,255,0.03) 0%, transparent 100%)',
                      pointerEvents: 'none',
                    }} />
                    <div style={{ position: 'relative', zIndex: 1 }}>
                      {ussdResponse.message.replace('CON ', '').replace('END ', '')}
                    </div>
                    {/* Blinking cursor for active session */}
                    {ussdResponse.action === 'continue' && (
                      <span style={{
                        animation: 'blink 1s infinite',
                        marginLeft: 4,
                      }}>▊</span>
                    )}
                  </div>
                  <style>{`
                    @keyframes blink {
                      0%, 49% { opacity: 1; }
                      50%, 100% { opacity: 0; }
                    }
                  `}</style>

                  {ussdResponse.action === 'continue' && (
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 1fr)',
                      gap: 12,
                      marginBottom: 16,
                    }}>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, '*', 0, '#'].map((num) => (
                        <button
                          key={num}
                          onClick={() => handleUssdInput(String(num))}
                          disabled={ussdLoading}
                          style={{
                            height: 64,
                            border: '2px solid var(--color-border)',
                            borderRadius: 14,
                            background: 'linear-gradient(145deg, #ffffff 0%, #f8f9fa 100%)',
                            fontSize: 24,
                            fontWeight: 700,
                            color: 'var(--color-text)',
                            cursor: 'pointer',
                            transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                            boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                            position: 'relative',
                            overflow: 'hidden',
                          }}
                          onMouseEnter={(e) => {
                            e.target.style.transform = 'translateY(-2px)';
                            e.target.style.boxShadow = '0 4px 16px rgba(31, 111, 74, 0.3)';
                            e.target.style.background = 'var(--color-primary)';
                            e.target.style.color = 'white';
                            e.target.style.borderColor = 'var(--color-primary)';
                          }}
                          onMouseLeave={(e) => {
                            e.target.style.transform = 'translateY(0)';
                            e.target.style.boxShadow = '0 2px 8px rgba(0,0,0,0.08)';
                            e.target.style.background = 'linear-gradient(145deg, #ffffff 0%, #f8f9fa 100%)';
                            e.target.style.color = 'var(--color-text)';
                            e.target.style.borderColor = 'var(--color-border)';
                          }}
                          onMouseDown={(e) => {
                            e.target.style.transform = 'scale(0.95)';
                          }}
                          onMouseUp={(e) => {
                            e.target.style.transform = 'translateY(-2px)';
                          }}
                        >
                          {num}
                        </button>
                      ))}
                    </div>
                  )}

                  {ussdResponse.action === 'end' && (
                    <>
                      <Alert severity="success" style={{ marginBottom: 16 }}>
                        <CheckCircle size={18} /> Session completed
                      </Alert>
                      <Button onClick={resetUssd} fullWidth size="lg">
                        Start New Session
                      </Button>
                    </>
                  )}

                  {ussdText && (
                    <div style={{
                      marginTop: 16,
                      padding: 12,
                      background: 'var(--color-bg)',
                      borderRadius: 10,
                      fontSize: 13,
                      color: 'var(--color-text-muted)',
                    }}>
                      Input sequence: <strong style={{ color: 'var(--color-text)' }}>{ussdText}</strong>
                    </div>
                  )}
                </>
              )}
            </Card>
          )}

          {channel === 'ivr' && (
            <Card style={{ padding: 24 }}>
              <h2 style={{ marginTop: 0, marginBottom: 8 }}>IVR Simulator</h2>
              <p className="text-muted" style={{ marginBottom: 24 }}>
                Browser keypad simulation only — not a real telephone connection
              </p>

              {!ivrSession && (
                <Button
                  onClick={startIvr}
                  loading={ivrLoading}
                  icon={Phone}
                  fullWidth
                  size="lg"
                  disabled={backendStatus !== 'online'}
                >
                  Call Hotline
                </Button>
              )}

              {ivrSession && (
                <>
                  <div style={{
                    background: 'linear-gradient(145deg, #f8f9fa 0%, #e9ecef 100%)',
                    border: '2px solid #dee2e6',
                    borderRadius: 20,
                    padding: 24,
                    marginBottom: 20,
                    maxHeight: 400,
                    overflowY: 'auto',
                    boxShadow: 'inset 0 2px 8px rgba(0,0,0,0.05)',
                  }}>
                    {ivrMessages.map((msg, i) => (
                      <div
                        key={i}
                        style={{
                          marginBottom: 14,
                          padding: '12px 16px',
                          borderRadius: 12,
                          background: msg.role === 'system' 
                            ? 'linear-gradient(135deg, #fff 0%, #f8f9fa 100%)'
                            : 'linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-hover) 100%)',
                          color: msg.role === 'system' ? 'var(--color-text)' : 'white',
                          fontSize: 14,
                          borderLeft: `4px solid ${msg.role === 'system' ? '#6c757d' : 'var(--color-primary)'}`,
                          boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                          animation: 'slideIn 0.3s ease-out',
                        }}
                      >
                        <div style={{ 
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          marginBottom: 6,
                          fontSize: 12,
                          fontWeight: 600,
                          opacity: 0.8,
                        }}>
                          <span style={{ fontSize: 16 }}>{msg.role === 'system' ? '🔊' : '👤'}</span>
                          {msg.role === 'system' ? 'FloraGuard System' : 'You'}
                        </div>
                        <div style={{ lineHeight: 1.5 }}>{msg.text}</div>
                      </div>
                    ))}
                    {ivrLoading && (
                      <div style={{ 
                        textAlign: 'center',
                        padding: 20,
                        color: 'var(--color-text-muted)',
                      }}>
                        <div style={{
                          display: 'inline-block',
                          width: 40,
                          height: 40,
                          border: '3px solid var(--color-border)',
                          borderTopColor: 'var(--color-primary)',
                          borderRadius: '50%',
                          animation: 'spin 0.8s linear infinite',
                        }} />
                      </div>
                    )}
                  </div>
                  <style>{`
                    @keyframes slideIn {
                      from {
                        opacity: 0;
                        transform: translateY(-10px);
                      }
                      to {
                        opacity: 1;
                        transform: translateY(0);
                      }
                    }
                    @keyframes spin {
                      to { transform: rotate(360deg); }
                    }
                  `}</style>

                  {ivrSession && (
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 1fr)',
                      gap: 12,
                      marginBottom: 16,
                    }}>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((key) => (
                        <button
                          key={key}
                          onClick={() => sendIvrDigit(String(key))}
                          disabled={ivrLoading || !ivrSession}
                          style={{
                            height: 64,
                            border: '2px solid var(--color-border)',
                            borderRadius: 14,
                            background: 'linear-gradient(145deg, #ffffff 0%, #f8f9fa 100%)',
                            fontSize: 24,
                            fontWeight: 700,
                            color: 'var(--color-text)',
                            cursor: 'pointer',
                            transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                            boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
                          }}
                          onMouseEnter={(e) => {
                            if (!ivrLoading && ivrSession) {
                              e.target.style.transform = 'translateY(-2px)';
                              e.target.style.boxShadow = '0 4px 16px rgba(194, 24, 91, 0.3)';
                              e.target.style.background = 'var(--color-accent)';
                              e.target.style.color = 'white';
                              e.target.style.borderColor = 'var(--color-accent)';
                            }
                          }}
                          onMouseLeave={(e) => {
                            e.target.style.transform = 'translateY(0)';
                            e.target.style.boxShadow = '0 2px 8px rgba(0,0,0,0.08)';
                            e.target.style.background = 'linear-gradient(145deg, #ffffff 0%, #f8f9fa 100%)';
                            e.target.style.color = 'var(--color-text)';
                            e.target.style.borderColor = 'var(--color-border)';
                          }}
                          onMouseDown={(e) => {
                            if (!ivrLoading && ivrSession) {
                              e.target.style.transform = 'scale(0.95)';
                            }
                          }}
                          onMouseUp={(e) => {
                            if (!ivrLoading && ivrSession) {
                              e.target.style.transform = 'translateY(-2px)';
                            }
                          }}
                        >
                          {key}
                        </button>
                      ))}
                    </div>
                  )}

                  <Button onClick={resetIvr} variant="ghost" fullWidth>
                    Hang Up
                  </Button>
                </>
              )}
            </Card>
          )}
        </div>

        {/* Call and report activity sidebar */}
        {(ivrCalls.length > 0 || recentReports.length > 0) && (
          <Card style={{ padding: 20, maxHeight: 600, overflowY: 'auto' }}>
            {ivrCalls.length > 0 && (
              <>
                <h3 style={{ marginTop: 0, marginBottom: 16, fontSize: 16 }}>IVR Call History</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 20 }}>
                  {ivrCalls.slice(0, 8).map((call) => (
                    <div
                      key={call.session_id}
                      style={{
                        padding: 12,
                        background: 'var(--color-bg)',
                        borderRadius: 10,
                        borderLeft: `3px solid ${call.source === 'africastalking' ? 'var(--risk-medium)' : 'var(--color-accent)'}`,
                      }}
                    >
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                        <Badge variant={call.source === 'africastalking' ? 'warning' : 'default'} style={{ fontSize: 11 }}>
                          {call.source === 'africastalking' ? 'Real telephone' : 'Simulator'}
                        </Badge>
                        <Badge variant={call.status === 'active' ? 'info' : 'default'} style={{ fontSize: 11 }}>
                          {call.status}
                        </Badge>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                        {call.caller_number ? `${call.caller_number} • ` : ''}
                        {call.language || 'Language not selected'} • {new Date(call.updated_at).toLocaleTimeString()}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
            <h3 style={{ marginTop: 0, marginBottom: 16, fontSize: 16 }}>Recent Activity</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {recentReports.map((report) => (
                <div
                  key={report.id}
                  style={{
                    padding: 14,
                    background: 'var(--color-bg)',
                    borderRadius: 10,
                    fontSize: 13,
                    borderLeft: `3px solid ${report.input_channel === 'USSD' ? 'var(--color-primary)' : 'var(--color-accent)'}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <Badge variant={report.input_channel === 'USSD' ? 'info' : 'warning'} style={{ fontSize: 11 }}>
                      {report.input_channel === 'USSD' ? <Smartphone size={12} /> : <Phone size={12} />}
                      {report.input_channel}
                    </Badge>
                    <Badge variant={
                      report.reported_severity === 'high' ? 'error' :
                      report.reported_severity === 'medium' ? 'warning' : 'default'
                    } style={{ fontSize: 11 }}>
                      {report.reported_severity}
                    </Badge>
                  </div>
                  <div style={{ fontWeight: 600, marginBottom: 4 }}>
                    {report.reported_problem?.replace(/_/g, ' ') || 'Unknown'}
                  </div>
                  <div style={{ color: 'var(--color-text-muted)', fontSize: 12 }}>
                    {report.area} • {new Date(report.timestamp).toLocaleTimeString()}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
