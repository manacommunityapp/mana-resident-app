import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card, CardContent, EmptyState, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { createPortalModulesApi, type PortalRecord, type StoredUser } from '@manacommunityapp/api-sdk';
import { hasAnyRole } from '@manacommunityapp/auth-sdk';
import { api } from './lib/api';
import { findLoadProblems, NO_PROBLEMS, type LoadProblems } from './lib/loadProblems';
import { LoadProblemsBanner } from './components/LoadProblemsBanner';

const ext = createPortalModulesApi(api);

type Tab = 'explore' | 'invitations' | 'activity' | 'addresses' | 'services';

interface PublicSchool {
  id: number;
  code: string;
  name: string;
  institutionType?: string;
  board?: string;
  address?: string;
  micrositePath?: string;
  applyPath?: string;
}

interface DesignerSummary {
  providerId?: number;
  id?: number;
  businessName?: string;
  name?: string;
  area?: string;
  city?: string;
  specialization?: string;
}

interface FreshServiceability {
  isServiceable?: boolean;
  serviceable?: boolean;
  cityName?: string | null;
  zoneName?: string | null;
  postalCode?: string | null;
  minOrderAmount?: number | null;
  deliveryFee?: number | null;
  estimatedDeliveryMinutes?: number | null;
  message?: string | null;
}

interface FreshCatalogItem {
  id?: number;
  name?: string;
  price?: number;
  sellingPrice?: number;
  category?: string;
}

interface SavedAddress {
  id: number;
  label: string;
  addressType: string;
  addressLine1: string;
  addressLine2?: string | null;
  landmark?: string | null;
  area?: string | null;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
}

const ADDRESS_TYPES = [
  'INDEPENDENT_HOUSE',
  'APARTMENT',
  'VILLA',
  'OFFICE',
  'HOSTEL',
  'SCHOOL_COLLEGE',
  'BUSINESS',
  'PICKUP',
];

interface PublicListing {
  id: string;
  communityId: number | null;
  module: string;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  tags?: string[];
}

interface ExploreResponse {
  results: PublicListing[];
  total: number;
  facets?: Record<string, number>;
}

interface CircleInvitation {
  id: number;
  circleId: number;
  circleName?: string | null;
  status: string;
  expiresAt?: string | null;
}

interface CircleMembership {
  circleId: number;
  communityId: number;
  name: string;
  role: string;
  isExternal: boolean;
  status: string;
}

interface MembershipsResponse {
  hasResidentialCommunity: boolean;
  residentialCommunities: Array<{ id: number; name: string; role: string; status: string }>;
  socialCircles: CircleMembership[];
}

interface OpenPlayActivity {
  sessionId: number;
  sport?: string | null;
  skillLevel?: string | null;
  sessionDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  status?: string | null;
  confirmed?: boolean;
}

interface JoinSocietyRequestView {
  id: number;
  communityId: number;
  communityName?: string | null;
  flatNo: string;
  block?: string | null;
  note?: string | null;
  status: string;
  reason?: string | null;
  createdAt?: string | null;
}

interface EventRegistrationActivity {
  id: number;
  communityId?: number | null;
  programId?: number | null;
  title?: string | null;
  headCount?: number | null;
  status?: string | null;
  registeredAt?: string | null;
}

interface FacilityBookingActivity {
  id: number;
  bookingNumber?: string | null;
  resourceName?: string | null;
  bookingDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  status?: string | null;
}

interface SchoolEnquiryActivity {
  id: number;
  enquiry_code?: string | null;
  institution_name?: string | null;
  applicant_name?: string | null;
  target_class_name?: string | null;
  status?: string | null;
}

interface ActivityResponse {
  counts: {
    pendingInvitations: number;
    activeCircles: number;
    freshOrders: number;
    openPlaySessions?: number;
    eventRegistrations?: number;
    facilityBookings?: number;
    schoolEnquiries?: number;
    savedAddresses?: number;
  };
  pendingInvitations: CircleInvitation[];
  freshOrders: Array<Record<string, unknown>>;
  openPlaySessions?: OpenPlayActivity[];
  eventRegistrations?: EventRegistrationActivity[];
  facilityBookings?: FacilityBookingActivity[];
  schoolEnquiries?: SchoolEnquiryActivity[];
}

const EXPLORE_TYPES = ['', 'EVENT', 'SPORTS', 'MARKETPLACE', 'FRESH_PRODUCT', 'SERVICE'];

