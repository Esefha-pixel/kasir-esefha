import type {LucideIcon} from 'lucide-react';
import React from 'react';

interface EmptyTabPageProps {
  title: string;
  description: string;
  icon: LucideIcon;
}

export const EmptyTabPage: React.FC<EmptyTabPageProps> = ({title, description, icon: Icon}) => {
  return (
    <section className="flex flex-col items-center justify-center text-center py-16 px-6 rounded-2xl bg-surface border border-line">
      <div className="w-14 h-14 rounded-2xl bg-accent-soft text-accent-soft-fg flex items-center justify-center mb-4">
        <Icon className="w-7 h-7" aria-hidden="true" />
      </div>
      <h2 className="text-lg font-bold text-ink">{title}</h2>
      <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-muted">{description}</p>
    </section>
  );
};
