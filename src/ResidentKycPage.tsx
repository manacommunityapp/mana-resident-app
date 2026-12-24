import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createHubApi } from '@manacommunityapp/api-sdk';
import type { KycStatusRecord } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const hubApi = createHubApi(api);

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default function ResidentKycPage({ communityId }: { communityId?: number }) {
  const [status, setStatus] = useState<KycStatusRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [pendingReqId, setPendingReqId] = useState<number | null>(null);

  const [idType, setIdType] = useState('PASSPORT');
  const [docNumber, setDocNumber] = useState('');
  const [documentUrl, setDocumentUrl] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const record = await hubApi.getMyKycStatus();
      setStatus(record);
      if (record?.id && record.status === 'OTP_SENT') setPendingReqId(record.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to fetch KYC status.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function initiateAadhaar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const digits = aadhaarNumber.replace(/\D/g, '');
    if (digits.length !== 12) {
      setError('Enter a valid 12-digit Aadhaar number (hashed locally before sending).');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const hash = await sha256Hex(digits);
      const res = await hubApi.initiateAadhaarKyc(hash, digits.slice(-4), communityId);
      setStatus(res);
      if (res.id) setPendingReqId(res.id);
      setNotice('OTP sent to your registered Aadhaar mobile.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not initiate Aadhaar verification.');
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pendingReqId) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await hubApi.verifyAadhaarKyc(pendingReqId, otp.trim());
      setStatus(res);
      setNotice(res.status === 'VERIFIED' ? 'KYC verified.' : 'OTP submitted.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'OTP verification failed.');
    } finally {
      setBusy(false);
    }
  }

  async function submitDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!docNumber.trim() || !documentUrl.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const clean = docNumber.trim();
      const hash = await sha256Hex(clean);
      const res = await hubApi.submitKycDocument(
        idType, hash, clean.slice(-4), documentUrl.trim(), communityId,
      );
      setStatus(res);
      setDocNumber('');
      setDocumentUrl('');
      setNotice('KYC document submitted for administrator review.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not submit KYC document.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title="KYC & Identity Verification" description="Verify your identity using privacy-preserving Aadhaar OTP or document review." />
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="font-semibold">Current status</h2>
            <p className="text-sm text-slate-600">{status ? `ID Type: ${status.idType || status.verificationType || 'KYC'} (ending ${status.idNumberLast4 || '****'})` : 'No KYC submission found yet.'}</p>
          </div>
          <Badge variant={status?.status === 'VERIFIED' ? 'success' : status?.status === 'REJECTED' ? 'danger' : 'warning'}>
            {loading ? 'Checking…' : status?.status || 'NOT_SUBMITTED'}
          </Badge>
        </CardContent>
      </Card>

      {loading ? <Spinner label="Loading KYC" /> : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardContent className="space-y-3 p-5">
              <h2 className="font-semibold">Aadhaar OTP verification</h2>
              <form className="space-y-3" onSubmit={initiateAadhaar}>
                <Input placeholder="12-digit Aadhaar number (hashed client-side)" value={aadhaarNumber} onChange={(e) => setAadhaarNumber(e.target.value)} />
                <Button type="submit" size="sm" disabled={busy}>Send OTP</Button>
              </form>
              {pendingReqId ? (
                <form className="space-y-3 border-t pt-3" onSubmit={verifyOtp}>
                  <Input placeholder="Enter 6-digit OTP" value={otp} onChange={(e) => setOtp(e.target.value)} />
                  <Button type="submit" size="sm" disabled={busy}>Verify OTP</Button>
                </form>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-5">
              <h2 className="font-semibold">Document verification</h2>
              <form className="space-y-3" onSubmit={submitDocument}>
                <select className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" value={idType} onChange={(e) => setIdType(e.target.value)}>
                  <option value="PASSPORT">Passport</option>
                  <option value="DRIVING_LICENSE">Driving License</option>
                  <option value="VOTER_ID">Voter ID</option>
                  <option value="PAN">PAN Card</option>
                </select>
                <Input required placeholder="Document number (hashed client-side)" value={docNumber} onChange={(e) => setDocNumber(e.target.value)} />
                <Input required placeholder="Uploaded document URL" value={documentUrl} onChange={(e) => setDocumentUrl(e.target.value)} />
                <Button type="submit" size="sm" disabled={busy}>Submit for review</Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
