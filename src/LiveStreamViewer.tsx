import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card, CardContent, Input, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { liveStreams, playerUrl, type LiveStream, type StreamOwner } from './lib/liveStreams';

const REFRESH_MS = 15_000;

export function useLiveStream({ kind, id }: StreamOwner) {
  const [stream, setStream] = useState<LiveStream | null>(null);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try {
      setStream(await liveStreams.get({ kind, id }));
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The stream could not be loaded.');
    }
  }, [kind, id]);
  useEffect(() => {
    setStream(null);
    void refresh();
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);
  return { stream, setStream, error, refresh };
}

export default function LiveStreamViewer({ owner, onBack }: { owner: StreamOwner; onBack(): void }) {
  const { stream, setStream, error, refresh } = useLiveStream(owner);
  const [chosenId, setChosenId] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');

  const camera = stream?.cameras.find((item) => item.id === chosenId)
    ?? stream?.cameras.find((item) => item.active) ?? stream?.cameras[0];
  const src = camera ? playerUrl(camera.embedUrl, window.location.hostname) : null;

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true); setChatError('');
    try {
      setStream(await liveStreams.chat(owner, text.trim()));
      setText('');
    } catch (cause) { setChatError(cause instanceof Error ? cause.message : 'Your message was not sent.'); }
    finally { setSending(false); }
  }

  const back = <Button variant="outline" size="sm" onClick={onBack}>Back</Button>;
  if (!stream) {
    return <Card><CardContent className="space-y-4 p-6 pt-6">
      {error
        ? <><p role="alert" className="text-sm text-red-700">{error}</p><Button size="sm" onClick={() => void refresh()}>Try again</Button></>
        : <Spinner label="Loading the stream" />}
      <div>{back}</div>
    </CardContent></Card>;
  }
  if (stream.status !== 'LIVE') {
    return <Card><CardContent className="space-y-4 p-6 pt-6">
      <PageHeader
        title={stream.status === 'ENDED' ? 'This broadcast has ended' : 'The stream has not started yet'}
        description={stream.status === 'ENDED' ? 'Thank you for watching.' : 'This page updates by itself when the organiser goes live.'}
      />
      {back}
    </CardContent></Card>;
  }
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3"><h1 className="text-xl font-semibold">{stream.title || 'Live stream'}</h1><Badge variant="danger">Live</Badge></div>
      {back}
    </div>
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-3 lg:col-span-2">
        <div className="aspect-video overflow-hidden rounded-lg bg-black">
          {src
            ? <iframe key={src} src={src} title={camera?.label ?? 'Live video'} className="h-full w-full border-0" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
            : <p className="grid h-full place-items-center text-sm text-white">There is no video to show yet.</p>}
        </div>
        {stream.cameras.length > 1 ? <div className="flex flex-wrap gap-2" role="group" aria-label="Choose a video">
          {stream.cameras.map((item) => <Button key={item.id} size="sm" variant={item.id === camera?.id ? undefined : 'outline'} aria-pressed={item.id === camera?.id} onClick={() => setChosenId(item.id)}>{item.label}</Button>)}
        </div> : null}
      </div>
      <Card><CardContent className="flex h-full flex-col gap-3 p-4 pt-4">
        <h2 className="font-semibold">Chat</h2>
        <ul className="max-h-80 flex-1 space-y-2 overflow-y-auto text-sm" aria-live="polite">
          {stream.messages.length === 0 ? <li className="text-slate-600">No messages yet.</li> : null}
          {[...stream.messages].reverse().map((message) => <li key={message.id} className={message.commentary ? 'rounded-md bg-emerald-50 p-2' : undefined}>
            <span className="font-medium">{message.commentary ? 'Commentary' : message.authorName}</span> <span className="break-words text-slate-700">{message.text}</span>
          </li>)}
        </ul>
        <form className="flex gap-2" onSubmit={send}>
          <Input aria-label="Your message" placeholder="Say something" maxLength={500} value={text} onChange={(event) => setText(event.target.value)} />
          <Button type="submit" size="sm" disabled={sending || !text.trim()}>Send</Button>
        </form>
        {chatError ? <p role="alert" className="text-sm text-red-700">{chatError}</p> : null}
      </CardContent></Card>
    </div>
  </div>;
}
