// Sänder livebild från webbkamera eller mobilens kamera (LIVE-01).
// Varje bildruta maskas innan den skickas (MASK-01, MASK-03).
import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../api/client';
import { seedUri, Button, C, P, Row, Segmented } from '../ui/kit';
import { maskCanvas, loadDetector } from './faceMask';

const FPS = 2;
const WIDTH = 720;

export function CameraStreamer({ token, onStopped, compact }: { token: string; onStopped?: (reason?: string) => void; compact?: boolean }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState<string>('');
  const [source, setSource] = useState<'camera' | 'demo'>('camera');
  const [status, setStatus] = useState<string>('Startar kameran…');
  const [state, setState] = useState<'starting' | 'live' | 'held' | 'error' | 'closed'>('starting');
  const [faces, setFaces] = useState(0);
  const [running, setRunning] = useState(true);
  const streamRef = useRef<MediaStream | null>(null);
  const demoImg = useRef<HTMLImageElement | null>(null);

  // Starta kamera eller demokälla
  useEffect(() => {
    let cancelled = false;
    (async () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      if (source === 'demo') {
        const i = new Image();
        i.src = seedUri('table-kumla') ?? '';
        await new Promise((r) => { i.onload = r; i.onerror = r; });
        demoImg.current = i;
        setStatus('Demokälla aktiv');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: deviceId ? { deviceId: { exact: deviceId }, width: 1280 } : { facingMode: 'environment', width: 1280 }, audio: false, // ljud av (DR-03)
        });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        stream.getVideoTracks()[0].addEventListener('ended', () => { setState('error'); setStatus('Kameran kopplades ur. Välj kamera på nytt.'); });
        if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play().catch(() => {}); }
        const all = await navigator.mediaDevices.enumerateDevices();
        setDevices(all.filter((d) => d.kind === 'videoinput'));
        setStatus('Kameran är igång');
      } catch (e: any) {
        setState('error');
        setStatus('Ingen kamerabehörighet eller ingen kamera hittades. ' + (e?.message ?? ''));
      }
    })();
    return () => { cancelled = true; };
  }, [deviceId, source]);

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  // Håll skärmen vaken på en stationär telefon
  useEffect(() => {
    let lock: any = null;
    (navigator as any).wakeLock?.request?.('screen').then((l: any) => { lock = l; }).catch(() => {});
    return () => { lock?.release?.(); };
  }, []);

  // Bildloop: rita, maska, skicka
  useEffect(() => {
    if (!running) return;
    let stop = false;
    let busy = false;
    loadDetector().catch(() => {});
    const tick = async () => {
      if (stop || busy) return;
      busy = true;
      try {
        const c = canvasRef.current!;
        const ctx = c.getContext('2d')!;
        let w = 0, h = 0;
        if (source === 'demo' && demoImg.current?.naturalWidth) {
          w = demoImg.current.naturalWidth; h = demoImg.current.naturalHeight;
          c.width = WIDTH; c.height = Math.round((WIDTH * h) / w);
          const jitter = Math.sin(Date.now() / 900) * 4;
          ctx.drawImage(demoImg.current, jitter - 5, 0, c.width + 10, c.height);
        } else if (videoRef.current && videoRef.current.videoWidth) {
          w = videoRef.current.videoWidth; h = videoRef.current.videoHeight;
          c.width = WIDTH; c.height = Math.round((WIDTH * h) / w);
          ctx.drawImage(videoRef.current, 0, 0, c.width, c.height);
        } else { busy = false; return; }
        let data: string | null = null;
        let paused = false;
        try {
          const r = await maskCanvas(c);
          setFaces(r.faces);
          data = c.toDataURL('image/jpeg', 0.6);
        } catch {
          paused = true; // maskningen fungerar inte: håll tillbaka bilden
          ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height);
        }
        const r = await api.sendFrame(token, data, paused, w / h);
        if (r.error) { setState('error'); setStatus(r.error); if (/bortkopplad/.test(r.error)) { stop = true; onStopped?.(r.error); } }
        else if (paused) { setState('held'); setStatus('Bild tillfälligt pausad: ansiktsmaskningen laddas eller fungerar inte.'); }
        else if (!r.broadcast) { setState('closed'); setStatus('Bordet eller marknadsplatsen är stängd just nu. Ingen bild visas för besökare.'); }
        else { setState('live'); setStatus('Sänder live'); }
      } finally { busy = false; }
    };
    const i = setInterval(tick, 1000 / FPS);
    return () => { stop = true; clearInterval(i); };
  }, [token, running, source]);

  const color = state === 'live' ? C.live : state === 'held' ? C.warn : state === 'error' ? C.danger : C.offline;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ width: '100%', backgroundColor: '#111', borderRadius: 12, overflow: 'hidden', position: 'relative' as any }}>
        {/* @ts-ignore - DOM-element på webben */}
        <video ref={videoRef} muted playsInline style={{ display: 'none' }} />
        {/* @ts-ignore */}
        <canvas ref={canvasRef} style={{ width: '100%', display: 'block', maxHeight: compact ? 320 : 560, objectFit: 'contain' }} />
        <View style={{ position: 'absolute', top: 8, left: 8, backgroundColor: color, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>{state === 'live' ? '● LIVE' : state === 'held' ? 'PAUSAD' : state === 'closed' ? 'STÄNGT' : state === 'error' ? 'FEL' : 'STARTAR'}</Text>
        </View>
      </View>
      <P style={{ color }}>{status}{faces ? ` · ${faces} ansikte${faces > 1 ? 'n' : ''} maskerat` : ''}</P>
      <P muted style={{ fontSize: 12 }}>Förhandsbilden visar exakt det besökarna ser. Ljud sänds aldrig.</P>
      <Segmented label="Bildkälla" value={source} onChange={setSource} options={[{ value: 'camera', label: 'Kamera' }, { value: 'demo', label: 'Demobild (utan kamera)' }]} />
      {source === 'camera' && devices.length > 1 && (
        <Row wrap>
          {devices.map((d, i) => (
            <Button key={d.deviceId} small kind={deviceId === d.deviceId ? 'primary' : 'secondary'} title={d.label || `Kamera ${i + 1}`} onPress={() => setDeviceId(d.deviceId)} />
          ))}
        </Row>
      )}
      <Row wrap>
        <Button small kind={running ? 'secondary' : 'primary'} title={running ? 'Pausa sändningen' : 'Fortsätt sända'} onPress={() => setRunning((r) => !r)} />
      </Row>
    </View>
  );
}
