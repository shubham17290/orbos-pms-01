import {
  Activity,
  BarChart3,
  Sparkles,
  Calendar,
  CalendarRange,
  CheckSquare,
  LayoutDashboard,
  ListChecks,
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

export const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/goals', label: 'My Goals', icon: Target },
  { href: '/tasks', label: 'Tasks', icon: CheckSquare },
  { href: '/planner', label: 'Planner', icon: CalendarRange },
  { href: '/calendar', label: 'Calendar', icon: Calendar },
  { href: '/habits', label: 'Habits', icon: Repeat },
  { href: '/routines', label: 'Routines', icon: ListChecks },
  { href: '/notes', label: 'Notes', icon: StickyNote },
  { href: '/activity', label: 'Activity', icon: Activity },
  { href: '/insights', label: 'Insights', icon: BarChart3 },
  { href: '/assistant', label: 'AI Assistant', icon: Sparkles },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function findNavItem(pathname: string): NavItem | undefined {
  return NAV_ITEMS.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
}
