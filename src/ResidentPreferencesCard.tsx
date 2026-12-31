import { useCallback, useEffect, useState } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  NotificationBanner,
  Spinner,
} from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

interface NotificationPref {
  id?: number;
  category: string;
  channel: string;
  isEnabled: boolean;
  quietHoursEnabled?: boolean;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  timezone?: string;
}

const ext = createPortalModulesApi(api);

function formatLabel(value: string): string {
  return value
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export default function ResidentPreferencesCard() {
  const [prefs, setPrefs] = useState<NotificationPref[]>([]);
  const [privacy, setPrivacy] = useState<PortalRecord>({});
  const [dataRights, setDataRights] = useState<PortalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [prefsError, setPrefsError] = useState('');
  const [privacyError, setPrivacyError] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setPrefsError('');
    setPrivacyError('');
    const [prefRes, privRes, drRes] = await Promise.allSettled([
      api.get<NotificationPref[]>('/v1/me/notification-preferences'),
      ext.getPrivacySettings(),
      ext.listMyDataRightsRequests(),
    ]);
    if (prefRes.status === 'fulfilled') setPrefs(Array.isArray(prefRes.value) ? prefRes.value : []);
    else setPrefsError(prefRes.reason instanceof Error ? prefRes.reason.message : 'Could not load notification preferences.');

    if (privRes.status === 'fulfilled') setPrivacy(privRes.value ?? {});
    else setPrivacyError(privRes.reason instanceof Error ? privRes.reason.message : 'Could not load privacy settings.');

    if (drRes.status === 'fulfilled') setDataRights(Array.isArray(drRes.value) ? drRes.value : []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function togglePreference(pref: NotificationPref) {
    const key = `${pref.category}:${pref.channel}`;
    setBusyKey(key);
    setNotice(null);
    const nextEnabled = !pref.isEnabled;
    try {
      const updated = await api.put<NotificationPref>('/v1/me/notification-preferences', {
        category: pref.category,
        channel: pref.channel,
        isEnabled: nextEnabled,
      });
      setPrefs((current) =>
        current.map((item) =>
          item.category === pref.category && item.channel === pref.channel
            ? { ...item, isEnabled: updated?.isEnabled ?? nextEnabled }
            : item,
        ),
      );
      setNotice({
        variant: 'success',
        text: `${formatLabel(pref.category)} (${formatLabel(pref.channel)}) turned ${nextEnabled ? 'on' : 'off'}.`,
      });
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Could not update preference.' });
    } finally {
      setBusyKey('');
    }
  }

  async function toggleDirectoryVisibility() {
    setBusyKey('privacy-directory');
    setNotice(null);
    const nextVisible = !(privacy.showFlatInDirectory ?? true);
    try {
      await ext.updatePrivacySettings({ ...privacy, showFlatInDirectory: nextVisible });
      setPrivacy((current) => ({ ...current, showFlatInDirectory: nextVisible }));
      setNotice({
        variant: 'success',
        text: `Directory visibility turned ${nextVisible ? 'on' : 'off'}.`,
      });
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Could not update privacy settings.' });
    } finally {
      setBusyKey('');
    }
  }

  async function requestDataRight(requestType: 'EXPORT' | 'DELETE') {
    setBusyKey(`dr-${requestType}`);
    setNotice(null);
    try {
      await ext.createDataRightsRequest({ requestType });
      setNotice({
        variant: 'success',
        text: requestType === 'EXPORT' ? 'Data export request submitted.' : 'Account deletion request submitted for review.',
      });
      setDataRights(await ext.listMyDataRightsRequests());
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Could not submit request.' });
    } finally {
      setBusyKey('');
    }
  }

  const grouped = prefs.reduce<Record<string, NotificationPref[]>>((acc, item) => {
    const key = item.category || 'GENERAL';
    acc[key] = acc[key] ? [...acc[key], item] : [item];
    return acc;
  }, {});
  const categories = Object.keys(grouped).sort();
  const directoryVisible = privacy.showFlatInDirectory ?? true;

  return (
    <div className="space-y-5">
      {notice ? (
        <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.text}
        </NotificationBanner>
      ) : null}

      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-semibold">Notification Preferences</h2>
              <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                Choose which community alerts reach you on Push, Email, SMS, or WhatsApp.
              </p>
            </div>
            <Button size="sm" variant="outline" disabled={loading} onClick={() => void loadAll()}>
              Refresh
            </Button>
          </div>

          {loading ? (
            <div className="grid min-h-24 place-items-center"><Spinner label="Loading preferences" /></div>
          ) : prefsError ? (
            <p className="text-sm text-amber-800">{prefsError}</p>
          ) : categories.length === 0 ? (
            <EmptyState
              title="Default notifications active"
              description="No custom notification overrides have been set for your account yet."
            />
          ) : (
            <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
              {categories.map((cat) => (
                <div key={cat} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-sm font-semibold">{formatLabel(cat)}</span>
                  <div className="flex flex-wrap gap-2">
                    {grouped[cat].map((pref) => {
                      const key = `${pref.category}:${pref.channel}`;
                      const enabled = Boolean(pref.isEnabled);
                      return (
                        <Button
                          key={key}
                          size="sm"
                          variant={enabled ? 'primary' : 'outline'}
                          disabled={busyKey === key}
                          aria-pressed={enabled}
                          onClick={() => void togglePreference(pref)}
                        >
                          {formatLabel(pref.channel)}: {enabled ? 'On' : 'Off'}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-5">
          <div>
            <h2 className="font-semibold">DPDP Privacy &amp; Data Rights</h2>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">
              Control your community directory visibility and request an export or deletion of your personal data.
            </p>
          </div>

          {privacyError ? (
            <p className="text-sm text-amber-800">{privacyError}</p>
          ) : (
            <div className="flex flex-col gap-3 rounded-lg border border-[var(--border)] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm">
                <p className="font-medium">Resident directory visibility</p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Currently <strong>{directoryVisible ? 'Visible to neighbors' : 'Hidden'}</strong>
                </p>
              </div>
              <Button
                size="sm"
                variant={directoryVisible ? 'outline' : 'primary'}
                disabled={busyKey === 'privacy-directory'}
                onClick={() => void toggleDirectoryVisibility()}
              >
                {directoryVisible ? 'Hide from directory' : 'Show in directory'}
              </Button>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={busyKey === 'dr-EXPORT'}
              onClick={() => void requestDataRight('EXPORT')}
            >
              Request Data Export
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busyKey === 'dr-DELETE'}
              onClick={() => void requestDataRight('DELETE')}
            >
              Request Data Deletion
            </Button>
          </div>

          {dataRights.length > 0 ? (
            <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
              {dataRights.map((dr, idx) => (
                <div key={String(dr.id ?? idx)} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <span>{String(dr.requestType ?? 'REQUEST')}</span>
                  <Badge variant="default">{String(dr.status ?? 'PENDING')}</Badge>
                </div>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
