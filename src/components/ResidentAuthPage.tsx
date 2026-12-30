import { useState, type FormEvent } from 'react';
import { Button, Input, NotificationBanner, Select, type AuthPanelClient, type NotificationVariant } from '@manacommunityapp/ui-kit';

export type ResidentAuthMode = 'login' | 'signup-details' | 'signup-otp' | 'forgot-email' | 'forgot-reset';

export interface ResidentAuthPageProps {
  auth: AuthPanelClient;
  onAuthenticated: () => Promise<void> | void;
  initialMode?: 'login' | 'signup-details';
  notice?: string;
  noticeVariant?: NotificationVariant;
}

function errorText(cause: unknown): string {
  return cause instanceof Error && cause.message ? cause.message : 'Something went wrong. Please try again.';
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

function EyeIcon({ open }: { open: boolean }) {
  if (open) {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
        <line x1="1" y1="1" x2="23" y2="23" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export default function ResidentAuthPage({
  auth,
  onAuthenticated,
  initialMode = 'login',
  notice,
  noticeVariant = 'warning',
}: ResidentAuthPageProps) {
  const [mode, setMode] = useState<ResidentAuthMode>(initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // Sign-in state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Registration state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [gender, setGender] = useState('OTHER');
  const [inviteCode, setInviteCode] = useState('');
  const [block, setBlock] = useState('');
  const [flatNo, setFlatNo] = useState('');
  const [consent, setConsent] = useState(false);
  const [otp, setOtp] = useState('');

  // Reset state
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetPasswordValue, setResetPasswordValue] = useState('');

  const isSignup = mode === 'signup-details' || mode === 'signup-otp';

  function switchMode(next: ResidentAuthMode) {
    setError('');
    setInfo('');
    setMode(next);
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');
    try {
      await auth.login({ identifier: identifier.trim(), password });
      setPassword('');
      await onAuthenticated();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleSendSignupOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedPhone = normalizePhone(phone);
    if (!/^\d{10}$/.test(cleanedPhone)) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!consent) {
      setError('Please accept the Mana Terms and Privacy Notice to create your account.');
      return;
    }
    if (inviteCode.trim() && (!block.trim() || !flatNo.trim())) {
      setError('Block / Tower and Flat number are required when joining a community with an invite code.');
      return;
    }
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const res = await auth.sendSignupOtp({ email: email.trim().toLowerCase(), phone: cleanedPhone });
      setInfo(res?.message || 'A 6-digit verification code has been sent to your email.');
      setOtp('');
      setMode('signup-otp');
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyAndRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedPhone = normalizePhone(phone);
    const cleanedEmail = email.trim().toLowerCase();
    const cleanedCode = otp.trim();
    if (!/^\d{6}$/.test(cleanedCode)) {
      setError('Enter the 6-digit verification code sent to your email.');
      return;
    }
    setBusy(true);
    setError('');
    setInfo('');
    try {
      await auth.verifySignupOtp({ email: cleanedEmail, phone: cleanedPhone, code: cleanedCode });
      await auth.register({
        fullName: fullName.trim(),
        email: cleanedEmail,
        phone: cleanedPhone,
        password: newPassword,
        gender,
        ...(inviteCode.trim()
          ? { inviteCode: inviteCode.trim(), block: block.trim(), flatNo: flatNo.trim() }
          : {}),
        emailOtpCode: cleanedCode,
        consentToPrivacyNotice: consent,
      });
      setNewPassword('');
      setConfirmPassword('');
      setOtp('');
      await onAuthenticated();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleResendOtp() {
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const res = await auth.sendSignupOtp({ email: email.trim().toLowerCase(), phone: normalizePhone(phone) });
      setInfo(res?.message || 'A new verification code has been sent.');
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleForgotPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const res = await auth.forgotPassword(resetEmail.trim().toLowerCase());
      setInfo(res?.message || 'If an account exists with that email, a verification code has been sent.');
      setMode('forgot-reset');
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const res = await auth.resetPassword({
        email: resetEmail.trim().toLowerCase(),
        code: resetCode.trim(),
        newPassword: resetPasswordValue,
      });
      setIdentifier(resetEmail.trim().toLowerCase());
      setResetCode('');
      setResetPasswordValue('');
      setMode('login');
      setInfo(res?.message || 'Password updated. Sign in with your new password.');
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  const heading =
    mode === 'login'
      ? 'Sign in to Mana'
      : mode === 'signup-details'
        ? 'Create your Mana account'
        : mode === 'signup-otp'
          ? 'Verify your email'
          : 'Reset your password';

  const subtitle =
    mode === 'login'
      ? 'Enter your registered email or mobile number to open your resident workspace.'
      : mode === 'signup-details'
        ? 'Register as a resident owner, tenant, or family member.'
        : mode === 'signup-otp'
          ? `Enter the 6-digit verification code sent to ${email.trim().toLowerCase()}.`
          : mode === 'forgot-email'
            ? 'Enter your account email to receive a 6-digit reset code.'
            : `Enter the reset code sent to ${resetEmail.trim().toLowerCase()} and choose a new password.`;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)] text-[var(--foreground)]">
      {/* Signed-out Top Header */}
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--card)]/95 px-4 backdrop-blur-md sm:px-8">
        <a href="/explore" className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563EB] font-heading text-base font-bold text-white shadow-[0_4px_14px_0_rgba(37,99,235,0.35)]">
            M
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-heading text-base font-bold text-[var(--foreground)]">Mana</span>
            <span className="text-[11px] font-medium text-[var(--muted-foreground)]">
              {isSignup ? 'Resident Onboarding' : 'Resident Workspace'}
            </span>
          </span>
        </a>

        <div className="flex items-center gap-2.5">
          <a
            href="/explore"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--muted)] sm:text-[13px]"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <line x1="2" y1="12" x2="22" y2="12" />
              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z" />
            </svg>
            <span className="hidden sm:inline">Explore as guest</span>
            <span className="sm:hidden">Explore</span>
          </a>

          {isSignup ? (
            <Button variant="primary" size="sm" className="min-h-[40px] px-4" onClick={() => switchMode('login')}>
              Sign in
            </Button>
          ) : (
            <Button variant="outline" size="sm" className="min-h-[40px] px-4" onClick={() => switchMode('signup-details')}>
              Create account
            </Button>
          )}
        </div>
      </header>

      {/* Main Auth Workspace */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
        {/* Mobile Dark Summary Banner */}
        <div className="mb-4 rounded-2xl bg-[#0F172A] p-4 text-slate-100 shadow-sm lg:hidden">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#006247] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#BEFFE1]">
              {isSignup ? 'Resident Onboarding' : 'Verified Workspace'}
            </span>
          </div>
          <h2 className="font-heading text-lg font-bold text-white">
            {isSignup ? 'Link your home in 2 minutes' : 'One workspace for your Mana community'}
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            {isSignup
              ? 'Verify your email and link an apartment invite code, or start exploring right away.'
              : 'Access gate passes, UPI dues, court bookings, and community updates.'}
          </p>
        </div>

        <div className="grid w-full grid-cols-1 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-[0_1px_3px_0_rgba(15,23,42,0.06)] lg:grid-cols-12">
          {/* Desktop Left Brand & Trust Panel (5 cols) */}
          <aside className="hidden flex-col justify-between gap-8 bg-[#0F172A] p-8 text-slate-100 lg:col-span-5 lg:flex">
            {isSignup ? (
              <>
                <div className="space-y-5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2563EB] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white">
                    New Resident Setup
                  </span>

                  <div className="space-y-2">
                    <h2 className="font-heading text-2xl font-bold leading-tight text-white">
                      Link your home in 2 minutes
                    </h2>
                    <p className="text-sm leading-relaxed text-slate-300">
                      Your account starts with Public Explore and personal tools immediately, while unit verification unlocks gate &amp; billing access.
                    </p>
                  </div>

                  <ol className="space-y-4 pt-2">
                    <li className="flex items-start gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#00D09C] text-xs font-bold text-[#0F172A]">
                        1
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-white">Create personal identity</p>
                        <p className="text-xs text-slate-400">Verify your email address with a 6-digit OTP and add your mobile number.</p>
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-xs font-bold text-white">
                        2
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-white">Optional community invite code</p>
                        <p className="text-xs text-slate-400">Enter your invite code, tower/block, and flat number if you already have one.</p>
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-slate-200">
                        3
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-white">Access your workspace</p>
                        <p className="text-xs text-slate-400">Join immediately via invite code or get verified by your society management desk.</p>
                      </div>
                    </li>
                  </ol>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-xs font-semibold text-[#00D09C]">Have a group or move-in invite?</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    Enter your invite code on the right along with your block and flat number to link your residence during sign-up.
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#006247] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#BEFFE1]">
                    Verified Resident Access
                  </span>

                  <div className="space-y-2">
                    <h2 className="font-heading text-2xl font-bold leading-tight text-white">
                      One workspace for your Mana community
                    </h2>
                    <p className="text-sm leading-relaxed text-slate-300">
                      Sign in to manage gate passes, pay monthly dues, book courts, and stay connected with your community.
                    </p>
                  </div>

                  <ul className="space-y-4 pt-2">
                    <li className="flex items-start gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-[#00D09C]" aria-hidden="true">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><path d="M14 14h3v3h-3zM19 19h2v2h-2zM14 20h3" /></svg>
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-white">Instant Gate &amp; Parcel Approvals</p>
                        <p className="text-xs text-slate-400">Issue visitor codes and approve lobby deliveries in one tap.</p>
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-[#60A5FA]" aria-hidden="true">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /></svg>
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-white">UPI Maintenance &amp; Facility Booking</p>
                        <p className="text-xs text-slate-400">Track society dues, EV slots, and clubhouse reservations.</p>
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-[#F59E0B]" aria-hidden="true">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" /></svg>
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-white">Private Records &amp; Consent Control</p>
                        <p className="text-xs text-slate-400">Your health biomarkers, NOCs, and KYC stay under explicit consent.</p>
                      </div>
                    </li>
                  </ul>
                </div>

                <div className="flex items-center justify-between border-t border-white/10 pt-4 text-xs text-slate-400">
                  <span>Multi-community ready · Switch anytime in My Mana</span>
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#00D09C]" aria-hidden="true" />
                </div>
              </>
            )}
          </aside>

          {/* Right Form Panel (7 cols) */}
          <section className="flex flex-col justify-center p-6 sm:p-8 lg:col-span-7">
            <div className="space-y-1.5">
              <h1 className="font-heading text-2xl font-bold tracking-tight text-[var(--foreground)]">{heading}</h1>
              <p className="text-sm text-[var(--muted-foreground)]">{subtitle}</p>
            </div>

            <div className="mt-5 space-y-4">
              {!info && !error && notice ? <NotificationBanner variant={noticeVariant}>{notice}</NotificationBanner> : null}
              {info ? <NotificationBanner variant="success">{info}</NotificationBanner> : null}
              {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}

              {mode === 'login' ? (
                <form className="space-y-4" onSubmit={handleLogin}>
                  <label className="block space-y-1.5 text-[13px] font-semibold text-[var(--foreground)]">
                    Email or mobile number
                    <Input
                      autoComplete="username"
                      placeholder="you@example.com or 10-digit mobile"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                    />
                  </label>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="resident-login-password" className="text-[13px] font-semibold text-[var(--foreground)]">
                        Password
                      </label>
                      <button
                        type="button"
                        className="text-xs font-semibold text-[#2563EB] hover:underline"
                        onClick={() => {
                          setResetEmail(identifier.includes('@') ? identifier.trim() : '');
                          switchMode('forgot-email');
                        }}
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <Input
                        id="resident-login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        className="pr-10"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                      >
                        <EyeIcon open={showPassword} />
                      </button>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="h-11 w-full bg-[#2563EB] text-white shadow-[0_4px_14px_0_rgba(37,99,235,0.35)] hover:bg-[#004AC6]"
                    disabled={busy}
                  >
                    {busy ? 'Signing in…' : 'Sign in to workspace →'}
                  </Button>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-4 text-xs sm:text-[13px]">
                    <span className="text-[var(--muted-foreground)]">
                      New to Mana?{' '}
                      <button
                        type="button"
                        className="font-semibold text-[#2563EB] hover:underline"
                        onClick={() => switchMode('signup-details')}
                      >
                        Register your unit
                      </button>
                    </span>
                    <a href="/explore" className="font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:underline">
                      Explore as guest →
                    </a>
                  </div>
                </form>
              ) : null}

              {mode === 'signup-details' ? (
                <form className="space-y-3.5" onSubmit={handleSendSignupOtp}>
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <label className="block space-y-1.5 text-[13px] font-semibold text-[var(--foreground)]">
                      Full name
                      <Input
                        autoComplete="name"
                        placeholder="e.g. Rohan Deshmukh"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                      />
                    </label>

                    <label className="block space-y-1.5 text-[13px] font-semibold text-[var(--foreground)]">
                      Mobile number
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--muted)] px-2.5 font-mono text-xs font-medium text-[var(--foreground)]">
                          +91
                        </span>
                        <Input
                          type="tel"
                          autoComplete="tel"
                          placeholder="98450 12345"
                          required
                          className="font-mono tabular-nums"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                        />
                      </div>
                    </label>

                    <label className="block space-y-1.5 text-[13px] font-semibold text-[var(--foreground)]">
                      Email address
                      <Input
                        type="email"
                        autoComplete="email"
                        placeholder="rohan.deshmukh@example.in"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </label>

                    <label className="block space-y-1.5 text-[13px] font-semibold text-[var(--foreground)]">
                      <span>
                        Invite code <span className="font-normal text-[var(--muted-foreground)]">(optional)</span>
                      </span>
                      <Input
                        placeholder="e.g. MF-402B"
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value)}
                      />
                    </label>

                    {inviteCode.trim() ? (
                      <>
                        <label className="block space-y-1.5 text-[13px] font-semibold text-[var(--foreground)]">
                          Block / Tower
                          <Input required placeholder="e.g. Tower B" value={block} onChange={(e) => setBlock(e.target.value)} />
                        </label>
                        <label className="block space-y-1.5 text-[13px] font-semibold text-[var(--foreground)]">
                          Flat number
                          <Input required placeholder="e.g. Apt 402" value={flatNo} onChange={(e) => setFlatNo(e.target.value)} />
                        </label>
                      </>
                    ) : null}

                    <label className="block space-y-1.5 text-[13px] font-semibold text-[var(--foreground)] sm:col-span-2">
                      Gender
                      <Select value={gender} onChange={(e) => setGender(e.target.value)}>
                        <option value="OTHER">Prefer not to say / Other</option>
                        <option value="FEMALE">Female</option>
                        <option value="MALE">Male</option>
                      </Select>
                    </label>

                    <label className="block space-y-1.5 text-[13px] font-semibold text-[var(--foreground)]">
                      Create password
                      <div className="relative">
                        <Input
                          type={showNewPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          minLength={8}
                          placeholder="Min. 8 characters"
                          required
                          className="pr-10"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                        />
                        <button
                          type="button"
                          aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                          onClick={() => setShowNewPassword((prev) => !prev)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                        >
                          <EyeIcon open={showNewPassword} />
                        </button>
                      </div>
                    </label>

                    <label className="block space-y-1.5 text-[13px] font-semibold text-[var(--foreground)]">
                      Confirm password
                      <Input
                        type={showNewPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        minLength={8}
                        placeholder="Re-enter password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                      />
                    </label>
                  </div>

                  <label className="flex items-start gap-2.5 pt-1 text-xs text-[var(--muted-foreground)]">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 rounded border-[var(--border)] text-[#2563EB] focus:ring-[#2563EB]"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                    />
                    <span>
                      I agree to the Mana Terms and Privacy Notice and consent to processing my details to create this account.
                    </span>
                  </label>

                  <Button
                    type="submit"
                    className="h-11 w-full bg-[#2563EB] text-white shadow-[0_4px_14px_0_rgba(37,99,235,0.35)] hover:bg-[#004AC6]"
                    disabled={busy}
                  >
                    {busy ? 'Sending verification code…' : 'Send verification code →'}
                  </Button>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3.5 text-xs sm:text-[13px]">
                    <span className="text-[var(--muted-foreground)]">
                      Already have a Mana account?{' '}
                      <button
                        type="button"
                        className="font-semibold text-[#2563EB] hover:underline"
                        onClick={() => switchMode('login')}
                      >
                        Sign in
                      </button>
                    </span>
                    <a href="/explore" className="font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:underline">
                      Explore as guest →
                    </a>
                  </div>
                </form>
              ) : null}

              {mode === 'signup-otp' ? (
                <form className="space-y-4" onSubmit={handleVerifyAndRegister}>
                  <label className="block space-y-1.5 text-[13px] font-semibold text-[var(--foreground)]">
                    6-digit verification code
                    <Input
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="123456"
                      required
                      className="font-mono text-base tracking-widest tabular-nums"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/[^0-9]/g, ''))}
                    />
                  </label>
                  <Button
                    type="submit"
                    className="h-11 w-full bg-[#2563EB] text-white shadow-[0_4px_14px_0_rgba(37,99,235,0.35)] hover:bg-[#004AC6]"
                    disabled={busy}
                  >
                    {busy ? 'Creating account…' : 'Verify & create resident account'}
                  </Button>
                  <div className="flex items-center justify-between border-t border-[var(--border)] pt-3.5 text-xs sm:text-[13px]">
                    <button
                      type="button"
                      className="font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:underline"
                      onClick={() => switchMode('signup-details')}
                    >
                      ← Edit details
                    </button>
                    <button
                      type="button"
                      className="font-semibold text-[#2563EB] hover:underline"
                      disabled={busy}
                      onClick={() => void handleResendOtp()}
                    >
                      Resend code
                    </button>
                  </div>
                </form>
              ) : null}

              {mode === 'forgot-email' ? (
                <form className="space-y-4" onSubmit={handleForgotPassword}>
                  <label className="block space-y-1.5 text-[13px] font-semibold text-[var(--foreground)]">
                    Email address
                    <Input
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                    />
                  </label>
                  <Button
                    type="submit"
                    className="h-11 w-full bg-[#2563EB] text-white shadow-[0_4px_14px_0_rgba(37,99,235,0.35)] hover:bg-[#004AC6]"
                    disabled={busy}
                  >
                    {busy ? 'Sending reset code…' : 'Send reset code'}
                  </Button>
                  <div className="border-t border-[var(--border)] pt-3.5 text-center text-xs sm:text-[13px]">
                    <button
                      type="button"
                      className="font-semibold text-[#2563EB] hover:underline"
                      onClick={() => switchMode('login')}
                    >
                      ← Back to sign in
                    </button>
                  </div>
                </form>
              ) : null}

              {mode === 'forgot-reset' ? (
                <form className="space-y-4" onSubmit={handleResetPassword}>
                  <label className="block space-y-1.5 text-[13px] font-semibold text-[var(--foreground)]">
                    6-digit reset code
                    <Input
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="123456"
                      required
                      className="font-mono tracking-widest tabular-nums"
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.replace(/[^0-9]/g, ''))}
                    />
                  </label>
                  <label className="block space-y-1.5 text-[13px] font-semibold text-[var(--foreground)]">
                    New password
                    <Input
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      placeholder="Min. 8 characters"
                      required
                      value={resetPasswordValue}
                      onChange={(e) => setResetPasswordValue(e.target.value)}
                    />
                  </label>
                  <Button
                    type="submit"
                    className="h-11 w-full bg-[#2563EB] text-white shadow-[0_4px_14px_0_rgba(37,99,235,0.35)] hover:bg-[#004AC6]"
                    disabled={busy}
                  >
                    {busy ? 'Updating password…' : 'Reset password'}
                  </Button>
                  <div className="border-t border-[var(--border)] pt-3.5 text-center text-xs sm:text-[13px]">
                    <button
                      type="button"
                      className="font-semibold text-[#2563EB] hover:underline"
                      onClick={() => switchMode('login')}
                    >
                      ← Back to sign in
                    </button>
                  </div>
                </form>
              ) : null}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
