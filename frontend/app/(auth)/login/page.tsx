'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Eye, EyeOff, Mail, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { store } from '@backend/services/store';
import { useRouter } from 'next/navigation';
import { AuthShell } from '@/components/layout/auth-shell';
import { cn } from '@/lib/utils';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = store.authenticateUser(email, password);
      if (!user) {
        toast.error('Invalid email or password');
        return;
      }
      toast.success('Welcome back');
      router.push('/dashboard');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <Card className="w-full border-border">
        <CardHeader className="space-y-2 text-center">
          <p className="text-micro">Sign in</p>
          <CardTitle className="font-display text-[1.55rem] font-normal uppercase tracking-[0.03em]">Welcome back</CardTitle>
          <CardDescription>Sign in to your personal management system.</CardDescription>
        </CardHeader>
        <CardContent>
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
      <div className="mt-6 text-center text-[10px] uppercase tracking-[0.2em] text-muted-foreground/70">
        Seeded account — student@example.com · any password works.
      </div>
    </AuthShell>
  );
}
