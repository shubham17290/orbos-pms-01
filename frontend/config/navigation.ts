import {
  Activity,
  BarChart3,
  Sparkles,
  Calendar,
  CalendarRange,
  CheckSquare,
  Flag,
  LayoutDashboard,
  Repeat,
  Settings,
  StickyNote,
  Target,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

// Spec §4 sidebar (12 items): Overview · My Goals · Milestones · Planner ·
// Tasks · Calendar · Habits & Routines · Notes · Activity · Insights ·
// AI Assistant · Settings. Routines stay reachable inside the Habits page.
export const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/goals', label: 'My Goals', icon: Target },
  { href: '/milestones', label: 'Milestones', icon: Flag },
  { href: '/planner', label: 'Planner', icon: CalendarRange },
  { href: '/tasks', label: 'Tasks', icon: CheckSquare },
  { href: '/calendar', label: 'Calendar', icon: Calendar },
  { href: '/habits', label: 'Habits & Routines', icon: Repeat },
  { href: '/notes', label: 'Notes', icon: StickyNote },
  { href: '/activity', label: 'Activity', icon: Activity },
  { href: '/insights', label: 'Insights', icon: BarChart3 },
  { href: '/assistant', label: 'AI Assistant', icon: Sparkles },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function findNavItem(pathname: string): NavItem | undefined {
  return NAV_ITEMS.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
}