export default function StandaloneMyManaHub({
  user,
  onLogout,
  busy,
  embedded = false,
}: {
  user: StoredUser;
  onLogout?(): void;
  busy?: boolean;
  embedded?: boolean;
}) {
  const [tab, setTab] = useState<Tab>('explore');
  const displayName = user.fullName || user.email || String(user.userId);

  // Explore state
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');
  const [area, setArea] = useState('');
  const [moduleType, setModuleType] = useState('');
  const [exploreLoading, setExploreLoading] = useState(false);
  const [exploreError, setExploreError] = useState('');
  const [exploreData, setExploreData] = useState<ExploreResponse>({ results: [], total: 0 });

  // Invitations state
  const [invitations, setInvitations] = useState<CircleInvitation[]>([]);
  const [invLoading, setInvLoading] = useState(false);
  const [invError, setInvError] = useState('');
  const [invNotice, setInvNotice] = useState('');
  const [inviteToken, setInviteToken] = useState('');
  const [accepting, setAccepting] = useState(false);

  // Activity & Memberships state
  const [memberships, setMemberships] = useState<MembershipsResponse | null>(null);
  const [activity, setActivity] = useState<ActivityResponse | null>(null);
  const [joinRequests, setJoinRequests] = useState<JoinSocietyRequestView[]>([]);
  const [joinForm, setJoinForm] = useState({ inviteCode: '', flatNo: '', block: '', note: '' });
  const [joinSaving, setJoinSaving] = useState(false);
  const [joinError, setJoinError] = useState('');
  const [joinNotice, setJoinNotice] = useState('');
  const [circleForm, setCircleForm] = useState({
    name: '',
    categoryCode: 'GENERAL_SOCIAL',
    privacyType: 'PRIVATE',
    description: '',
  });
  const [circleSaving, setCircleSaving] = useState(false);
  const [circleError, setCircleError] = useState('');
  const [circleNotice, setCircleNotice] = useState('');
  const [actLoading, setActLoading] = useState(false);
  const [actError, setActError] = useState('');

  // Saved Addresses state
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [addrLoading, setAddrLoading] = useState(false);
  const [addrError, setAddrError] = useState('');
  const [addrNotice, setAddrNotice] = useState('');
  const [addrSaving, setAddrSaving] = useState(false);
  const [freshCheckLoading, setFreshCheckLoading] = useState(false);
  const [freshCheckResult, setFreshCheckResult] = useState<FreshServiceability | null>(null);
  const [freshCheckError, setFreshCheckError] = useState('');
  const [freshCatalog, setFreshCatalog] = useState<FreshCatalogItem[]>([]);
  const [newAddr, setNewAddr] = useState({
    label: 'HOME',
    addressType: 'INDEPENDENT_HOUSE',
    addressLine1: '',
    area: '',
    city: '',
    state: '',
    pincode: '',
    isDefault: true,
  });

  // Money & Services state
  const [svcLoading, setSvcLoading] = useState(false);
  const [svcError, setSvcError] = useState('');
  const [svcProblems, setSvcProblems] = useState<LoadProblems>(NO_PROBLEMS);
  const [pfmDash, setPfmDash] = useState<PortalRecord | null>(null);
  const [goldPrice, setGoldPrice] = useState<PortalRecord | null>(null);
  const [operatorCount, setOperatorCount] = useState(0);
  const [fdCount, setFdCount] = useState(0);
  const [schoolCity, setSchoolCity] = useState('');
  const [schoolQuery, setSchoolQuery] = useState('');
  const [schools, setSchools] = useState<PublicSchool[]>([]);
  const [enquiringSchool, setEnquiringSchool] = useState<PublicSchool | null>(null);
  const [enquiryForm, setEnquiryForm] = useState({ applicantName: '', guardianName: '', phone: '', email: '', targetClassName: '', notes: '' });
  const [enquirySaving, setEnquirySaving] = useState(false);
  const [enquiryFeedback, setEnquiryFeedback] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [submittedEnquiries, setSubmittedEnquiries] = useState<Array<{ code: string; schoolName: string; enquiryCode: string; applicantName: string; targetClassName?: string; createdAt: string }>>(() => {
    try {
      const raw = window.localStorage.getItem(`mana_school_enquiries_${user.userId}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [certToken, setCertToken] = useState('');
  const [certResult, setCertResult] = useState<{ valid?: boolean; message?: string; raw?: Record<string, unknown> } | null>(null);
  const [certLoading, setCertLoading] = useState(false);
  const [children, setChildren] = useState<Array<Record<string, unknown>>>([]);
  const [parentInbox, setParentInbox] = useState<Array<Record<string, unknown>>>([]);
  const [selectedChildId, setSelectedChildId] = useState<number | null>(null);
  const [childAttendance, setChildAttendance] = useState<Array<Record<string, unknown>>>([]);
  const [childAcademics, setChildAcademics] = useState<Array<Record<string, unknown>>>([]);
  const [childFeeInvoices, setChildFeeInvoices] = useState<Array<Record<string, unknown>>>([]);
  const [childFeePayments, setChildFeePayments] = useState<Array<Record<string, unknown>>>([]);
  const [childDetailLoading, setChildDetailLoading] = useState(false);
  const [childDetailError, setChildDetailError] = useState('');
  const [designerQuery, setDesignerQuery] = useState('');
  const [designers, setDesigners] = useState<DesignerSummary[]>([]);

  async function handleSubmitEnquiry(e: FormEvent) {
    e.preventDefault();
    if (!enquiringSchool || !enquiryForm.applicantName.trim()) return;
    setEnquirySaving(true);
    setEnquiryFeedback(null);
    try {
      const res = await api.post<Record<string, unknown>>(
        `/education/public/institutions/${encodeURIComponent(enquiringSchool.code)}/enquiries`,
        {
          applicantName: enquiryForm.applicantName.trim(),
          guardianName: enquiryForm.guardianName.trim() || displayName,
          phone: enquiryForm.phone.trim() || undefined,
          email: enquiryForm.email.trim() || user.email || undefined,
          targetClassName: enquiryForm.targetClassName.trim() || undefined,
          notes: enquiryForm.notes.trim() || undefined,
          source: 'PUBLIC_PORTAL',
        },
      );
      const refCode = String(res?.enquiry_code ?? res?.enquiryCode ?? res?.code ?? 'SUBMITTED');
      const next = [
        {
          code: enquiringSchool.code,
          schoolName: enquiringSchool.name,
          enquiryCode: refCode,
          applicantName: enquiryForm.applicantName.trim(),
          targetClassName: enquiryForm.targetClassName.trim() || undefined,
          createdAt: new Date().toISOString().slice(0, 10),
        },
        ...submittedEnquiries,
      ].slice(0, 20);
      setSubmittedEnquiries(next);
      try {
        window.localStorage.setItem(`mana_school_enquiries_${user.userId}`, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      setEnquiryFeedback({ variant: 'success', text: `Enquiry submitted to ${enquiringSchool.name} (ref: ${refCode}).` });
      setEnquiringSchool(null);
      setEnquiryForm({ applicantName: '', guardianName: '', phone: '', email: '', targetClassName: '', notes: '' });
    } catch (cause) {
      setEnquiryFeedback({ variant: 'error', text: cause instanceof Error ? cause.message : 'Could not submit school enquiry.' });
    } finally {
      setEnquirySaving(false);
    }
  }

  async function handleVerifyCertificate(e: FormEvent) {
    e.preventDefault();
    const token = certToken.trim();
    if (!token) return;
    setCertLoading(true);
    setCertResult(null);
    try {
      const res = await api.get<Record<string, unknown>>(`/education/certificates/verify/${encodeURIComponent(token)}`);
      setCertResult({ valid: Boolean(res?.valid ?? true), raw: res ?? {} });
    } catch (cause) {
      setCertResult({ valid: false, message: cause instanceof Error ? cause.message : 'Certificate could not be verified.' });
    } finally {
      setCertLoading(false);
    }
  }

  const runExplore = useCallback(async () => {
    setExploreLoading(true);
    setExploreError('');
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (city.trim()) params.set('city', city.trim());
      if (area.trim()) params.set('area', area.trim());
      if (moduleType) params.set('type', moduleType);
      const qs = params.toString();
      const res = await api.get<ExploreResponse>(`/public/v1/explore${qs ? `?${qs}` : ''}`);
      setExploreData({ results: res?.results ?? [], total: res?.total ?? 0, facets: res?.facets });
    } catch (cause) {
      setExploreError(cause instanceof Error ? cause.message : 'Could not load public discovery listings.');
    } finally {
      setExploreLoading(false);
    }
  }, [query, city, area, moduleType]);

  const loadInvitations = useCallback(async () => {
    setInvLoading(true);
    setInvError('');
    try {
      const res = await api.get<CircleInvitation[]>('/v1/social/invitations');
      setInvitations(Array.isArray(res) ? res : []);
    } catch (cause) {
      setInvError(cause instanceof Error ? cause.message : 'Could not load your invitations.');
    } finally {
      setInvLoading(false);
    }
  }, []);

  const loadActivity = useCallback(async () => {
    setActLoading(true);
    setActError('');
    try {
      const [m, a, jr] = await Promise.all([
        api.get<MembershipsResponse>('/v1/me/memberships'),
        api.get<ActivityResponse>('/v1/me/activity'),
        api.get<JoinSocietyRequestView[]>('/communities/join-requests/mine').catch(() => []),
      ]);
      setMemberships(m);
      setActivity(a);
      setJoinRequests(Array.isArray(jr) ? jr : []);
    } catch (cause) {
      setActError(cause instanceof Error ? cause.message : 'Could not load your memberships and activity.');
    } finally {
      setActLoading(false);
    }
  }, []);

  const loadAddresses = useCallback(async () => {
    setAddrLoading(true);
    setAddrError('');
    try {
      const res = await api.get<SavedAddress[]>('/v1/me/addresses');
      setAddresses(Array.isArray(res) ? res : []);
    } catch (cause) {
      setAddrError(cause instanceof Error ? cause.message : 'Could not load saved addresses.');
    } finally {
      setAddrLoading(false);
    }
  }, []);

  async function handleSelectChild(studentId: number) {
    setSelectedChildId(studentId);
    setChildDetailLoading(true);
    setChildDetailError('');
    try {
      const [attRes, acadRes, feeRes] = await Promise.allSettled([
        api.get<Array<Record<string, unknown>>>(`/education/parents/me/children/${studentId}/attendance`),
        api.get<Array<Record<string, unknown>>>(`/education/parents/me/children/${studentId}/academics`),
        api.get<{ invoices?: Array<Record<string, unknown>>; payments?: Array<Record<string, unknown>> }>(`/education/parents/me/children/${studentId}/fees`),
      ]);
      setChildAttendance(attRes.status === 'fulfilled' && Array.isArray(attRes.value) ? attRes.value : []);
      setChildAcademics(acadRes.status === 'fulfilled' && Array.isArray(acadRes.value) ? acadRes.value : []);
      if (feeRes.status === 'fulfilled' && feeRes.value) {
        setChildFeeInvoices(Array.isArray(feeRes.value.invoices) ? feeRes.value.invoices : []);
        setChildFeePayments(Array.isArray(feeRes.value.payments) ? feeRes.value.payments : []);
      } else {
        setChildFeeInvoices([]);
        setChildFeePayments([]);
      }
      if (attRes.status === 'rejected' && acadRes.status === 'rejected') {
        setChildDetailError('Could not load student attendance and grades.');
      }
    } catch (cause) {
      setChildDetailError(cause instanceof Error ? cause.message : 'Could not load student attendance and grades.');
    } finally {
      setChildDetailLoading(false);
    }
  }

  const loadServices = useCallback(async () => {
    setSvcLoading(true);
    setSvcError('');
    try {
      const schoolParams = new URLSearchParams();
      if (schoolCity.trim()) schoolParams.set('city', schoolCity.trim());
      if (schoolQuery.trim()) schoolParams.set('q', schoolQuery.trim());
      const designerParams = new URLSearchParams();
      if (designerQuery.trim()) designerParams.set('q', designerQuery.trim());

      const isSuperAdmin = hasAnyRole(user.role, user.roles, ['SUPER_ADMIN']);
      const [pfmRes, goldRes, opRes, fdRes, schoolRes, designerRes, childrenRes, inboxRes] = await Promise.allSettled([
        ext.getPersonalFinanceDashboard(),
        isSuperAdmin ? ext.getGoldPrice() : Promise.resolve(null),
        ext.listRechargeOperators(),
        isSuperAdmin ? ext.listFdProducts() : Promise.resolve([]),
        api.get<PublicSchool[]>(`/education/public/institutions${schoolParams.toString() ? `?${schoolParams.toString()}` : ''}`),
        api.get<DesignerSummary[]>(`/service-platform/interiors/designers${designerParams.toString() ? `?${designerParams.toString()}` : ''}`),
        api.get<Array<Record<string, unknown>>>('/education/parents/me/children'),
        api.get<Array<Record<string, unknown>>>('/education/parents/me/inbox'),
      ]);
      if (pfmRes.status === 'fulfilled') setPfmDash(pfmRes.value ?? null);
      if (goldRes.status === 'fulfilled') setGoldPrice(goldRes.value ?? null);
      if (opRes.status === 'fulfilled') setOperatorCount(Array.isArray(opRes.value) ? opRes.value.length : 0);
      if (fdRes.status === 'fulfilled') setFdCount(Array.isArray(fdRes.value) ? fdRes.value.length : 0);
      if (schoolRes.status === 'fulfilled') setSchools(Array.isArray(schoolRes.value) ? schoolRes.value : []);
      if (designerRes.status === 'fulfilled') setDesigners(Array.isArray(designerRes.value) ? designerRes.value : []);
      if (childrenRes.status === 'fulfilled') setChildren(Array.isArray(childrenRes.value) ? childrenRes.value : []);
      if (inboxRes.status === 'fulfilled') setParentInbox(Array.isArray(inboxRes.value) ? inboxRes.value : []);
      const names = ['personal finance', ...(isSuperAdmin ? ['gold rate'] : []), 'recharge operators', ...(isSuperAdmin ? ['FD products'] : []), 'schools directory', 'interior designers', 'linked children', 'parent inbox'];
      const tracked = [pfmRes, ...(isSuperAdmin ? [goldRes] : []), opRes, ...(isSuperAdmin ? [fdRes] : []), schoolRes, designerRes, childrenRes, inboxRes];
      setSvcProblems(findLoadProblems(names, tracked));
    } catch (cause) {
      setSvcError(cause instanceof Error ? cause.message : 'Could not load Money & Services.');
    } finally {
      setSvcLoading(false);
    }
  }, [schoolCity, schoolQuery, designerQuery, user.role, user.roles]);

  useEffect(() => {
    if (tab === 'explore') void runExplore();
    if (tab === 'invitations') void loadInvitations();
    if (tab === 'activity') void loadActivity();
    if (tab === 'addresses') void loadAddresses();
    if (tab === 'services') void loadServices();
  }, [tab, runExplore, loadInvitations, loadActivity, loadAddresses, loadServices]);

  async function handleJoinSociety(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setJoinSaving(true);
    setJoinError('');
    setJoinNotice('');
    try {
      await api.post('/communities/join', {
        inviteCode: joinForm.inviteCode.trim(),
        flatNo: joinForm.flatNo.trim(),
        block: joinForm.block.trim() || undefined,
        note: joinForm.note.trim() || undefined,
      });
      setJoinForm({ inviteCode: '', flatNo: '', block: '', note: '' });
      setJoinNotice('Join request submitted for society admin approval.');
      await loadActivity();
    } catch (cause) {
      setJoinError(cause instanceof Error ? cause.message : 'Could not submit society join request.');
    } finally {
      setJoinSaving(false);
    }
  }

  async function handleWithdrawJoinRequest(id: number) {
    setJoinError('');
    setJoinNotice('');
    try {
      await api.post(`/communities/join-requests/${id}/withdraw`, {});
      setJoinNotice('Join request withdrawn.');
      await loadActivity();
    } catch (cause) {
      setJoinError(cause instanceof Error ? cause.message : 'Could not withdraw join request.');
    }
  }

  async function handleCreateCircle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCircleSaving(true);
    setCircleError('');
    setCircleNotice('');
    try {
      await api.post('/v1/social/circles', {
        name: circleForm.name.trim(),
        categoryCode: circleForm.categoryCode,
        privacyType: circleForm.privacyType,
        description: circleForm.description.trim() || undefined,
        allowExternalMembers: true,
      });
      setCircleForm({ name: '', categoryCode: 'GENERAL_SOCIAL', privacyType: 'PRIVATE', description: '' });
      setCircleNotice('Circle created.');
      await loadActivity();
    } catch (cause) {
      setCircleError(cause instanceof Error ? cause.message : 'Could not create circle.');
    } finally {
      setCircleSaving(false);
    }
  }

  async function handleSaveAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAddrSaving(true);
    setAddrError('');
    setAddrNotice('');
    try {
      await api.post('/v1/me/addresses', {
        label: newAddr.label.trim() || 'HOME',
        addressType: newAddr.addressType,
        addressLine1: newAddr.addressLine1.trim(),
        area: newAddr.area.trim() || undefined,
        city: newAddr.city.trim(),
        state: newAddr.state.trim(),
        pincode: newAddr.pincode.trim(),
        isDefault: newAddr.isDefault,
      });
      setNewAddr({
        label: 'HOME',
        addressType: 'INDEPENDENT_HOUSE',
        addressLine1: '',
        area: '',
        city: '',
        state: '',
        pincode: '',
        isDefault: false,
      });
      setAddrNotice('Address saved.');
      await loadAddresses();
    } catch (cause) {
      setAddrError(cause instanceof Error ? cause.message : 'Could not save address.');
    } finally {
      setAddrSaving(false);
    }
  }

  async function handleSetDefaultAddress(id: number) {
    setAddrError('');
    try {
      await api.put(`/v1/me/addresses/${id}/default`, {});
      await loadAddresses();
    } catch (cause) {
      setAddrError(cause instanceof Error ? cause.message : 'Could not update default address.');
    }
  }

  async function handleCheckFresh(pincode: string) {
    setFreshCheckLoading(true);
    setFreshCheckError('');
    setFreshCheckResult(null);
    setFreshCatalog([]);
    try {
      const res = await api.get<FreshServiceability>(`/v1/fresh/storefront/check-location?postalCode=${encodeURIComponent(pincode)}`);
      setFreshCheckResult(res);
      if (res?.isServiceable || res?.serviceable) {
        const items = await api.get<FreshCatalogItem[]>(`/v1/fresh/storefront/catalog?postalCode=${encodeURIComponent(pincode)}`).catch(() => []);
        setFreshCatalog(Array.isArray(items) ? items : []);
      }
    } catch (cause) {
      setFreshCheckError(cause instanceof Error ? cause.message : 'Could not check Mana Fresh serviceability.');
    } finally {
      setFreshCheckLoading(false);
    }
  }

  async function handleDeleteAddress(id: number) {
    setAddrError('');
    try {
      await api.delete(`/v1/me/addresses/${id}`);
      await loadAddresses();
    } catch (cause) {
      setAddrError(cause instanceof Error ? cause.message : 'Could not delete address.');
    }
  }

  async function handleAcceptToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!inviteToken.trim()) return;
    setAccepting(true);
    setInvError('');
    setInvNotice('');
    try {
      await api.post('/v1/social/invitations/accept', { inviteToken: inviteToken.trim() });
      setInviteToken('');
      setInvNotice('Invitation accepted! You now have access to that circle.');
      await loadInvitations();
    } catch (cause) {
      setInvError(cause instanceof Error ? cause.message : 'Could not accept invitation.');
    } finally {
      setAccepting(false);
    }
  }

  const content = (
    <div className={embedded ? 'space-y-4' : 'mx-auto min-h-screen max-w-5xl space-y-6 p-6'}>
      {!embedded && (
        <Card>
          <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <PageHeader
              title="My Mana"
              description={`Signed in as ${displayName}. Use public discovery, accept circle invitations, and track personal activity without a residential society.`}
            />
            {onLogout ? <Button variant="outline" onClick={onLogout} disabled={busy}>Sign out</Button> : null}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="My Mana sections">
        <Button size="sm" variant={tab === 'explore' ? 'primary' : 'outline'} onClick={() => setTab('explore')}>
          Mana Explore
        </Button>
        <Button size="sm" variant={tab === 'invitations' ? 'primary' : 'outline'} onClick={() => setTab('invitations')}>
          Invitations
        </Button>
        <Button size="sm" variant={tab === 'activity' ? 'primary' : 'outline'} onClick={() => setTab('activity')}>
          My Activity &amp; Memberships
        </Button>
        <Button size="sm" variant={tab === 'addresses' ? 'primary' : 'outline'} onClick={() => setTab('addresses')}>
          Saved Addresses
        </Button>
        <Button size="sm" variant={tab === 'services' ? 'primary' : 'outline'} onClick={() => setTab('services')}>
          Money &amp; Services
        </Button>
      </div>

      {tab === 'explore' && (
        <Card>
          <CardContent className="space-y-4 p-5">
            <form
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
              onSubmit={(event) => {
                event.preventDefault();
                void runExplore();
              }}
            >
              <Input placeholder="Search cricket, fresh, event..." value={query} onChange={(e) => setQuery(e.target.value)} />
              <Input placeholder="City (e.g. Hyderabad)" value={city} onChange={(e) => setCity(e.target.value)} />
              <Input placeholder="Area (e.g. Miyapur)" value={area} onChange={(e) => setArea(e.target.value)} />
              <select
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                value={moduleType}
                onChange={(e) => setModuleType(e.target.value)}
              >
                {EXPLORE_TYPES.map((t) => (
                  <option key={t || 'ALL'} value={t}>{t ? t.replace('_', ' ') : 'All categories'}</option>
                ))}
              </select>
              <Button type="submit" disabled={exploreLoading}>{exploreLoading ? 'Searching…' : 'Search'}</Button>
            </form>

            {exploreError ? <NotificationBanner variant="error">{exploreError}</NotificationBanner> : null}

            {exploreLoading ? (
              <div className="grid min-h-28 place-items-center"><Spinner label="Loading public listings" /></div>
            ) : exploreData.results.length === 0 ? (
              <EmptyState
                title="No matching public listings"
                description="Only publicly published activities, events, products, and services appear here. Try broadening your search or location."
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {exploreData.results.map((item) => (
                  <div key={item.id} className="rounded-lg border border-slate-200 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-slate-900">{item.title}</h3>
                      <Badge variant="default">{item.module.replace('_', ' ')}</Badge>
                    </div>
                    {item.subtitle ? <p className="mt-1 text-xs text-slate-500">{item.subtitle}</p> : null}
                    {item.description ? <p className="mt-2 line-clamp-2 text-sm text-slate-600">{item.description}</p> : null}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'invitations' && (
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-4 p-5">
              <div>
                <h2 className="font-semibold">Accept an invitation code</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Have a Social Circle or Kitty Party invite token? Paste it below to verify your identity and join.
                </p>
              </div>
              <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(event) => void handleAcceptToken(event)}>
                <Input
                  placeholder="Paste invite token"
                  value={inviteToken}
                  onChange={(e) => setInviteToken(e.target.value)}
                />
                <Button type="submit" disabled={accepting || !inviteToken.trim()}>
                  {accepting ? 'Accepting…' : 'Accept invitation'}
                </Button>
              </form>
              {invError ? <NotificationBanner variant="error">{invError}</NotificationBanner> : null}
              {invNotice ? <NotificationBanner variant="success">{invNotice}</NotificationBanner> : null}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-4 p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Pending invitations</h2>
                <Button size="sm" variant="outline" onClick={() => void loadInvitations()} disabled={invLoading}>
                  Refresh
                </Button>
              </div>
              {invLoading ? (
                <div className="grid min-h-24 place-items-center"><Spinner label="Loading invitations" /></div>
              ) : invitations.length === 0 ? (
                <EmptyState
                  title="No pending invitations"
                  description="Invitations sent to your verified email or phone number will show up here."
                />
              ) : (
                <div className="divide-y rounded-lg border">
                  {invitations.map((inv) => (
                    <div key={inv.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="font-medium text-slate-900">{inv.circleName || `Circle #${inv.circleId}`}</p>
                        <p className="text-xs text-slate-500">
                          Status: {inv.status}{inv.expiresAt ? ` · Expires ${new Date(inv.expiresAt).toLocaleDateString()}` : ''}
                        </p>
                      </div>
                      <Badge variant="default">Invite #{inv.id}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'activity' && (
        <div className="space-y-4">
          {actError ? <NotificationBanner variant="error">{actError}</NotificationBanner> : null}
          {actLoading ? (
            <div className="grid min-h-32 place-items-center"><Spinner label="Loading your activity" /></div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <Card><CardContent className="p-5">
                  <p className="text-xs text-slate-500">Active circles</p>
                  <p className="mt-1 text-2xl font-semibold">{activity?.counts.activeCircles ?? 0}</p>
                </CardContent></Card>
                <Card><CardContent className="p-5">
                  <p className="text-xs text-slate-500">Pending invitations</p>
                  <p className="mt-1 text-2xl font-semibold">{activity?.counts.pendingInvitations ?? 0}</p>
                </CardContent></Card>
                <Card><CardContent className="p-5">
                  <p className="text-xs text-slate-500">Fresh orders</p>
                  <p className="mt-1 text-2xl font-semibold">{activity?.counts.freshOrders ?? 0}</p>
                </CardContent></Card>
                <Card><CardContent className="p-5">
                  <p className="text-xs text-slate-500">Open Play sessions</p>
                  <p className="mt-1 text-2xl font-semibold">{activity?.counts.openPlaySessions ?? 0}</p>
                </CardContent></Card>
                <Card><CardContent className="p-5">
                  <p className="text-xs text-slate-500">Event registrations</p>
                  <p className="mt-1 text-2xl font-semibold">{activity?.counts.eventRegistrations ?? 0}</p>
                </CardContent></Card>
                <Card><CardContent className="p-5">
                  <p className="text-xs text-slate-500">Facility bookings</p>
                  <p className="mt-1 text-2xl font-semibold">{activity?.counts.facilityBookings ?? 0}</p>
                </CardContent></Card>
                <Card><CardContent className="p-5">
                  <p className="text-xs text-slate-500">Saved addresses</p>
                  <p className="mt-1 text-2xl font-semibold">{activity?.counts.savedAddresses ?? 0}</p>
                </CardContent></Card>
              </div>

              <Card>
                <CardContent className="space-y-4 p-5">
                  <div>
                    <h2 className="font-semibold">Join a society with an invite code</h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Optional. Submit your society invite code and unit details; the society administrator must approve before residential records unlock.
                    </p>
                  </div>
                  <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" onSubmit={(e) => void handleJoinSociety(e)}>
                    <Input required placeholder="Society invite code" value={joinForm.inviteCode} onChange={(e) => setJoinForm((f) => ({ ...f, inviteCode: e.target.value }))} />
                    <Input required placeholder="Flat / Unit No." value={joinForm.flatNo} onChange={(e) => setJoinForm((f) => ({ ...f, flatNo: e.target.value }))} />
                    <Input placeholder="Block (optional)" value={joinForm.block} onChange={(e) => setJoinForm((f) => ({ ...f, block: e.target.value }))} />
                    <Input placeholder="Note (optional)" value={joinForm.note} onChange={(e) => setJoinForm((f) => ({ ...f, note: e.target.value }))} />
                    <Button type="submit" disabled={joinSaving}>{joinSaving ? 'Submitting…' : 'Request to join'}</Button>
                  </form>
                  {joinError ? <NotificationBanner variant="error">{joinError}</NotificationBanner> : null}
                  {joinNotice ? <NotificationBanner variant="success">{joinNotice}</NotificationBanner> : null}
                  {joinRequests.length > 0 ? (
                    <div className="divide-y rounded-lg border">
                      {joinRequests.map((jr) => (
                        <div key={jr.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="font-medium text-slate-900">{jr.communityName || `Society #${jr.communityId}`}</p>
                            <p className="text-xs text-slate-500">
                              Unit: {[jr.block, jr.flatNo].filter(Boolean).join('-')}
                              {jr.reason ? ` · Reason: ${jr.reason}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant={jr.status === 'APPROVED' ? 'success' : 'default'}>{jr.status}</Badge>
                            {jr.status === 'PENDING' ? (
                              <Button size="sm" variant="outline" onClick={() => void handleWithdrawJoinRequest(jr.id)}>
                                Withdraw
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </CardContent>
              </Card>

              <Card>
                <CardContent className="space-y-3 p-5">
                  <h2 className="font-semibold">Open Play sessions</h2>
                  {(activity?.openPlaySessions ?? []).length === 0 ? (
                    <EmptyState title="No Open Play sessions yet" description="Join a public Open Play match to see it here." />
                  ) : (
                    <div className="divide-y rounded-lg border">
                      {activity!.openPlaySessions!.map((s) => (
                        <div key={s.sessionId} className="flex items-center justify-between gap-2 p-4">
                          <div>
                            <p className="font-medium text-slate-900">{s.sport || `Session #${s.sessionId}`}</p>
                            <p className="text-xs text-slate-500">
                              {[s.skillLevel, s.sessionDate, s.startTime].filter(Boolean).join(' · ') || `Session #${s.sessionId}`}
                            </p>
                          </div>
                          <Badge variant="default">{s.status || 'OPEN'}</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardContent className="space-y-3 p-5">
                    <h2 className="font-semibold">Event registrations</h2>
                    {(activity?.eventRegistrations ?? []).length === 0 ? (
                      <EmptyState title="No event registrations yet" description="Community events and activities you register for appear here." />
                    ) : (
                      <div className="divide-y rounded-lg border">
                        {activity!.eventRegistrations!.map((reg) => (
                          <div key={reg.id} className="flex items-center justify-between gap-2 p-3.5">
                            <div>
                              <p className="font-medium text-slate-900">{reg.title || `Registration #${reg.id}`}</p>
                              <p className="text-xs text-slate-500">Guests: {reg.headCount ?? 1}</p>
                            </div>
                            <Badge variant="default">{reg.status || 'CONFIRMED'}</Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="space-y-3 p-5">
                    <h2 className="font-semibold">Facility bookings</h2>
                    {(activity?.facilityBookings ?? []).length === 0 ? (
                      <EmptyState title="No facility bookings yet" description="Clubhouse, court, and amenity bookings appear here." />
                    ) : (
                      <div className="divide-y rounded-lg border">
                        {activity!.facilityBookings!.map((bk) => (
                          <div key={bk.id} className="flex items-center justify-between gap-2 p-3.5">
                            <div>
                              <p className="font-medium text-slate-900">{bk.resourceName || bk.bookingNumber || `Booking #${bk.id}`}</p>
                              <p className="text-xs text-slate-500">
                                {[bk.bookingDate, bk.startTime].filter(Boolean).join(' · ') || bk.bookingNumber || ''}
                              </p>
                            </div>
                            <Badge variant="default">{bk.status || 'CONFIRMED'}</Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {(activity?.schoolEnquiries ?? []).length > 0 ? (
                <Card>
                  <CardContent className="space-y-3 p-5">
                    <h2 className="font-semibold">School admission enquiries</h2>
                    <div className="divide-y rounded-lg border">
                      {activity!.schoolEnquiries!.map((enq) => (
                        <div key={enq.id} className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-sm">
                          <div>
                            <p className="font-medium text-slate-900">{enq.applicant_name || `Enquiry #${enq.id}`}</p>
                            <p className="text-xs text-slate-500">
                              {[enq.institution_name, enq.target_class_name, enq.enquiry_code].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                          <Badge variant="default">{enq.status || 'NEW'}</Badge>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ) : null}

              <Card>
                <CardContent className="space-y-4 p-5">
                  <div>
                    <h2 className="font-semibold">Create a personal circle</h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Start a private or invite-only group for sports, hobbies, reading, or friends — no residential society required.
                    </p>
                  </div>
                  <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" onSubmit={(e) => void handleCreateCircle(e)}>
                    <Input required minLength={2} maxLength={150} placeholder="Circle name" value={circleForm.name} onChange={(e) => setCircleForm((f) => ({ ...f, name: e.target.value }))} />
                    <select
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      value={circleForm.categoryCode}
                      onChange={(e) => setCircleForm((f) => ({ ...f, categoryCode: e.target.value }))}
                    >
                      <option value="GENERAL_SOCIAL">General Social</option>
                      <option value="SPORTS_FITNESS">Sports &amp; Fitness</option>
                      <option value="HOBBY_LEARNING">Hobby &amp; Learning</option>
                      <option value="KITTY_PARTY">Kitty Party</option>
                    </select>
                    <select
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      value={circleForm.privacyType}
                      onChange={(e) => setCircleForm((f) => ({ ...f, privacyType: e.target.value }))}
                    >
                      <option value="PRIVATE">Private</option>
                      <option value="INVITE_ONLY">Invite only</option>
                      <option value="COMMUNITY_PUBLIC">Public</option>
                    </select>
                    <Input maxLength={500} placeholder="Short description (optional)" value={circleForm.description} onChange={(e) => setCircleForm((f) => ({ ...f, description: e.target.value }))} />
                    <Button type="submit" disabled={circleSaving}>{circleSaving ? 'Creating…' : 'Create circle'}</Button>
                  </form>
                  {circleError ? <NotificationBanner variant="error">{circleError}</NotificationBanner> : null}
                  {circleNotice ? <NotificationBanner variant="success">{circleNotice}</NotificationBanner> : null}
                </CardContent>
              </Card>

              <Card>
                <CardContent className="space-y-3 p-5">
                  <h2 className="font-semibold">Social circle memberships</h2>
                  {(memberships?.socialCircles ?? []).length === 0 ? (
                    <EmptyState title="No circle memberships yet" description="Accept an invitation to join a Social Circle or Kitty Party." />
                  ) : (
                    <div className="divide-y rounded-lg border">
                      {memberships!.socialCircles.map((c) => (
                        <div key={`${c.circleId}:${c.communityId}`} className="flex items-center justify-between gap-2 p-4">
                          <div>
                            <p className="font-medium text-slate-900">{c.name}</p>
                            <p className="text-xs text-slate-500">Role: {c.role}{c.isExternal ? ' · External member' : ''}</p>
                          </div>
                          <Badge variant="success">{c.status}</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardContent className="space-y-3 p-5">
                  <h2 className="font-semibold">Recent Fresh orders</h2>
                  {(activity?.freshOrders ?? []).length === 0 ? (
                    <EmptyState title="No Fresh orders yet" description="Orders placed to a serviceable area will appear here." />
                  ) : (
                    <div className="divide-y rounded-lg border">
                      {activity!.freshOrders.map((o, idx) => (
                        <div key={String(o.orderId ?? o.id ?? idx)} className="flex items-center justify-between gap-2 p-4">
                          <p className="text-sm font-medium text-slate-900">Order #{String(o.orderNumber ?? o.orderId ?? o.id ?? idx + 1)}</p>
                          <Badge variant="default">{String(o.status ?? 'RECORDED')}</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      )}

      {tab === 'addresses' && (
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-4 p-5">
              <div>
                <h2 className="font-semibold">Add delivery or service address</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Works for independent houses, villas, apartments, offices, hostels, and pickup points.
                </p>
              </div>
              <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(e) => void handleSaveAddress(e)}>
                <Input placeholder="Label (e.g. HOME, WORK)" value={newAddr.label} onChange={(e) => setNewAddr((a) => ({ ...a, label: e.target.value }))} />
                <select
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  value={newAddr.addressType}
                  onChange={(e) => setNewAddr((a) => ({ ...a, addressType: e.target.value }))}
                >
                  {ADDRESS_TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
                </select>
                <Input required placeholder="House / Plot / Street line" value={newAddr.addressLine1} onChange={(e) => setNewAddr((a) => ({ ...a, addressLine1: e.target.value }))} />
                <Input placeholder="Area / Locality" value={newAddr.area} onChange={(e) => setNewAddr((a) => ({ ...a, area: e.target.value }))} />
                <Input required placeholder="City" value={newAddr.city} onChange={(e) => setNewAddr((a) => ({ ...a, city: e.target.value }))} />
                <Input required placeholder="State" value={newAddr.state} onChange={(e) => setNewAddr((a) => ({ ...a, state: e.target.value }))} />
                <Input required pattern="\d{6}" maxLength={6} placeholder="6-digit Pincode" value={newAddr.pincode} onChange={(e) => setNewAddr((a) => ({ ...a, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) }))} />
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={newAddr.isDefault} onChange={(e) => setNewAddr((a) => ({ ...a, isDefault: e.target.checked }))} />
                  Set as default
                </label>
                <Button type="submit" disabled={addrSaving}>{addrSaving ? 'Saving…' : 'Save address'}</Button>
              </form>
              {addrError ? <NotificationBanner variant="error">{addrError}</NotificationBanner> : null}
              {addrNotice ? <NotificationBanner variant="success">{addrNotice}</NotificationBanner> : null}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-5">
              <h2 className="font-semibold">Your saved addresses</h2>
              {addrLoading ? (
                <div className="grid min-h-24 place-items-center"><Spinner label="Loading saved addresses" /></div>
              ) : addresses.length === 0 ? (
                <EmptyState title="No saved addresses yet" description="Add a home, office, or pickup address to check Mana Fresh and local serviceability." />
              ) : (
                <div className="divide-y rounded-lg border">
                  {addresses.map((addr) => (
                    <div key={addr.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium text-slate-900">{addr.label}</p>
                          <Badge variant="default">{addr.addressType.replace(/_/g, ' ')}</Badge>
                          {addr.isDefault ? <Badge variant="success">Default</Badge> : null}
                        </div>
                        <p className="mt-1 text-sm text-slate-600">
                          {[addr.addressLine1, addr.area, addr.city, addr.state, addr.pincode].filter(Boolean).join(', ')}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" disabled={freshCheckLoading} onClick={() => void handleCheckFresh(addr.pincode)}>
                          Check Fresh
                        </Button>
                        {!addr.isDefault ? (
                          <Button size="sm" variant="outline" onClick={() => void handleSetDefaultAddress(addr.id)}>Make default</Button>
                        ) : null}
                        <Button size="sm" variant="outline" onClick={() => void handleDeleteAddress(addr.id)}>Remove</Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {freshCheckError ? <NotificationBanner variant="error">{freshCheckError}</NotificationBanner> : null}
              {freshCheckResult ? (
                <div className="space-y-2 rounded-lg border border-slate-200 p-4">
                  {freshCheckResult.isServiceable || freshCheckResult.serviceable ? (
                    <>
                      <NotificationBanner variant="success">
                        Mana Fresh delivers to PIN {freshCheckResult.postalCode}
                        {freshCheckResult.zoneName ? ` (${freshCheckResult.zoneName})` : ''}
                        {freshCheckResult.estimatedDeliveryMinutes ? ` · ETA ~${freshCheckResult.estimatedDeliveryMinutes} min` : ''}
                        {freshCheckResult.deliveryFee != null ? ` · Fee ₹${freshCheckResult.deliveryFee}` : ''}
                      </NotificationBanner>
                      {freshCatalog.length > 0 ? (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {freshCatalog.map((item, idx) => (
                            <div key={String(item.id ?? idx)} className="flex items-center justify-between rounded-md border border-slate-200 p-3 text-sm">
                              <span className="font-medium text-slate-900">{item.name || `Product #${idx + 1}`}</span>
                              <Badge variant="default">
                                {item.sellingPrice != null ? `₹${item.sellingPrice}` : item.price != null ? `₹${item.price}` : 'Available'}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <NotificationBanner variant="error">
                      {freshCheckResult.message || `Mana Fresh delivery is not yet available for PIN ${freshCheckResult.postalCode ?? ''}.`}
                    </NotificationBanner>
                  )}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'services' && (
        <div className="space-y-4">
          {svcError ? <NotificationBanner variant="error">{svcError}</NotificationBanner> : null}
          <LoadProblemsBanner problems={svcProblems} onRetry={() => void loadServices()} />
          {svcLoading ? (
            <div className="grid min-h-32 place-items-center"><Spinner label="Loading Money, Schools & Interiors" /></div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card><CardContent className="p-5">
                  <p className="text-xs text-slate-500">Personal Finance &amp; Expenses</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900">
                    {pfmDash?.netWorth != null ? `₹${String(pfmDash.netWorth)}` : pfmDash?.totalBalance != null ? `₹${String(pfmDash.totalBalance)}` : 'Available'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">/api/personal-finance</p>
                </CardContent></Card>
                <Card><CardContent className="p-5">
                  <p className="text-xs text-slate-500">Digital Gold (24K)</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900">
                    {goldPrice?.pricePerGram != null ? `₹${String(goldPrice.pricePerGram)}/g` : 'Check live rate'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">/api/v1/gold</p>
                </CardContent></Card>
                <Card><CardContent className="p-5">
                  <p className="text-xs text-slate-500">Mobile Recharge</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900">{operatorCount} operators</p>
                  <p className="mt-1 text-xs text-slate-500">/api/v1/recharge</p>
                </CardContent></Card>
                <Card><CardContent className="p-5">
                  <p className="text-xs text-slate-500">Fixed Deposits &amp; Wealth</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900">{fdCount} products</p>
                  <p className="mt-1 text-xs text-slate-500">FDs · Loans · MF · Insurance</p>
                </CardContent></Card>
              </div>

              {user.communityId ? (
                <div className="flex flex-wrap gap-2">
                  <a href="/personal-finance" className="rounded-lg border border-emerald-600 px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-50">Open Expense Manager &amp; Wealth</a>
                  <a href="/upi-payments" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">Mana Pay / UPI</a>
                  <a href="/insurance" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">Insurance</a>
                  <a href="/interiors" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">Interiors Portal</a>
                  <a href="/education" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">School Portal</a>
                  <a href="/mkit" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">mKit Calculators</a>
                </div>
              ) : null}

              <Card>
                <CardContent className="space-y-4 p-5">
                  <h2 className="font-semibold">Public Schools Directory</h2>
                  <form className="grid gap-2 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); void loadServices(); }}>
                    <Input placeholder="City (e.g. Hyderabad)" value={schoolCity} onChange={(e) => setSchoolCity(e.target.value)} />
                    <Input placeholder="School name or board (CBSE, ICSE)" value={schoolQuery} onChange={(e) => setSchoolQuery(e.target.value)} />
                    <Button type="submit" disabled={svcLoading}>Search schools</Button>
                  </form>
                  {enquiryFeedback ? <NotificationBanner variant={enquiryFeedback.variant}>{enquiryFeedback.text}</NotificationBanner> : null}
                  {schools.length === 0 ? (
                    <EmptyState title="No verified schools matched" description="Try another city or search term." />
                  ) : (
                    <div className="divide-y rounded-lg border">
                      {schools.map((s) => (
                        <div key={s.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="font-medium text-slate-900">{s.name}</p>
                            <p className="text-xs text-slate-500">{[s.board, s.address].filter(Boolean).join(' · ')}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            {s.code ? <Badge variant="default">{s.code}</Badge> : null}
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setEnquiryFeedback(null);
                                setEnquiringSchool(s);
                                setEnquiryForm((f) => ({ ...f, guardianName: f.guardianName || displayName, email: f.email || user.email || '' }));
                              }}
                            >
                              Enquire / Apply
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {enquiringSchool ? (
                    <form className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/40 p-4" onSubmit={(e) => void handleSubmitEnquiry(e)}>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900">Admission enquiry · {enquiringSchool.name}</p>
                        <Button type="button" size="sm" variant="secondary" onClick={() => setEnquiringSchool(null)}>Cancel</Button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        <Input required placeholder="Student / applicant name" value={enquiryForm.applicantName} onChange={(e) => setEnquiryForm((f) => ({ ...f, applicantName: e.target.value }))} />
                        <Input placeholder="Guardian name" value={enquiryForm.guardianName} onChange={(e) => setEnquiryForm((f) => ({ ...f, guardianName: e.target.value }))} />
                        <Input placeholder="Target class (e.g. Grade 1)" value={enquiryForm.targetClassName} onChange={(e) => setEnquiryForm((f) => ({ ...f, targetClassName: e.target.value }))} />
                        <Input placeholder="Phone number" value={enquiryForm.phone} onChange={(e) => setEnquiryForm((f) => ({ ...f, phone: e.target.value }))} />
                        <Input type="email" placeholder="Email" value={enquiryForm.email} onChange={(e) => setEnquiryForm((f) => ({ ...f, email: e.target.value }))} />
                        <Input placeholder="Notes (optional)" value={enquiryForm.notes} onChange={(e) => setEnquiryForm((f) => ({ ...f, notes: e.target.value }))} />
                      </div>
                      <Button type="submit" disabled={enquirySaving}>{enquirySaving ? 'Submitting…' : 'Submit enquiry'}</Button>
                    </form>
                  ) : null}

                  {submittedEnquiries.length > 0 ? (
                    <div className="space-y-2 rounded-lg border border-slate-200 p-4">
                      <p className="text-sm font-semibold text-slate-900">My submitted enquiries</p>
                      <div className="divide-y">
                        {submittedEnquiries.map((item) => (
                          <div key={`${item.enquiryCode}-${item.createdAt}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                            <div>
                              <span className="font-medium text-slate-900">{item.applicantName}</span>
                              <span className="text-slate-500"> → {item.schoolName}{item.targetClassName ? ` (${item.targetClassName})` : ''}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-slate-500">{item.createdAt}</span>
                              <Badge variant="default">{item.enquiryCode}</Badge>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <form className="flex flex-col gap-2 border-t pt-4 sm:flex-row" onSubmit={(e) => void handleVerifyCertificate(e)}>
                    <Input placeholder="Verify school certificate token…" value={certToken} onChange={(e) => setCertToken(e.target.value)} />
                    <Button type="submit" variant="secondary" disabled={certLoading || !certToken.trim()}>
                      {certLoading ? 'Verifying…' : 'Verify certificate'}
                    </Button>
                  </form>
                  {certResult ? (
                    <NotificationBanner variant={certResult.valid ? 'success' : 'error'}>
                      {certResult.valid
                        ? `Certificate verified${certResult.raw?.studentName ? ` for ${String(certResult.raw.studentName)}` : ''}${certResult.raw?.certificateType ? ` (${String(certResult.raw.certificateType)})` : ''}.`
                        : certResult.message || 'Certificate token not found or invalid.'}
                    </NotificationBanner>
                  ) : null}
                </CardContent>
              </Card>

              <Card>
                <CardContent className="space-y-4 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-semibold">My Children &amp; School Inbox</h2>
                      <p className="text-xs text-slate-500">
                        View attendance, grades, and teacher messages for verified guardian-linked students — even without a residential society.
                      </p>
                    </div>
                    <Badge variant="default">{children.length} linked</Badge>
                  </div>
                  {childDetailError ? <NotificationBanner variant="error">{childDetailError}</NotificationBanner> : null}
                  {children.length === 0 ? (
                    <EmptyState title="No linked students yet" description="Once a school approves your guardian link with portal access, your child's attendance, grades, and inbox appear here." />
                  ) : (
                    <div className="divide-y rounded-lg border">
                      {children.map((c, idx) => {
                        const sid = Number(c.student_id ?? c.studentId ?? c.id ?? 0);
                        const name = [c.given_name ?? c.givenName, c.family_name ?? c.familyName].filter(Boolean).join(' ') || `Student #${sid}`;
                        const inst = String(c.institution_name ?? c.institutionName ?? '');
                        return (
                          <div key={String(sid || idx)} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <p className="font-medium text-slate-900">{name}</p>
                              <p className="text-xs text-slate-500">
                                {[inst, c.branch_name ?? c.branchName, c.relationship].filter(Boolean).join(' · ')}
                              </p>
                            </div>
                            <Button
                              size="sm"
                              variant={selectedChildId === sid ? 'primary' : 'secondary'}
                              onClick={() => void handleSelectChild(sid)}
                            >
                              {selectedChildId === sid ? 'Viewing records' : 'View attendance & grades'}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {selectedChildId != null ? (
                    childDetailLoading ? (
                      <div className="grid min-h-20 place-items-center"><Spinner label="Loading student records" /></div>
                    ) : (
                      <div className="grid gap-3 md:grid-cols-2">
                        <div className="space-y-2 rounded-lg border border-slate-200 p-3.5">
                          <p className="text-sm font-semibold text-slate-900">Attendance</p>
                          {childAttendance.length === 0 ? (
                            <p className="text-xs text-slate-500">No attendance entries yet.</p>
                          ) : (
                            <div className="divide-y text-sm">
                              {childAttendance.slice(0, 10).map((a, i) => (
                                <div key={String(a.id ?? i)} className="flex items-center justify-between gap-2 py-1.5">
                                  <span className="text-slate-700">{String(a.attendance_date ?? a.attendanceDate ?? '')}</span>
                                  <Badge variant="default">{String(a.status ?? 'PRESENT')}</Badge>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="space-y-2 rounded-lg border border-slate-200 p-3.5">
                          <p className="text-sm font-semibold text-slate-900">Grades &amp; Academic Records</p>
                          {childAcademics.length === 0 ? (
                            <p className="text-xs text-slate-500">No academic records yet.</p>
                          ) : (
                            <div className="divide-y text-sm">
                              {childAcademics.slice(0, 10).map((r, i) => (
                                <div key={String(r.id ?? i)} className="flex items-center justify-between gap-2 py-1.5">
                                  <div>
                                    <p className="font-medium text-slate-900">{String(r.title ?? 'Assessment')}</p>
                                    <p className="text-xs text-slate-500">{[r.course_name ?? r.courseName, r.academic_year ?? r.academicYear].filter(Boolean).join(' · ')}</p>
                                  </div>
                                  <Badge variant="default">{String(r.grade ?? (r.score != null ? `${r.score}/${r.maximum_score ?? 100}` : 'RECORDED'))}</Badge>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="space-y-2 rounded-lg border border-slate-200 p-3.5 md:col-span-2">
                          <p className="text-sm font-semibold text-slate-900">Fee Invoices &amp; Receipts</p>
                          {childFeeInvoices.length === 0 && childFeePayments.length === 0 ? (
                            <p className="text-xs text-slate-500">No fee invoices or payment receipts yet.</p>
                          ) : (
                            <div className="grid gap-3 md:grid-cols-2">
                              <div className="divide-y text-sm">
                                {childFeeInvoices.slice(0, 6).map((inv, i) => (
                                  <div key={String(inv.id ?? i)} className="flex items-center justify-between gap-2 py-1.5">
                                    <div>
                                      <p className="font-medium text-slate-900">
                                        {String(inv.academic_year ?? inv.academicYear ?? 'Fee Invoice')}
                                      </p>
                                      <p className="text-xs text-slate-500">
                                        Net ₹{String(inv.net_amount ?? inv.netAmount ?? 0)} · Paid ₹{String(inv.paid_amount ?? inv.paidAmount ?? 0)}
                                      </p>
                                    </div>
                                    <Badge variant="default">{String(inv.status ?? 'ISSUED')}</Badge>
                                  </div>
                                ))}
                              </div>
                              <div className="divide-y text-sm">
                                {childFeePayments.slice(0, 6).map((pmt, i) => (
                                  <div key={String(pmt.id ?? i)} className="flex items-center justify-between gap-2 py-1.5">
                                    <div>
                                      <p className="font-medium text-slate-900">₹{String(pmt.amount ?? 0)} · {String(pmt.method ?? 'PAYMENT')}</p>
                                      <p className="text-xs text-slate-500">Ref: {String(pmt.reference ?? '-')}</p>
                                    </div>
                                    <Badge variant="default">{String(pmt.status ?? 'VERIFIED')}</Badge>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  ) : null}

                  {parentInbox.length > 0 ? (
                    <div className="space-y-2 border-t pt-4">
                      <p className="text-sm font-semibold text-slate-900">School inbox ({parentInbox.length})</p>
                      <div className="divide-y rounded-lg border">
                        {parentInbox.slice(0, 5).map((m, i) => (
                          <div key={String(m.id ?? i)} className="p-3 text-sm">
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-medium text-slate-900">{String(m.subject ?? 'School update')}</p>
                              <span className="text-xs text-slate-500">{String(m.institution_name ?? m.institutionName ?? '')}</span>
                            </div>
                            <p className="mt-1 text-xs text-slate-600">{String(m.body ?? '')}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </CardContent>
              </Card>

              <Card>
                <CardContent className="space-y-4 p-5">
                  <h2 className="font-semibold">Interior Designers</h2>
                  <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void loadServices(); }}>
                    <Input placeholder="Search designer name or style..." value={designerQuery} onChange={(e) => setDesignerQuery(e.target.value)} />
                    <Button type="submit" disabled={svcLoading}>Search designers</Button>
                  </form>
                  {designers.length === 0 ? (
                    <EmptyState title="No interior designers matched" description="Designers listed on Mana Interiors will appear here." />
                  ) : (
                    <div className="divide-y rounded-lg border">
                      {designers.map((d, idx) => (
                        <div key={String(d.providerId ?? d.id ?? idx)} className="flex items-center justify-between gap-2 p-4">
                          <div>
                            <p className="font-medium text-slate-900">{d.businessName || d.name || `Designer #${idx + 1}`}</p>
                            <p className="text-xs text-slate-500">{[d.specialization, d.area, d.city].filter(Boolean).join(' · ') || 'Interior design services'}</p>
                          </div>
                          <Badge variant="default">Verified</Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      )}

      <p className="text-xs text-slate-500">
        Residential society membership is optional. Directory, maintenance bills, gate history, notices, and voting unlock only after a verified society membership is approved.
      </p>
    </div>
  );
  return embedded ? content : <main>{content}</main>;
}
