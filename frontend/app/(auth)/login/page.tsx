'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Eye, EyeOff, Mail, Lock } from 'lucide-react';
import { toast } from 'sonner';
import {
  exchangeAuthCode,
  getAuthUser,
  resendConfirmationEmail,
  signIn,
  verifyEmailLink,
} from '@backend/services/auth.service';
import { ApiError } from '@backend/lib/errors';
import { useRouter, useSearchParams } from 'next/navigation';
import { AuthShell } from '@/components/layout/auth-shell';
import { useResendCooldown } from '@/hooks/use-resend-cooldown';
import { readEmailLink, stripAuthParams } from '@/lib/auth-links';
import { cn } from '@/lib/utils';

function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [needsConfirmation, setNeedsConfirmation] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const resendCooldown = useResendCooldown(60);
  const router = useRouter();
  const searchParams = useSearchParams();

  /* Email links land here: confirm the account from `?code=...`, show the
     confirmation banner for `?confirmed=1`, and send signed-in visitors
     straight to the dashboard. A bad/expired link arrives as
     `#error=...&error_code=otp_expired` in the hash (Supabase redirects to
     the Site URL) or as `?auth_error=...` (carried over by AppShell, which
     would otherwise drop the hash on its way to /login). Show a persistent
     banner with a resend action instead of failing silently. */
  useEffect(() => {
    let active = true;
    const handleLanding = async () => {
      const link = readEmailLink(searchParams.toString(), window.location.hash);
      const hadConfirmedMarker = searchParams.get('confirmed') === '1';

      if (link.errorCode) {
        if (active) setLinkError(link.errorCode);
      } else if (link.tokenHash) {
        if (!link.type) {
          if (active) setLinkError('otp_expired');
        } else {
          try {
            await verifyEmailLink(link.tokenHash, link.type);
            if (active) setNotice('Email confirmed — you are signed in.');
          } catch {
            if (active) setLinkError('otp_expired');
          }
        }
      } else if (link.code) {
        try {
          await exchangeAuthCode(link.code);
          if (active) setNotice('Email confirmed — you are signed in.');
        } catch {
          if (active) setLinkError('otp_expired');
        }
      } else if (hadConfirmedMarker) {
        setNotice('Email confirmed — sign in to continue.');
      }

      /* Remove the single-use token (and any error hash) so a refresh cannot
         replay it and report a valid link as expired. */
      if (link.errorCode || link.tokenHash || link.code || hadConfirmedMarker) {
        window.history.replaceState(
          null,
          '',
          window.location.pathname + stripAuthParams(window.location.search),
        );
      }

      /* Check the session, not the profile row: a missing profile must not
         make a valid confirmation link look unusable. */
      const user = await getAuthUser().catch(() => null);
      if (active && user) router.replace('/dashboard');
    };
    handleLanding();
    return () => {
      active = false;
    };
  }, [searchParams, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { profileError } = await signIn({ email, password });
      toast.success('Welcome back');
      if (profileError) {
        /* The session is valid, but preferences/profile data are unavailable.
           Say so plainly instead of pretending everything loaded. */
        toast.warning('Signed in, but your profile could not be loaded. Some settings may be unavailable until the database is repaired.');
      }
      router.push('/dashboard');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'email_confirmation_required') {
        setNeedsConfirmation(email);
        toast.error(err.message);
      } else {
        toast.error(err instanceof Error ? err.message : 'Login failed');
      }
    } finally {
      setLoading(false);
    }
  };

  /* One resend handler for both entry points: the expired-link banner
     (which resends to the address typed in the form and clears the banner
     on success) and the unconfirmed-account notice (which resends to the
     address that just failed to sign in). */
  const handleResend = async (targetEmail: string, fromExpiredLink: boolean) => {
    const target = targetEmail.trim();
    if (!target) {
      toast.error('Enter your email above first, then tap Resend.');
      return;
    }
    setResending(true);
    try {
      await resendConfirmationEmail(target);
      resendCooldown.start();
      if (fromExpiredLink) setLinkError(null);
      toast.success(
        fromExpiredLink
          ? 'Fresh confirmation email sent — check your inbox and open the newest one.'
          : 'Confirmation email sent — check your inbox.',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not resend the confirmation email');
    } finally {
      setResending(false);
    }
  };

  return (
    <Card className="w-full border-border">
      <CardHeader className="space-y-2 text-center">
        <p className="text-micro">Sign in</p>
        <CardTitle className="font-display text-[1.55rem] font-normal uppercase tracking-[0.03em]">Welcome back</CardTitle>
        <CardDescription>Sign in to your personal management system.</CardDescription>
      </CardHeader>
      <CardContent>
        {notice && (
          <p className="mb-4 rounded-lg border border-border bg-secondary px-3 py-2 text-center text-caption text-foreground">
            {notice}
          </p>
        )}
        {linkError && (
          <div className="mb-4 space-y-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-3 text-center">
            <p className="text-caption font-medium text-foreground">That email link has expired or was already used.</p>
            <p className="text-caption text-muted-foreground">
              Email links work once and expire after an hour, and only the newest one works — if you asked for more
              than one, open the latest email. Some email apps also open links in advance, which uses them up.
              If this was a password-reset link, use &ldquo;Forgot password?&rdquo; below instead.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleResend(email, true)}
              disabled={resending || resendCooldown.coolingDown}
            >
              {resending
                ? 'Sending…'
                : resendCooldown.coolingDown
                  ? `Resend in ${resendCooldown.remaining}s`
                  : 'Resend confirmation email'}
            </Button>
          </div>
        )}
        {needsConfirmation && (
          <div className="mb-4 space-y-2 rounded-lg border border-border bg-secondary px-3 py-3 text-center">
            <p className="text-caption text-muted-foreground">
              This account isn&apos;t confirmed yet. Check your inbox for the link from when you signed
              up, or send a fresh one.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleResend(needsConfirmation, false)}
              disabled={resending || resendCooldown.coolingDown}
            >
              {resending
                ? 'Sending…'
                : resendCooldown.coolingDown
                  ? `Resend in ${resendCooldown.remaining}s`
                  : 'Resend confirmation email'}
            </Button>
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label className="text-caption font-medium text-foreground">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="pl-10"
                  required
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-caption font-medium text-foreground">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pl-10"
                  required
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-2 top-1/2 -translate-y-1/2"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign in'}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="flex flex-col gap-2 text-center">
          <p className="text-caption text-muted-foreground">
            Don&apos;t have an account?{' '}
            <Link href="/register" className="text-foreground underline decoration-primary/40 underline-offset-4 hover:decoration-primary font-medium">
              Create one
            </Link>
          </p>
          <p className="text-caption text-muted-foreground">
            <Link href="/forgot-password" className="text-foreground underline decoration-primary/40 underline-offset-4 hover:decoration-primary font-medium">
              Forgot password?
            </Link>
          </p>
        </CardFooter>
      </Card>
  );
}

export default function LoginPage() {
  return (
    <AuthShell>
      <Suspense fallback={<p className="py-8 text-center text-caption text-muted-foreground">Loading…</p>}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
