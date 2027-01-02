import { useEffect, useState, type FormEvent } from 'react';
import { createWorkforceApi } from '@manacommunityapp/api-sdk';
import type { MwJobApplication, MwJobListing, MwPoolApplication, MwPoolListing, MwSkillPassport } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, DataTable, FormField, Input, Modal, NotificationBanner, PageHeader, Select, Spinner, Textarea } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { unavailableReason } from './lib/availability';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from './lib/loadProblems';
import { LoadProblemsBanner } from './components/LoadProblemsBanner';

const wf = createWorkforceApi(api);

export default function ResidentWorkforcePage() {
  const [tab, setTab] = useState<'jobs' | 'shifts' | 'passport'>('jobs');
  const [search, setSearch] = useState('');
  const [jobs, setJobs] = useState<MwJobListing[]>([]);
  const [jobApps, setJobApps] = useState<MwJobApplication[]>([]);
  const [poolShifts, setPoolShifts] = useState<MwPoolListing[]>([]);
  const [poolApps, setPoolApps] = useState<MwPoolApplication[]>([]);
  const [passport, setPassport] = useState<MwSkillPassport | null>(null);
  const [passportError, setPassportError] = useState<string | null>(null);
  const [profile, setProfile] = useState({ bio: '', location: '', preferredRoles: '', availability: 'PART_TIME' as MwSkillPassport['availability'], isPublic: false });
  const [skillName, setSkillName] = useState('');
  const [applyTarget, setApplyTarget] = useState<MwJobListing | null>(null);
  const [coverNote, setCoverNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [problems, setProblems] = useState<LoadProblems>(NO_PROBLEMS);

  async function refresh() {
    setLoading(true);
    try {
      const [jobsRes, jobAppsRes, poolRes, poolAppsRes, passRes] = await Promise.allSettled([
        wf.getCommunityJobs(search.trim() || undefined),
        wf.getMyJobApplications(),
        wf.browseOpenPoolListings(),
        wf.getMyPoolApplications(),
        wf.getMyPassport(),
      ]);
      setProblems(findLoadProblems(['community jobs', 'job applications', 'open shifts', 'shift applications'], [jobsRes, jobAppsRes, poolRes, poolAppsRes]));
      setJobs(jobsRes.status === 'fulfilled' ? jobsRes.value : []);
      setJobApps(jobAppsRes.status === 'fulfilled' ? jobAppsRes.value : []);
      setPoolShifts(poolRes.status === 'fulfilled' ? poolRes.value : []);
      setPoolApps(poolAppsRes.status === 'fulfilled' ? poolAppsRes.value : []);
      if (passRes.status === 'fulfilled') {
        setPassport(passRes.value);
        setPassportError(null);
        if (passRes.value) {
          setProfile({
            bio: passRes.value.bio ?? '',
            location: passRes.value.location ?? '',
            preferredRoles: passRes.value.preferredRoles ?? '',
            availability: passRes.value.availability ?? 'UNAVAILABLE',
            isPublic: passRes.value.isPublic ?? false,
          });
        }
      } else {
        setPassport(null);
        setPassportError(unavailableReason(passRes.reason, 'Skill Passport'));
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function handleJobApply(event: FormEvent) {
    event.preventDefault();
    if (!applyTarget) return;
    setBusy(true);
    setMessage(null);
    try {
      await wf.applyToJob(applyTarget.id, coverNote.trim() || undefined, passport?.id);
      setApplyTarget(null);
      setCoverNote('');
      setMessage({ kind: 'success', text: 'Job application submitted.' });
      await refresh();
    } catch (cause) {
      setMessage({ kind: 'error', text: cause instanceof Error ? cause.message : 'Failed to submit application.' });
    } finally {
      setBusy(false);
    }
  }

  async function handlePoolConsent(appId: number) {
    setBusy(true);
    setMessage(null);
    try {
      const contract = await wf.getPoolContractByApplication(appId);
      await wf.consentToPoolContract(contract.id, `res-consent-${contract.id}-${appId}`);
      setMessage({ kind: 'success', text: 'Shift contract consent recorded.' });
      await refresh();
    } catch (cause) {
      setMessage({ kind: 'error', text: cause instanceof Error ? cause.message : 'Could not record consent.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleSavePassport(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const updated = await wf.updatePassport(profile);
      setPassport(updated);
      setMessage({ kind: 'success', text: 'Skill Passport updated.' });
    } catch (cause) {
      setMessage({ kind: 'error', text: cause instanceof Error ? cause.message : 'Could not save Skill Passport.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleAddSkill(event: FormEvent) {
    event.preventDefault();
    if (!skillName.trim()) return;
    setBusy(true);
    try {
      await wf.addSkill({ skillName: skillName.trim(), proficiency: 'INTERMEDIATE' });
      setSkillName('');
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  const appliedJobIds = new Set(jobApps.map((a) => a.jobId));
  const appliedPoolIds = new Set(poolApps.map((a) => a.listingId));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Community Workforce Network"
        description="Discover local jobs and part-time shifts across Mana businesses, and maintain your consent-controlled Skill Passport."
      />
      {message ? <NotificationBanner variant={message.kind}>{message.text}</NotificationBanner> : null}

      <LoadProblemsBanner problems={problems} onRetry={() => void refresh()} />

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={tab === 'jobs' ? 'primary' : 'outline'} onClick={() => setTab('jobs')}>Job Board ({jobs.length})</Button>
        <Button size="sm" variant={tab === 'shifts' ? 'primary' : 'outline'} onClick={() => setTab('shifts')}>Open Shifts ({poolShifts.length})</Button>
        <Button size="sm" variant={tab === 'passport' ? 'primary' : 'outline'} onClick={() => setTab('passport')}>Skill Passport</Button>
      </div>

      {loading ? <Spinner label="Loading workforce opportunities" /> : null}

      {tab === 'jobs' ? (
        <div className="space-y-4">
          <div className="flex max-w-md gap-2">
            <Input id="res-job-search" aria-label="Search community jobs" placeholder="Search role or keyword…" value={search} onChange={(e) => setSearch(e.target.value)} />
            <Button variant="outline" onClick={() => void refresh()}>Search</Button>
          </div>
          <DataTable
            rows={jobs}
            getRowId={(r) => r.id}
            emptyState="No community jobs available right now."
            columns={[
              { key: 'title', header: 'Role' },
              { key: 'employmentType', header: 'Type' },
              { key: 'location', header: 'Location', cell: (r) => r.location ?? (r.isRemote ? 'Remote' : '—') },
              {
                key: 'action',
                header: 'Action',
                cell: (r) => appliedJobIds.has(r.id) ? <Badge variant="success">Applied</Badge> : <Button size="sm" onClick={() => setApplyTarget(r)}>Apply</Button>,
              },
            ]}
          />
          {jobApps.length > 0 ? (
            <Card>
              <CardContent className="space-y-3 p-5">
                <h2 className="text-base font-semibold">My Job Applications</h2>
                <DataTable
                  rows={jobApps}
                  getRowId={(r) => r.id}
                  columns={[
                    { key: 'jobTitle', header: 'Role', cell: (r) => r.jobTitle ?? `Job #${r.jobId}` },
                    { key: 'status', header: 'Status', cell: (r) => <Badge variant={r.status === 'OFFERED' ? 'success' : r.status === 'REJECTED' ? 'danger' : 'warning'}>{r.status}</Badge> },
                    { key: 'appliedAt', header: 'Applied On', cell: (r) => new Date(r.appliedAt).toLocaleDateString() },
                  ]}
                />
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}

      {tab === 'shifts' ? (
        <div className="space-y-6">
          <DataTable
            rows={poolShifts}
            getRowId={(r) => r.id}
            emptyState="No open shifts right now."
            columns={[
              { key: 'title', header: 'Shift' },
              { key: 'shiftDate', header: 'Date' },
              { key: 'time', header: 'Hours', cell: (r) => `${r.shiftStart}–${r.shiftEnd}` },
              { key: 'payRate', header: 'Pay', cell: (r) => (r.payRate ? `₹${r.payRate} (${r.payType})` : '—') },
              {
                key: 'action',
                header: 'Action',
                cell: (r) =>
                  appliedPoolIds.has(r.id) ? (
                    <Badge variant="success">Applied</Badge>
                  ) : (
                    <Button size="sm" disabled={busy} onClick={() => void wf.applyToPoolListing(r.id, undefined, passport?.id).then(refresh)}>Apply</Button>
                  ),
              },
            ]}
          />
          {poolApps.length > 0 ? (
            <Card>
              <CardContent className="space-y-3 p-5">
                <h2 className="text-base font-semibold">My Shift Applications</h2>
                <DataTable
                  rows={poolApps}
                  getRowId={(r) => r.id}
                  columns={[
                    { key: 'listingId', header: 'Shift', cell: (r) => `#${r.listingId}` },
                    { key: 'status', header: 'Status', cell: (r) => <Badge variant={r.status === 'ACCEPTED' ? 'success' : r.status === 'REJECTED' ? 'danger' : 'warning'}>{r.status}</Badge> },
                    {
                      key: 'consent',
                      header: 'Contract',
                      cell: (r) => r.status === 'ACCEPTED' ? <Button size="sm" disabled={busy} onClick={() => void handlePoolConsent(r.id)}>Consent</Button> : '—',
                    },
                  ]}
                />
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}

      {tab === 'passport' ? (
        <div className="space-y-6">
          {passportError ? (
            <NotificationBanner variant="error">{passportError}</NotificationBanner>
          ) : null}
          <Card>
            <CardContent className="p-5">
              <form className="space-y-4" onSubmit={handleSavePassport}>
                <FormField label="Bio" htmlFor="res-pp-bio">
                  <Textarea id="res-pp-bio" value={profile.bio} onChange={(e) => setProfile((p) => ({ ...p, bio: e.target.value }))} />
                </FormField>
                <div className="grid gap-4 sm:grid-cols-3">
                  <FormField label="Location" htmlFor="res-pp-loc">
                    <Input id="res-pp-loc" value={profile.location} onChange={(e) => setProfile((p) => ({ ...p, location: e.target.value }))} />
                  </FormField>
                  <FormField label="Preferred Roles" htmlFor="res-pp-roles">
                    <Input id="res-pp-roles" value={profile.preferredRoles} onChange={(e) => setProfile((p) => ({ ...p, preferredRoles: e.target.value }))} />
                  </FormField>
                  <FormField label="Availability" htmlFor="res-pp-avail">
                    <Select id="res-pp-avail" value={profile.availability} onChange={(e) => setProfile((p) => ({ ...p, availability: e.target.value as MwSkillPassport['availability'] }))}>
                      <option value="FULL_TIME">Full Time</option>
                      <option value="PART_TIME">Part Time</option>
                      <option value="GIG">Gig / Weekend</option>
                      <option value="UNAVAILABLE">Unavailable</option>
                    </Select>
                  </FormField>
                </div>
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input id="res-pp-public" type="checkbox" checked={profile.isPublic} onChange={(e) => setProfile((p) => ({ ...p, isPublic: e.target.checked }))} />
                  Share my Skill Passport with verified Mana employers
                </label>
                <Button type="submit" disabled={busy}>Save Skill Passport</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-4 p-5">
              <h2 className="text-base font-semibold">My Skills</h2>
              <form className="flex max-w-md gap-2" onSubmit={handleAddSkill}>
                <Input id="res-skill-name" aria-label="Add skill" placeholder="e.g. Delivery Driving, Plumbing, Coaching…" value={skillName} onChange={(e) => setSkillName(e.target.value)} />
                <Button type="submit" disabled={busy}>Add</Button>
              </form>
              <div className="flex flex-wrap gap-2">
                {(passport?.skills ?? []).map((s) => (
                  <Badge key={s.id} variant={s.isVerified ? 'success' : 'default'}>
                    {s.skillName}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <Modal open={Boolean(applyTarget)} onClose={() => setApplyTarget(null)} title={`Apply: ${applyTarget?.title ?? ''}`}>
        <form className="space-y-4" onSubmit={handleJobApply}>
          <FormField label="Cover Note" htmlFor="res-job-cover">
            <Textarea id="res-job-cover" value={coverNote} onChange={(e) => setCoverNote(e.target.value)} />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setApplyTarget(null)}>Cancel</Button>
            <Button type="submit" disabled={busy}>Submit</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
