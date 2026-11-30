import { useState, useEffect } from 'react';
import { Phone, Smartphone, AlertCircle, CheckCircle, Activity, Users, TrendingUp, BarChart3 } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation.js';
import Button from '../../components/Button.jsx';
import Card from '../../components/Card.jsx';
import Alert from '../../components/Alert.jsx';
import Badge from '../../components/Badge.jsx';

export default function ChannelSimulator() {
  const { t } = useTranslation();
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
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .slice(0, 10);
      setRecentReports(combined);
    } catch (error) {
      console.error('Failed to load recent reports:', error);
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
          <CheckCircle size={18} /> <strong>Backend Connected</strong> — Ready for testing
        </Alert>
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
      <div style={{ display: 'grid', gridTemplateColumns: recentReports.length > 0 ? '2fr 1fr' : '1fr', gap: 24 }}>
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
                    background: '#1a1a1a',
                    border: '2px solid #333',
                    borderRadius: 16,
                    padding: 24,
                    marginBottom: 20,
                    fontFamily: 'monospace',
                    fontSize: 15,
                    color: '#00ff00',
                    whiteSpace: 'pre-wrap',
                    minHeight: 140,
                    boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
                  }}>
                    {ussdResponse.message.replace('CON ', '').replace('END ', '')}
                  </div>

                  {ussdResponse.action === 'continue' && (
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 1fr)',
                      gap: 10,
                      marginBottom: 16,
                    }}>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, '*', 0, '#'].map((num) => (
                        <button
                          key={num}
                          onClick={() => handleUssdInput(String(num))}
                          disabled={ussdLoading}
                          style={{
                            height: 56,
                            border: '2px solid var(--color-border)',
                            borderRadius: 12,
                            background: 'var(--color-surface)',
                            fontSize: 20,
                            fontWeight: 700,
                            cursor: 'pointer',
                            transition: 'all 0.15s',
                          }}
                          onMouseOver={(e) => {
                            e.target.style.background = 'var(--color-primary)';
                            e.target.style.color = 'white';
                            e.target.style.borderColor = 'var(--color-primary)';
                          }}
                          onMouseOut={(e) => {
                            e.target.style.background = 'var(--color-surface)';
                            e.target.style.color = 'var(--color-text)';
                            e.target.style.borderColor = 'var(--color-border)';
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
                Simulate calling the FloraGuard hotline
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
                    background: 'var(--color-bg)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 16,
                    padding: 20,
                    marginBottom: 20,
                    maxHeight: 360,
                    overflowY: 'auto',
                  }}>
                    {ivrMessages.map((msg, i) => (
                      <div
                        key={i}
                        style={{
                          marginBottom: 12,
                          padding: '10px 14px',
                          borderRadius: 10,
                          background: msg.role === 'system' ? 'var(--color-surface)' : 'var(--color-primary-tint)',
                          fontSize: 14,
                          borderLeft: `3px solid ${msg.role === 'system' ? 'var(--color-text-muted)' : 'var(--color-primary)'}`,
                        }}
                      >
                        <strong style={{ fontSize: 12, opacity: 0.7 }}>
                          {msg.role === 'system' ? '🔊 System' : '👤 You'}
                        </strong>
                        <div style={{ marginTop: 4 }}>{msg.text}</div>
                      </div>
                    ))}
                    {ivrLoading && (
                      <div style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: 12 }}>
                        Processing...
                      </div>
                    )}
                  </div>

                  {ivrSession && (
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 1fr)',
                      gap: 10,
                      marginBottom: 16,
                    }}>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, '*', 0, '#'].map((key) => (
                        <button
                          key={key}
                          onClick={() => sendIvrDigit(String(key))}
                          disabled={ivrLoading || !ivrSession}
                          style={{
                            height: 56,
                            border: '2px solid var(--color-border)',
                            borderRadius: 12,
                            background: 'var(--color-surface)',
                            fontSize: 20,
                            fontWeight: 700,
                            cursor: 'pointer',
                            transition: 'all 0.15s',
                          }}
                          onMouseOver={(e) => {
                            e.target.style.background = 'var(--color-accent)';
                            e.target.style.color = 'white';
                            e.target.style.borderColor = 'var(--color-accent)';
                          }}
                          onMouseOut={(e) => {
                            e.target.style.background = 'var(--color-surface)';
                            e.target.style.color = 'var(--color-text)';
                            e.target.style.borderColor = 'var(--color-border)';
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

        {/* Recent Reports Sidebar */}
        {recentReports.length > 0 && (
          <Card style={{ padding: 20, maxHeight: 600, overflowY: 'auto' }}>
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
                    {report.area} • {new Date(report.created_at).toLocaleTimeString()}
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
