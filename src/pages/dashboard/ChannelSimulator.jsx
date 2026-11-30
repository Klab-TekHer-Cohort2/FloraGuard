import { useState, useEffect } from 'react';
import { Phone, Smartphone, AlertCircle, CheckCircle, Activity, Users, TrendingUp } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation.js';
import Button from '../../components/Button.jsx';
import Card from '../../components/Card.jsx';
import Alert from '../../components/Alert.jsx';
import Badge from '../../components/Badge.jsx';

export default function ChannelSimulator() {
  const { t } = useTranslation();
  const [channel, setChannel] = useState('ussd'); // 'ussd' or 'ivr'
  const [ussdText, setUssdText] = useState('');
  const [ussdResponse, setUssdResponse] = useState(null);
  const [ussdLoading, setUssdLoading] = useState(false);
  const [ivrSession, setIvrSession] = useState(null);
  const [ivrMessages, setIvrMessages] = useState([]);
  const [ivrLoading, setIvrLoading] = useState(false);
  const [backendStatus, setBackendStatus] = useState('checking'); // 'checking' | 'online' | 'offline'
  const [channelStats, setChannelStats] = useState(null);
  const [recentReports, setRecentReports] = useState([]);

  // Check backend health on mount
  useEffect(() => {
    const checkBackend = async () => {
      try {
        const response = await fetch('/api/health', { method: 'GET' });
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

  // Load channel statistics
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

  // Load recent USSD/IVR reports
  const loadRecentReports = async () => {
    try {
      const [ussdRes, ivrRes] = await Promise.all([
        fetch('/api/reports?input_channel=USSD&limit=5'),
        fetch('/api/reports?input_channel=IVR&limit=5'),
      ]);
      const ussdReports = ussdRes.ok ? await ussdRes.json() : [];
      const ivrReports = ivrRes.ok ? await ivrRes.json() : [];
      const combined = [...ussdReports, ...ivrReports]
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .slice(0, 10);
      setRecentReports(combined);
    } catch (error) {
      console.error('Failed to load recent reports:', error);
    }
  };

  // USSD Simulator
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

  // IVR Simulator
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
      setIvrMessages([{ role: 'system', text: data.message }]);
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
      setIvrMessages((msgs) => [...msgs, { role: 'system', text: data.message }]);
      if (data.action === 'end') {
        setIvrMessages((msgs) => [...msgs, { role: 'system', text: '[Call ended]' }]);
        setIvrSession(null);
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

  const resetIvr = () => {
    setIvrSession(null);
    setIvrMessages([]);
  };

  return (
    <div className="fg-container" style={{ maxWidth: 1200, paddingTop: 24, paddingBottom: 48 }}>
      <header style={{ marginBottom: 32 }}>
        <h1>Basic Phone Channels (USSD & IVR)</h1>
        <p className="text-muted">
          Monitor and test how growers with basic phones report problems via USSD (*XXX#) or IVR (voice call).
          These channels don't require a smartphone or internet connection.
        </p>
      </header>

      {/* Channel Statistics */}
      {channelStats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16, marginBottom: 32 }}>
          <Card>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
              <Smartphone size={20} style={{ color: 'var(--color-primary)' }} />
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>USSD Reports</h3>
            </div>
            <div style={{ fontSize: 32, fontWeight: 700, color: 'var(--color-primary)' }}>{channelStats.ussd}</div>
            <p className="text-muted" style={{ margin: 0, fontSize: 13 }}>Dial *XXX# submissions</p>
          </Card>

          <Card>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
              <Phone size={20} style={{ color: 'var(--color-accent)' }} />
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>IVR Reports</h3>
            </div>
            <div style={{ fontSize: 32, fontWeight: 700, color: 'var(--color-accent)' }}>{channelStats.ivr}</div>
            <p className="text-muted" style={{ margin: 0, fontSize: 13 }}>Voice call submissions</p>
          </Card>

          <Card>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
              <Users size={20} style={{ color: 'var(--color-text-muted)' }} />
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Basic Phone Access</h3>
            </div>
            <div style={{ fontSize: 32, fontWeight: 700 }}>{channelStats.basicPhonePercent}%</div>
            <p className="text-muted" style={{ margin: 0, fontSize: 13 }}>
              {channelStats.ussd + channelStats.ivr} of {channelStats.total} reports
            </p>
          </Card>

          <Card>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
              <Activity size={20} style={{ color: 'var(--risk-medium)' }} />
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Total Reports</h3>
            </div>
            <div style={{ fontSize: 32, fontWeight: 700 }}>{channelStats.total}</div>
            <p className="text-muted" style={{ margin: 0, fontSize: 13 }}>All channels combined</p>
          </Card>
        </div>
      )}

      {/* Backend Status Banner */}
      {backendStatus === 'offline' && (
        <Alert severity="error" style={{ marginBottom: 24 }}>
          <strong>Backend is not running.</strong> Start the backend server to test USSD/IVR:
          <pre style={{ marginTop: 8, padding: 12, background: 'var(--color-bg)', borderRadius: 8, fontSize: 13 }}>
cd backend{'\n'}
python -m uvicorn app.main:app --reload --port 8000
          </pre>
          Then refresh this page.
        </Alert>
      )}

      {backendStatus === 'online' && (
        <Alert severity="success" style={{ marginBottom: 24 }}>
          <CheckCircle size={18} /> Backend is online and ready.
        </Alert>
      )}

      <div style={{ display: 'flex', gap: 12, marginBottom: 24 }}>
        <Button
          variant={channel === 'ussd' ? 'primary' : 'secondary'}
          onClick={() => setChannel('ussd')}
          icon={Smartphone}
        >
          USSD (*XXX#)
        </Button>
        <Button
          variant={channel === 'ivr' ? 'primary' : 'secondary'}
          onClick={() => setChannel('ivr')}
          icon={Phone}
        >
          IVR (Voice Call)
        </Button>
      </div>

      {channel === 'ussd' && (
        <div>
          <Card>
            <h2 style={{ marginBottom: 16 }}>USSD Simulator</h2>
            <p className="text-muted" style={{ marginBottom: 24 }}>
              Dial <strong>*XXX#</strong> to open the menu. Select options using numbers.
            </p>

            {!ussdResponse && (
              <Button onClick={resetUssd} loading={ussdLoading} fullWidth disabled={backendStatus !== 'online'}>
                Dial *XXX#
              </Button>
            )}

            {ussdResponse && (
              <div>
                <div
                  style={{
                    background: 'var(--color-surface)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 12,
                    padding: 20,
                    marginBottom: 16,
                    fontFamily: 'monospace',
                    fontSize: 14,
                    whiteSpace: 'pre-wrap',
                    minHeight: 120,
                  }}
                >
                  {ussdResponse.message.replace('CON ', '').replace('END ', '')}
                </div>

                {ussdResponse.action === 'continue' && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((num) => (
                      <Button
                        key={num}
                        variant="secondary"
                        onClick={() => handleUssdInput(String(num))}
                        disabled={ussdLoading}
                      >
                        {num}
                      </Button>
                    ))}
                  </div>
                )}

                {ussdResponse.action === 'end' && (
                  <div>
                    <Alert severity="success" style={{ marginBottom: 16 }}>
                      Session ended
                    </Alert>
                    <Button onClick={resetUssd} fullWidth>
                      Start New Session
                    </Button>
                  </div>
                )}
              </div>
            )}

            {ussdText && (
              <div style={{ marginTop: 16, fontSize: 13, color: 'var(--color-text-muted)' }}>
                Current input: <strong>{ussdText || '(empty)'}</strong>
              </div>
            )}
          </Card>

          <Alert severity="info" style={{ marginTop: 24 }}>
            <strong>How USSD works:</strong> Growers dial *XXX# on any phone (no smartphone needed).
            They navigate menus using numbers to report problems. No data or app required.
          </Alert>
        </div>
      )}

      {channel === 'ivr' && (
        <div>
          <Card>
            <h2 style={{ marginBottom: 16 }}>IVR Simulator</h2>
            <p className="text-muted" style={{ marginBottom: 24 }}>
              Call the FloraGuard hotline. Listen to voice prompts and press numbers to respond.
            </p>

            {!ivrSession && (
              <Button onClick={startIvr} loading={ivrLoading} icon={Phone} fullWidth disabled={backendStatus !== 'online'}>
                Call FloraGuard Hotline
              </Button>
            )}

            {ivrSession && (
              <div>
                <div
                  style={{
                    background: 'var(--color-surface)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 12,
                    padding: 20,
                    marginBottom: 16,
                    maxHeight: 320,
                    overflowY: 'auto',
                  }}
                >
                  {ivrMessages.map((msg, i) => (
                    <div
                      key={i}
                      style={{
                        marginBottom: 12,
                        padding: '8px 12px',
                        borderRadius: 8,
                        background: msg.role === 'system' ? 'var(--color-bg)' : 'var(--color-primary-tint)',
                        fontSize: 14,
                      }}
                    >
                      <strong>{msg.role === 'system' ? '🔊 System:' : '👤 You:'}</strong> {msg.text}
                    </div>
                  ))}
                  {ivrLoading && <div style={{ textAlign: 'center', color: 'var(--color-text-muted)' }}>...</div>}
                </div>

                {ivrSession && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, '*', 0, '#'].map((key) => (
                      <Button
                        key={key}
                        variant="secondary"
                        onClick={() => sendIvrDigit(String(key))}
                        disabled={ivrLoading || !ivrSession}
                      >
                        {key}
                      </Button>
                    ))}
                  </div>
                )}

                <Button onClick={resetIvr} variant="ghost" fullWidth style={{ marginTop: 16 }}>
                  Hang Up
                </Button>
              </div>
            )}
          </Card>

          <Alert severity="info" style={{ marginTop: 24 }}>
            <strong>How IVR works:</strong> Growers call a phone number and hear voice instructions.
            They press numbers on their keypad to navigate and submit reports. Works on any phone.
          </Alert>
        </div>
      )}

      {/* Recent USSD/IVR Reports */}
      {recentReports.length > 0 && (
        <div style={{ marginTop: 48 }}>
          <h2 style={{ marginBottom: 16 }}>Recent Basic Phone Reports</h2>
          <Card>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--color-border)', textAlign: 'left' }}>
                    <th style={{ padding: '12px 8px', fontWeight: 600 }}>Channel</th>
                    <th style={{ padding: '12px 8px', fontWeight: 600 }}>Problem</th>
                    <th style={{ padding: '12px 8px', fontWeight: 600 }}>Severity</th>
                    <th style={{ padding: '12px 8px', fontWeight: 600 }}>Area</th>
                    <th style={{ padding: '12px 8px', fontWeight: 600 }}>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {recentReports.map((report) => (
                    <tr key={report.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                      <td style={{ padding: '12px 8px' }}>
                        <Badge variant={report.input_channel === 'USSD' ? 'info' : 'warning'}>
                          {report.input_channel === 'USSD' ? <Smartphone size={14} /> : <Phone size={14} />}
                          {report.input_channel}
                        </Badge>
                      </td>
                      <td style={{ padding: '12px 8px' }}>
                        {report.reported_problem?.replace(/_/g, ' ') || 'Unknown'}
                      </td>
                      <td style={{ padding: '12px 8px' }}>
                        <Badge variant={
                          report.reported_severity === 'high' ? 'error' :
                          report.reported_severity === 'medium' ? 'warning' : 'default'
                        }>
                          {report.reported_severity || 'unknown'}
                        </Badge>
                      </td>
                      <td style={{ padding: '12px 8px' }}>{report.area || 'Unknown'}</td>
                      <td style={{ padding: '12px 8px', color: 'var(--color-text-muted)' }}>
                        {new Date(report.created_at).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
