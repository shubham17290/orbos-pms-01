'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { toast } from 'sonner';
import {
  exchangeAuthCode,
  getAuthUser,
  updatePassword,
  verifyEmailLink,
} from '@backend/services/auth.service';
import { AuthShell } from '@/components/layout/auth-shell';
import { readEmailLink, stripAuthParams } from '@/lib/auth-links';
import { z } from 'zod';

const resetSchema = z.object({
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

type Status = 'checking' | 'ready' | 'invalid' | 'done';

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<Status>('checking');
  const [formData, setFormData] = useState({ password: '', confirmPassword: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  /* The reset email links here with `?code=...` (or a session hash). The
     code is exchanged for a short-lived recovery session; without one there
     is no way to set a new password, so an expired link stops here. */
  useEffect(() => {
    let active = true;
    const establishSession = async () => {
      const link = readEmailLink(searchParams.toString(), window.location.hash);
      try {
        /* Supabase reports a dead link in the hash (implicit flow) or as
           `?error=...`; there is no session to establish in that case. */
        if (link.errorCode) {
          if (active) setStatus('invalid');
        } else {
          if (link.tokenHash) {
            await verifyEmailLink(link.tokenHash, link.type ?? 'recovery');
          } else if (link.code) {
            await exchangeAuthCode(link.code);
          }
          /* A valid recovery link only needs a session; the profile row is
             irrelevant here and may not exist yet. */
          const user = await getAuthUser();
          if (active) setStatus(user ? 'ready' : 'invalid');
        }
      } catch {
        if (active) setStatus('invalid');
      } finally {
        /* Never leave a single-use token in the address bar: refreshing it
           would replay a consumed token and look like an expired link. */
        if (link.tokenHash || link.code || link.errorCode) {
          window.history.replaceState(
            null,
            '',
            window.location.pathname + stripAuthParams(window.location.search),
          );
        }
      }
    };
    establishSession();
    return () => {
      active = false;
    };
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      resetSchema.parse(formData);
      setErrors({});
      await updatePassword(formData.password);
      setStatus('done');
      toast.success('Password updated');
    } catch (err: any) {
      if (err.name === 'ZodError') {
        const fieldErrors: Record<string, string> = {};
        err.errors.forEach((e: any) => {
          fieldErrors[e.path[0]] = e.message;
        });
        setErrors(fieldErrors);
      } else {
        toast.error(err instanceof Error ? err.message : 'Could not update your password');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="w-full border-border">
      <CardHeader className="space-y-2 text-center">
        <p className="text-micro">Reset</p>
        <CardTitle className="font-display text-[1.55rem] font-normal uppercase tracking-[0.03em]">
          {status === 'done' ? 'Password updated' : 'Set a new password'}
        </CardTitle>
        <CardDescription>
          {status === 'invalid'
            ? 'This reset link is invalid or has expired.'
            : status === 'done'
              ? 'Your password has been changed. You are signed in with it now.'
              : 'Choose a new password for your account.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {status === 'checking' && (
          <p className="py-8 text-center text-caption text-muted-foreground">Checking your reset link…</p>
        )}
        {status === 'invalid' && (
          <div className="space-y-4 py-4 text-center">
            <p className="text-caption text-muted-foreground">
              Reset links expire after an hour and can only be used once. Request a fresh one below.
            </p>
            <Button className="w-full" onClick={() => router.push('/forgot-password')}>
              Request a new reset link
            </Button>
          </div>
        )}
        {status === 'done' && (
          <div className="py-4 text-center">
            <Button className="w-full" onClick={() => router.push('/dashboard')}>
              Continue to dashboard
            </Button>
          </div>
        )}
        {status === 'ready' && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label className="text-caption font-medium text-foreground">New password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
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
              {errors.password && <p className="text-caption text-destructive">{errors.password}</p>}
            </div>
            <div className="space-y-2">
              <label className="text-caption font-medium text-foreground">Confirm new password</label>
              <Input
                type={showPassword ? 'text' : 'password'}
                value={formData.confirmPassword}
                onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                placeholder="••••••••"
                required
              />
              {errors.confirmPassword && <p className="text-caption text-destructive">{errors.confirmPassword}</p>}
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Updating…' : 'Update password'}
            </Button>
          </form>
        )}
      </CardContent>
      <CardFooter className="flex flex-col gap-2 text-center">
        <p className="text-caption text-muted-foreground">
          <Link href="/login" className="text-foreground underline decoration-primary/40 underline-offset-4 hover:decoration-primary font-medium">
            Back to sign in
          </Link>
        </p>
      </CardFooter>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell>
      <Suspense fallback={<p className="py-8 text-center text-caption text-muted-foreground">Checking your reset link…</p>}>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
