'use client';

import { cn } from '@/lib/utils';

interface SectionHeaderProps {
  title: string;
  icon?: React.ReactNode;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function SectionHeader({ title, icon, description, action, className }: SectionHeaderProps) {
  return (
    <div className={cn('section-header', className)}>
      <div className="section-title">
        {icon && <span className="section-title-icon">{icon}</span>}
        <h3 className="section-title-text">{title}</h3>
      </div>
      {description && <p className="text-caption text-muted-foreground">{description}</p>}
      {action && <div className="ml-auto flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  );
}
