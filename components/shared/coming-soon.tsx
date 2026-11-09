import { Construction } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { Badge } from '@/components/ui/badge';

interface ComingSoonProps {
  title: string;
  description: string;
}

export function ComingSoon({ title, description }: ComingSoonProps) {
  return (
    <div>
      <PageHeader title={title} description={description} />
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border bg-card px-6 py-16 text-center shadow-card">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Construction className="h-6 w-6" aria-hidden />
        </div>
        <Badge variant="secondary" className="text-caption">In development</Badge>
        <p className="max-w-sm text-body text-muted-foreground">
          This module is not built yet. It will be available in a future update.
        </p>
      </div>
    </div>
  );
}
