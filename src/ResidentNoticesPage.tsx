import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, Card, CardContent, EmptyState, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

/** What the server sends: the text of a notice is its `body`. */
interface Notice {
  id: number; title: string; body: string; category?: string | null; priority?: string | null; pinned?: boolean;
  requiresAcknowledgement?: boolean; acknowledgedByCurrentUser?: boolean; createdAt?: string | null;
}

export default function ResidentNoticesPage() {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setNotices((await api.get<Notice[] | null>('/v1/notices')) ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load announcements.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function acknowledge(id: number) {
    setBusyId(id);
    setError('');
    setStatusMsg('');
    try {
      const updated = await api.post<Notice>(`/v1/notices/${id}/acknowledge`, {});
      setNotices((cur) => cur.map((n) => (n.id === id ? { ...n, ...updated, acknowledgedByCurrentUser: true } : n)));
      setStatusMsg('Notice acknowledged.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not acknowledge notice.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Community Announcements"
        description="Official circulars, maintenance alerts, and statutory notices for your community."
        actions={<Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {statusMsg ? <NotificationBanner variant="success">{statusMsg}</NotificationBanner> : null}

      {loading ? <div className="grid min-h-36 place-items-center"><Spinner label="Loading announcements" /></div> : notices.length === 0 ? (
        <EmptyState title="No active announcements" description="There are no published announcements for your community right now." />
      ) : (
        <div className="space-y-3">
          {notices.map((item) => (
            <Card key={item.id}>
              <CardContent className="space-y-2 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold">{item.title}</h2>
                    {item.priority === 'URGENT' ? <Badge variant="danger">Urgent</Badge> : item.priority === 'HIGH' ? <Badge variant="warning">High</Badge> : null}
                    {item.pinned ? <Badge variant="info">Pinned</Badge> : null}
                    {item.category ? <Badge>{item.category}</Badge> : null}
                  </div>
                  <span className="text-xs text-slate-500">
                    {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : ''}
                  </span>
                </div>
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{item.body}</p>
                {item.requiresAcknowledgement ? (
                  <div className="pt-2">
                    {item.acknowledgedByCurrentUser ? (
                      <Badge variant="success">Acknowledged</Badge>
                    ) : (
                      <Button size="sm" disabled={busyId === item.id} onClick={() => void acknowledge(item.id)}>
                        {busyId === item.id ? 'Confirming…' : 'Acknowledge notice'}
                      </Button>
                    )}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
