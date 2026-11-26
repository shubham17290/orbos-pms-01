'use client';

import { cn } from '@/lib/utils';
import { memo } from 'react';

interface StatCardProps {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  trend?: { label: string; value: number; positive: boolean };
}

export const StatCard = memo(function StatCard({ title, value, icon, trend }: StatCardProps) {
  return (
    <div className="card-elevated p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <p className="text-micro">{title}</p>
        <span className="text-muted-foreground [&>svg]:h-4 [&>svg]:w-4">{icon}</span>
      </div>
      <div className="flex items-baseline gap-1">
        <span className="text-2xl font-bold text-foreground">{value}</span>
        {trend && (
          <span className={cn('text-caption font-medium', trend.positive ? 'text-success' : 'text-destructive')}>
            {trend.positive ? '↑' : '↓'} {trend.value}%
          </span>
        )}
      </div>
    </div>
  );
});
