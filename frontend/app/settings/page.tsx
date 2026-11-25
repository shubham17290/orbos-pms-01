'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useTheme } from 'next-themes';
import { setDatePreferences } from '@/lib/dates';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { toast } from 'sonner';
import {
  changePassword,
  exchangeAuthCode,
  getAuthUser,
  getProfileForAuthUser,
  requestEmailChange,
  updateCurrentUser,
  verifyEmailLink,
  type ProfilePatch,
} from '@backend/services/auth.service';
import { Sun, Moon, Monitor, Mail, Layout, Lock } from 'lucide-react';
import type { User } from '@backend/types/planner';
import { isEmailChangeLink, readEmailLink, stripAuthParams } from '@/lib/auth-links';
import { cn } from '@/lib/utils';
import { EmptyState } from '@/components/shared/empty-state';
import { z } from 'zod';

const passwordFormSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string(),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
}).refine((data) => data.newPassword !== data.currentPassword, {
  message: 'New password must be different from the current password',
  path: ['newPassword'],
});

function SettingsPageContent() {
  const { theme, setTheme } = useTheme();
  const { version, notifyDataChanged } = useDataRefresh();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [formData, setFormData] = useState({ name: '', email: '', bio: '' });
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwErrors, setPwErrors] = useState<Record<string, string>>({});
  const [pwSaving, setPwSaving] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailChangeSent, setEmailChangeSent] = useState(false);
  const [emailChanging, setEmailChanging] = useState(false);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [linkChecking, setLinkChecking] = useState(false);
  const [linkHandled, setLinkHandled] = useState(false);
  const [linkMessage, setLinkMessage] = useState<string | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);

  const loadUser = useCallback(async () => {
    try {
      const authUser = await getAuthUser();
      setPendingEmail(authUser?.newEmail ?? null);
      if (!authUser) return;
      const u = await getProfileForAuthUser(authUser);
      setUser(u);
      setFormData({ name: u.name, email: u.email, bio: u.bio ?? '' });
    } catch {
      toast.error('Could not load your profile');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
  }, [version, loadUser]);

  /* An email-change confirmation link lands here (`?token_hash=...&type=
     email_change` or `?code=...`). The token is verified before anything is
     shown, and removed from the address bar afterwards so a refresh cannot
     replay it. Supabase's secure email change asks both the current and the
     new address to confirm: the first confirmation produces no session on a
     different device, so "no session" is not treated as a failure. */
  useEffect(() => {
    const link = readEmailLink(searchParams.toString(), window.location.hash);
    const hasMarker = searchParams.get('email_changed') === '1';
    if (!isEmailChangeLink(link) && !hasMarker) return;

    let active = true;
    setLinkChecking(true);

    (async () => {
      let message = 'Email change processed.';
      try {
        if (link.tokenHash) {
          await verifyEmailLink(link.tokenHash, link.type ?? 'email_change');
        } else if (link.code) {
          await exchangeAuthCode(link.code);
        }
        const authUser = await getAuthUser();
        if (authUser) {
          setPendingEmail(authUser.newEmail);
          await loadUser();
          message = authUser.newEmail
            ? 'One confirmation received. Open the confirmation link sent to your other email address to finish the change.'
            : `Email updated to ${authUser.email}.`;
          toast.success(message);
        } else {
          message =
            'Email change confirmed. If you received a second confirmation email, open it too. Then sign in with your new address.';
          toast.success('Email change confirmed.');
        }
      } catch {
        message = 'That email confirmation link is invalid or has expired.';
        if (active) toast.error(message);
      } finally {
        if (!active) return;
        setLinkMessage(message);
        setLinkHandled(true);
        setLinkChecking(false);
        if (link.tokenHash || link.code || hasMarker) {
          router.replace(`${window.location.pathname}${stripAuthParams(window.location.search)}`, {
            scroll: false,
          });
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [searchParams, loadUser, router]);

  async function savePreference(patch: ProfilePatch) {
    if (!user) return;
    const previous = user;
    setUser({ ...user, ...patch });
    try {
      const updated = await updateCurrentUser(patch);
      setUser(updated);
      if (patch.dateFormat !== undefined || patch.timeFormat !== undefined) {
        setDatePreferences({ dateFormat: updated.dateFormat, timeFormat: updated.timeFormat });
      }
      toast.success('Preference saved');
    } catch (err) {
      setUser(previous);
      toast.error(err instanceof Error ? err.message : 'Could not save preference');
    }
  }

  async function handleThemeChange(value: 'light' | 'dark' | 'system') {
    setTheme(value);
    await savePreference({ theme: value });
  }

  async function saveProfile() {
    if (!user || profileSaving) return;
    setProfileSaving(true);
    try {
      const updated = await updateCurrentUser({ name: formData.name, bio: formData.bio });
      setUser(updated);
      toast.success('Profile updated');
      notifyDataChanged();
      setEditing(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update profile');
    } finally {
      setProfileSaving(false);
    }
  }

  async function handlePasswordChange() {
    setPwSaving(true);
    try {
      passwordFormSchema.parse(pwForm);
      setPwErrors({});
      await changePassword({ currentPassword: pwForm.currentPassword, newPassword: pwForm.newPassword });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.success('Password changed');
    } catch (err: any) {
      if (err.name === 'ZodError') {
        const fieldErrors: Record<string, string> = {};
        err.errors.forEach((e: any) => {
          fieldErrors[e.path[0]] = e.message;
        });
        setPwErrors(fieldErrors);
      } else {
        toast.error(err instanceof Error ? err.message : 'Could not change your password');
      }
    } finally {
      setPwSaving(false);
    }
  }

  async function handleEmailChange() {
    const address = newEmail.trim();
    if (!address) {
      toast.error('Enter a new email address');
      return;
    }
    if (!z.string().email().safeParse(address).success) {
      toast.error('Enter a valid email address');
      return;
    }
    if (user?.email && address.toLowerCase() === user.email.toLowerCase()) {
      toast.error('That is already your email address.');
      return;
    }
    setEmailChanging(true);
    try {
      await requestEmailChange(address);
      setEmailChangeSent(true);
      toast.success('Confirmation links sent — check both your current and new inboxes.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not change your email');
    } finally {
      setEmailChanging(false);
    }
  }

  if (linkChecking) {
    return (
      <div className="space-y-6">
        <PageHeader title="Settings" description="Manage your profile, preferences and account." />
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-12 text-center">
            <Mail className="h-8 w-8 text-primary" aria-hidden />
            <p className="text-body text-foreground">Confirming your email change…</p>
            <p className="text-caption text-muted-foreground">This only takes a moment.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  /* A confirmation link can be opened on a device that has no session yet
     (and the first half of a secure email change returns no session even on
     the same device). Show the outcome instead of the signed-in forms. */
  if (linkHandled && !user) {
    return (
      <div className="space-y-6">
        <PageHeader title="Settings" description="Manage your profile, preferences and account." />
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-12 text-center">
            <Mail className="h-8 w-8 text-primary" aria-hidden />
            <p className="max-w-md text-body text-foreground">{linkMessage}</p>
            <Button className="mt-2" onClick={() => router.push('/login')}>
              Go to sign in
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Settings" description="Manage your profile, preferences and account." />
        <div className="rounded-lg border border-dashed border-border bg-card p-12 text-center">
          <div className="skeleton-shimmer h-8 w-32 mx-auto" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Manage your profile, preferences and account." />

      {/* Profile */}
      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>Update your personal information.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
            <div className="md:col-span-4 lg:col-span-3 flex flex-col items-center gap-3">
              <div className="flex h-24 w-24 items-center justify-center rounded-[22px] border border-[#3B4757] bg-[#1B2530] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.07)]">
                <span className="font-display text-3xl uppercase text-primary">{user?.name.charAt(0) ?? 'S'}</span>
              </div>
              {!editing && (
                <Button variant="outline" size="sm" onClick={() => setEditing(true)} className="w-full">
                  Edit profile
                </Button>
              )}
            </div>
            <div className="md:col-span-8 lg:col-span-9">
              {editing ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-caption font-medium text-foreground">Full name</label>
                    <Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <label className="text-caption font-medium text-foreground">Email</label>
                    <Input type="email" value={formData.email} disabled />
                    <p className="text-caption text-muted-foreground">Change your email in the Account section below.</p>
                  </div>
                  <div className="space-y-2">
                    <label className="text-caption font-medium text-foreground">Biography</label>
                    <Textarea value={formData.bio} onChange={(e) => setFormData({ ...formData, bio: e.target.value })} rows={3} placeholder="Tell us about yourself..." />
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => { setEditing(false); loadUser(); }} size="sm">Cancel</Button>
                    <Button onClick={saveProfile} size="sm" disabled={profileSaving}>
                      {profileSaving ? 'Saving…' : 'Save changes'}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <span className="text-caption font-medium text-muted-foreground">Full name</span>
                    <span className="text-body text-foreground">{user?.name}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-caption font-medium text-muted-foreground">Email</span>
                    <span className="text-body text-foreground">{user?.email}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-caption font-medium text-muted-foreground">Biography</span>
                    <span className="text-body text-muted-foreground">{user?.bio ?? 'No biography added'}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Preferences */}
      <Card>
        <CardHeader>
          <CardTitle>Preferences</CardTitle>
          <CardDescription>Customize how the app looks and behaves.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-body font-semibold text-foreground">Theme</h3>
                <p className="text-caption text-muted-foreground">Choose your preferred color scheme.</p>
              </div>
              <Select value={user?.theme ?? theme ?? 'system'} onValueChange={(v) => handleThemeChange(v as 'light' | 'dark' | 'system')}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="light"><Sun className="mr-2 h-4 w-4" /> Light</SelectItem>
                  <SelectItem value="dark"><Moon className="mr-2 h-4 w-4" /> Dark</SelectItem>
                  <SelectItem value="system"><Monitor className="mr-2 h-4 w-4" /> System</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-body font-semibold text-foreground">Date format</h3>
                <p className="text-caption text-muted-foreground">How dates are displayed.</p>
              </div>
              <Select value={user?.dateFormat ?? 'MMM d, yyyy'} onValueChange={(v) => savePreference({ dateFormat: v })}>
                <SelectTrigger>
                  <SelectValue>MMM d, yyyy</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MMM d, yyyy">Jan 1, 2025</SelectItem>
                  <SelectItem value="yyyy-MM-dd">2025-01-01</SelectItem>
                  <SelectItem value="dd/MM/yyyy">01/01/2025</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-body font-semibold text-foreground">Time format</h3>
                <p className="text-caption text-muted-foreground">12-hour or 24-hour clock.</p>
              </div>
              <Select value={user?.timeFormat ?? '12'} onValueChange={(v) => savePreference({ timeFormat: v })}>
                <SelectTrigger>
                  <SelectValue>12-hour</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="12">12-hour (1:30 PM)</SelectItem>
                  <SelectItem value="24">24-hour (13:30)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-body font-semibold text-foreground">Week starts on</h3>
                <p className="text-caption text-muted-foreground">First day of the week in calendar views.</p>
              </div>
              <Select value={String(user?.weekStartsOn ?? 1)} onValueChange={(v) => savePreference({ weekStartsOn: Number(v) as 0 | 1 })}>
                <SelectTrigger>
                  <SelectValue>Monday</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Monday</SelectItem>
                  <SelectItem value="0">Sunday</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Account */}
      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
          <CardDescription>Account management and security.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-4">
            <div className="space-y-3 p-3 rounded-lg bg-muted/50">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
                  <Mail className="h-4 w-4" aria-hidden />
                </div>
                <div>
                  <h3 className="text-body font-medium text-foreground">Change email</h3>
                  <p className="text-caption text-muted-foreground">Current email: {user?.email}</p>
                </div>
              </div>
              {pendingEmail && (
                <p className="text-caption text-muted-foreground">
                  A change to {pendingEmail} is waiting for its second confirmation. Check both inboxes
                  and open the remaining confirmation link to finish the change.
                </p>
              )}
              {emailChangeSent ? (
                <p className="text-caption text-muted-foreground">
                  We sent confirmation links to your current and new addresses. Open the links in both
                  inboxes — Supabase completes the change only after both are confirmed.
                  <Button variant="link" size="sm" className="px-1" onClick={() => setEmailChangeSent(false)}>
                    Use a different email
                  </Button>
                </p>
              ) : (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="new@example.com"
                  />
                  <Button variant="outline" size="sm" onClick={handleEmailChange} disabled={emailChanging}>
                    {emailChanging ? 'Sending…' : 'Send confirmation link'}
                  </Button>
                </div>
              )}
            </div>
            <div className="space-y-3 p-3 rounded-lg bg-muted/50">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
                  <Lock className="h-4 w-4" aria-hidden />
                </div>
                <div>
                  <h3 className="text-body font-medium text-foreground">Change password</h3>
                  <p className="text-caption text-muted-foreground">Update your account password.</p>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <div className="space-y-1">
                  <Input
                    type="password"
                    value={pwForm.currentPassword}
                    onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                    placeholder="Current password"
                  />
                  {pwErrors.currentPassword && <p className="text-caption text-destructive">{pwErrors.currentPassword}</p>}
                </div>
                <div className="space-y-1">
                  <Input
                    type="password"
                    value={pwForm.newPassword}
                    onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                    placeholder="New password"
                  />
                  {pwErrors.newPassword && <p className="text-caption text-destructive">{pwErrors.newPassword}</p>}
                </div>
                <div className="space-y-1">
                  <Input
                    type="password"
                    value={pwForm.confirmPassword}
                    onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                    placeholder="Confirm new password"
                  />
                  {pwErrors.confirmPassword && <p className="text-caption text-destructive">{pwErrors.confirmPassword}</p>}
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={handlePasswordChange} disabled={pwSaving}>
                {pwSaving ? 'Updating…' : 'Update password'}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<p className="py-8 text-center text-caption text-muted-foreground">Loading…</p>}>
      <SettingsPageContent />
    </Suspense>
  );
}
