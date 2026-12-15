import { Stack } from 'expo-router';
import * as Speech from 'expo-speech';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { endIvrSession, sendIvrEvent } from '../api';
import { AppText, Button, Card, Heading, Notice, Page, uiStyles } from '../components/ui';
import { useLanguage } from '../i18n';
import { colors } from '../theme';

type RecognitionModule = typeof import('expo-speech-recognition').ExpoSpeechRecognitionModule;
type Listener = { remove: () => void };

export default function VoiceScreen() {
  const { t, language } = useLanguage();
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [ivrState, setIvrState] = useState('main');
  const [messages, setMessages] = useState<string[]>([]);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speechUnavailable, setSpeechUnavailable] = useState(false);
  const recognitionRef = useRef<RecognitionModule | null>(null);
  const listenersRef = useRef<Listener[]>([]);

  useEffect(() => () => {
    listenersRef.current.forEach((listener) => listener.remove());
    if (recognitionRef.current) recognitionRef.current.stop();
    void Speech.stop();
  }, []);

  const startIvr = async () => {
    setBusy(true);
    setError('');
    const id = `mobile-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      const response = await sendIvrEvent(id);
      setSessionId(response.action === 'continue' ? id : null);
      setIvrState(response.state || 'main');
      setMessages([cleanIvrMessage(response.message)]);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : t('ivrUnavailable'));
    } finally {
      setBusy(false);
    }
  };

  const pressDigit = async (digit: string) => {
    if (!sessionId || busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await sendIvrEvent(sessionId, digit);
      const message = cleanIvrMessage(response.message);
      setMessages((existing) => [...existing, `Key ${digit}`, message]);
      setIvrState(response.state || (response.action === 'end' ? 'done' : ivrState));
      if (response.action === 'end') setSessionId(null);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : t('ivrUnavailable'));
    } finally {
      setBusy(false);
    }
  };

  const hangUp = async () => {
    if (!sessionId) return;
    setBusy(true);
    try {
      await endIvrSession(sessionId);
      setMessages((existing) => [...existing, t('endIvr')]);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : t('ivrUnavailable'));
    } finally {
      setSessionId(null);
      setIvrState('done');
      setBusy(false);
    }
  };

  const startListening = async () => {
    setError('');
    try {
      const speechRecognition = await import('expo-speech-recognition');
      const recognition = speechRecognition.ExpoSpeechRecognitionModule;
      if (!recognition.isRecognitionAvailable()) {
        setSpeechUnavailable(true);
        return;
      }
      const permission = await recognition.requestPermissionsAsync();
      if (!permission.granted) {
        setError(t('micPermission'));
        return;
      }
      listenersRef.current.forEach((listener) => listener.remove());
      listenersRef.current = [
        recognition.addListener('result', (event) => {
          const words = event.results.map((item) => item.transcript).join(' ');
          if (words) setTranscript(words);
        }),
        recognition.addListener('error', (event) => {
          setError(`${event.message || event.error}. ${t('noSpeech')}`);
          setListening(false);
        }),
        recognition.addListener('end', () => setListening(false)),
      ];
      recognitionRef.current = recognition;
      setListening(true);
      recognition.start({
        lang: language === 'rw' ? 'rw-RW' : 'en-US',
        interimResults: true,
        continuous: false,
        maxAlternatives: 1,
      });
    } catch {
      setSpeechUnavailable(true);
      setError(t('noSpeech'));
    }
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
    setListening(false);
  };

  const readResponse = async () => {
    const message = messages[messages.length - 1];
    if (!message) return;
    try {
      const voices = await Speech.getAvailableVoicesAsync();
      const prefix = language === 'rw' ? 'rw' : 'en';
      const voice = voices.find((item) => item.language.toLowerCase().startsWith(prefix));
      if (!voice) {
        setError(t('noVoice'));
        return;
      }
      Speech.speak(message, { language: voice.language, voice: voice.identifier });
    } catch (speechError) {
      setError(speechError instanceof Error ? speechError.message : t('noVoice'));
    }
  };

  const availableDigits = ivrState === 'main'
    ? ['1', '2', '3', '4']
    : ivrState === 'problem'
      ? ['1', '2', '3', '4', '5', '6', '7']
      : ivrState === 'severity' || ivrState === 'language'
        ? ['1', '2', '3', '4']
        : ivrState === 'area'
          ? ['1', '2', '3', '4', '5', '6', '7', '8', '9']
          : [];

  return (
    <Page>
      <Stack.Screen options={{ title: t('voice') }} />
      <Heading title={t('voice')} subtitle={t('voiceBody')} />
      <Notice>{t('languageNotice')}</Notice>
      <Card>
        <AppText style={uiStyles.sectionTitle}>{t('voice')}</AppText>
        {!sessionId ? (
          <Button label={t('startIvr')} onPress={() => void startIvr()} busy={busy} />
        ) : (
          <View style={styles.keypadArea}>
            <AppText style={styles.prompt}>{t('continuePrompt')}</AppText>
            <View style={styles.keypad}>
              {availableDigits.map((digit) => (
                <Button
                  key={digit}
                  label={digit}
                  variant="secondary"
                  disabled={busy}
                  onPress={() => void pressDigit(digit)}
                  style={styles.key}
                />
              ))}
            </View>
            <Button label={t('endIvr')} variant="quiet" onPress={() => void hangUp()} busy={busy} />
          </View>
        )}
        {messages.length > 0 ? (
          <View style={styles.messages}>
            {messages.map((message, index) => (
              <AppText key={`${index}-${message}`} style={styles.message}>{message}</AppText>
            ))}
            <Button label={t('listen')} variant="secondary" onPress={() => void readResponse()} />
          </View>
        ) : null}
        {error ? <Notice tone="warning">{error}</Notice> : null}
      </Card>

      <Card>
        <AppText style={uiStyles.sectionTitle}>{t('speak')}</AppText>
        <AppText style={uiStyles.body}>{t('transcriptHint')}</AppText>
        <Button
          label={listening ? t('stopListening') : t('speak')}
          onPress={() => listening ? stopListening() : void startListening()}
          variant={listening ? 'danger' : 'primary'}
        />
        {speechUnavailable ? <Notice tone="warning">{t('noSpeech')}</Notice> : null}
        <AppText style={styles.transcriptLabel}>{t('transcript')}</AppText>
        <AppText selectable style={styles.transcript}>{transcript || t('none')}</AppText>
        {transcript ? <Notice>{t('chooseProblem')}: use the IVR keypad above to submit a categorical observation. Dictation itself is not sent or interpreted as an AI diagnosis.</Notice> : null}
      </Card>

      <Notice tone="warning">{t('loginUnavailable')}</Notice>
      <AppText style={styles.note}>{t('supportUnavailable')}</AppText>
    </Page>
  );
}

function cleanIvrMessage(message: string) {
  return message.replace(/^(CON|END)\s*/, '').trim();
}

const styles = StyleSheet.create({
  keypadArea: { gap: 12 },
  prompt: { color: colors.muted, fontSize: 14 },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, justifyContent: 'center' },
  key: { flexBasis: '27%', minHeight: 55 },
  messages: { backgroundColor: colors.pale, borderRadius: 12, gap: 10, padding: 12 },
  message: { color: colors.ink, fontSize: 15, lineHeight: 22 },
  transcriptLabel: { color: colors.muted, fontSize: 12, fontWeight: '800', textTransform: 'uppercase' },
  transcript: { backgroundColor: colors.pale, borderRadius: 10, color: colors.ink, fontSize: 15, lineHeight: 22, minHeight: 48, padding: 12 },
  note: { color: colors.muted, fontSize: 12, lineHeight: 18 },
});
