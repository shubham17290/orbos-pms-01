'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Eye, EyeOff, Mail, Lock, User } from 'lucide-react';
import { toast } from 'sonner';
import { resendConfirmationEmail, signUp } from '@backend/services/auth.service';
import { ApiError } from '@backend/lib/errors';
import { useRouter } from 'next/navigation';
import { AuthShell } from '@/components/layout/auth-shell';
import { useResendCooldown } from '@/hooks/use-resend-cooldown';
import { z } from 'zod';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

export default function RegisterPage() {
  const [formData, setFormData] = useState({ name: '', email: '', password: '', confirmPassword: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [accountExists, setAccountExists] = useState(false);
  const [resending, setResending] = useState(false);
  const resendCooldown = useResendCooldown(60);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      registerSchema.parse(formData);
      setErrors({});
      const { profileError } = await signUp({
        name: formData.name,
        email: formData.email,
        password: formData.password,
      });
      toast.success('Account created');
      if (profileError) {
        toast.warning('Account created, but your profile could not be saved. Some settings may be unavailable until the database is repaired.');
      }
      router.push('/dashboard');
    } catch (err: any) {
      if (err instanceof ApiError && err.code === 'email_confirmation_required') {
        setConfirmationSent(true);
        return;
      }
      if (err instanceof ApiError && err.code === 'account_exists') {
        setAccountExists(true);
        return;
      }
      if (err.name === 'ZodError') {
        const fieldErrors: Record<string, string> = {};
        err.errors.forEach((e: any) => {
          fieldErrors[e.path[0]] = e.message;
        });
        setErrors(fieldErrors);
      } else {
        toast.error(err instanceof Error ? err.message : 'Registration failed');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    try {
      await resendConfirmationEmail(formData.email);
      resendCooldown.start();
      toast.success('Confirmation email sent again — check your inbox.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not resend the confirmation email');
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthShell>
      <Card className="w-full border-border">
        <CardHeader className="space-y-2 text-center">
          <p className="text-micro">Register</p>
          <CardTitle className="font-display text-[1.55rem] font-normal uppercase tracking-[0.03em]">Create account</CardTitle>
          <CardDescription>Join your personal management system.</CardDescription>
        </CardHeader>
        <CardContent>
          {accountExists ? (
            <div className="text-center py-8">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-secondary text-foreground">
                <User className="h-6 w-6" aria-hidden />
              </div>
              <h3 className="text-body font-medium text-foreground">Account already exists</h3>
              <p className="text-caption text-muted-foreground">
                An account with {formData.email} already exists. Sign in, or reset your password if you have
                forgotten it.
              </p>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
                <Button asChild>
                  <Link href="/login">Sign in</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/forgot-password">Reset password</Link>
                </Button>
              </div>
            </div>
          ) : confirmationSent ? (
            <div className="text-center py-8">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-secondary text-foreground">
                <Mail className="h-6 w-6" aria-hidden />
              </div>
              <h3 className="text-body font-medium text-foreground">Check your email</h3>
              <p className="text-caption text-muted-foreground">
                We sent a confirmation link to {formData.email}. Confirm your account, then sign in.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={handleResend}
                disabled={resending || resendCooldown.coolingDown}
              >
                {resending
                  ? 'Sending…'
                  : resendCooldown.coolingDown
                    ? `Resend in ${resendCooldown.remaining}s`
                    : 'Resend confirmation email'}
              </Button>
            </div>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label className="text-caption font-medium text-foreground">Full name</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Jane Doe"
                  className="pl-10"
                  required
                />
              </div>
              {errors.name && <p className="text-caption text-destructive">{errors.name}</p>}
            </div>
            <div className="space-y-2">
              <label className="text-caption font-medium text-foreground">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="name@example.com"
                  className="pl-10"
                  required
                />
              </div>
              {errors.email && <p className="text-caption text-destructive">{errors.email}</p>}
            </div>
            <div className="space-y-2">
              <label className="text-caption font-medium text-foreground">Password</label>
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
              <label className="text-caption font-medium text-foreground">Confirm password</label>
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
              {loading ? 'Creating account...' : 'Create account'}
            </Button>
          </form>
          )}
        </CardContent>
        <CardFooter className="flex flex-col gap-2 text-center">
          <p className="text-caption text-muted-foreground">
            Already have an account?{' '}
            <Link href="/login" className="text-foreground underline decoration-primary/40 underline-offset-4 hover:decoration-primary font-medium">
              Sign in
            </Link>
          </p>
        </CardFooter>
      </Card>
    </AuthShell>
  );
}
