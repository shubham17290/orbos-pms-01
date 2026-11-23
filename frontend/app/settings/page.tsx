'use client';

import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useTheme } from 'next-themes';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { toast } from 'sonner';
import { getCurrentUser, updateCurrentUser } from '@backend/services/auth.service';
import { Sun, Moon, Monitor, User as UserIcon, Mail, Layout } from 'lucide-react';
import type { User } from '@backend/types/planner';
import { cn } from '@/lib/utils';
import { EmptyState } from '@/components/shared/empty-state';

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { version, notifyDataChanged } = useDataRefresh();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [formData, setFormData] = useState({ name: '', email: '', bio: '' });

  useEffect(() => {
    loadUser();
  }, [version]);

  async function loadUser() {
    try {
      const u = await getCurrentUser();
      if (u) {
        setUser(u);
        setFormData({ name: u.name, email: u.email, bio: u.bio ?? '' });
      }
    } catch {
      toast.error('Could not load your profile');
    } finally {
      setLoading(false);
    }
  }

  async function saveProfile() {
    if (!user) return;
    try {
      const updated = await updateCurrentUser({ name: formData.name, bio: formData.bio });
      setUser(updated);
      toast.success('Profile updated');
      notifyDataChanged();
      setEditing(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update profile');
    }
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
                    <p className="text-caption text-muted-foreground">Your email address can&apos;t be changed here yet.</p>
                  </div>
                  <div className="space-y-2">
                    <label className="text-caption font-medium text-foreground">Biography</label>
                    <Textarea value={formData.bio} onChange={(e) => setFormData({ ...formData, bio: e.target.value })} rows={3} placeholder="Tell us about yourself..." />
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => { setEditing(false); loadUser(); }} size="sm">Cancel</Button>
                    <Button onClick={saveProfile} size="sm">Save changes</Button>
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
              <Select value={theme ?? 'system'} onValueChange={setTheme}>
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
              <Select value="MMM d, yyyy">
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
              <Select value="12">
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
              <Select value="1">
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
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 opacity-50 pointer-events-none">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
                  <UserIcon className="h-4 w-4" aria-hidden />
                </div>
                <div>
                  <h3 className="text-body font-medium text-foreground">Change password</h3>
                  <p className="text-caption text-muted-foreground">Update your account password.</p>
                </div>
              </div>
              <span className="text-caption text-muted-foreground">Coming soon</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 opacity-50 pointer-events-none">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
                  <Mail className="h-4 w-4" aria-hidden />
                </div>
                <div>
                  <h3 className="text-body font-medium text-foreground">Email preferences</h3>
                  <p className="text-caption text-muted-foreground">Manage notification settings.</p>
                </div>
              </div>
              <span className="text-caption text-muted-foreground">Coming soon</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
