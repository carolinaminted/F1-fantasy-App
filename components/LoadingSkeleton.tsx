
import React from 'react';
import { useGlassV2 } from './ui/PageShell.tsx';
import { TILE_BASE } from './ui/tokens.ts';

// Inside a v2 page a placeholder is glass, so it answers Clear and Frosted like the tile it stands in for.
export const Skeleton: React.FC<{ className?: string }> = ({ className }) => {
  const v2 = useGlassV2();
  return <div className={`animate-pulse ${v2 ? 'glass-dense' : 'bg-pure-white/5'} rounded ${className}`} />;
};

/** A pulsing bar inside a glass tile. Stronger than Skeleton: it sits on a tint, not the canvas. */
const Bar: React.FC<{ className?: string }> = ({ className }) => (
  <div className={`animate-pulse rounded-full bg-pure-white/10 ${className}`} />
);

/**
 * The app shell before there is anything to put in it. Each box copies the real one (SideNav,
 * the floating header, TabBar, a Tile), so the shell does not move when the app replaces it.
 */
export const AppSkeleton: React.FC = () => (
  <div className="fixed inset-0 flex flex-col md:flex-row overflow-hidden text-ghost-white">
    <div className="hidden md:flex flex-col gap-3 w-72 glass-chrome m-3 rounded-3xl p-4 shrink-0 h-[calc(100vh-1.5rem)]">
       <div className="flex items-center gap-3 p-2 mb-4">
          <Bar className="w-10 h-10 shrink-0" />
          <Bar className="h-6 w-32" />
       </div>
       {[...Array(6)].map((_, i) => <Bar key={i} className="h-12 w-full" />)}
       <div className="mt-auto p-2">
          <Bar className="h-6 w-24" />
       </div>
    </div>

    <div className="relative flex-1 flex flex-col h-full overflow-hidden">
        <div className="absolute inset-x-3 top-[calc(0.5rem+env(safe-area-inset-top))] z-50 grid grid-cols-3 items-center rounded-full px-4 py-2 glass-chrome md:hidden">
            <Bar className="h-10 w-10 justify-self-start" />
            <Bar className="h-6 w-28 justify-self-center" />
            <Bar className="h-5 w-14 justify-self-end" />
        </div>

        <div className="flex-1 overflow-hidden p-4 md:p-8 pt-[calc(4.75rem+env(safe-area-inset-top))] space-y-6">
            <div className={`${TILE_BASE} h-64 p-6 flex flex-col justify-end gap-3`}>
                <Bar className="h-4 w-24" />
                <Bar className="h-10 w-2/3" />
                <Bar className="h-4 w-1/2" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {[...Array(2)].map((_, i) => (
                    <div key={i} className={`${TILE_BASE} h-48 p-6 flex flex-col gap-3`}>
                        <Bar className="h-4 w-28" />
                        <Bar className="h-8 w-1/2" />
                    </div>
                ))}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[...Array(4)].map((_, i) => (
                    <div key={i} className={`${TILE_BASE} h-32 p-4 flex flex-col gap-3`}>
                        <Bar className="h-3 w-16" />
                        <Bar className="h-8 w-20" />
                    </div>
                ))}
            </div>
        </div>

        <div className="absolute inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-50 grid h-16 grid-cols-5 items-center gap-1 rounded-full p-1.5 glass-chrome md:hidden">
            {[...Array(5)].map((_, i) => <Bar key={i} className="h-8 w-8 mx-auto" />)}
        </div>
    </div>
  </div>
);

export const ListSkeleton: React.FC<{ rows?: number; height?: string }> = ({ rows = 5, height = "h-16" }) => (
  <div className="space-y-3 w-full animate-fade-in">
    {[...Array(rows)].map((_, i) => (
      <Skeleton key={i} className={`${height} w-full rounded-lg`} />
    ))}
  </div>
);

export const CardGridSkeleton: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-in">
    {[...Array(count)].map((_, i) => (
      <Skeleton key={i} className="h-32 w-full rounded-xl" />
    ))}
  </div>
);

export const ProfileSkeleton: React.FC = () => (
    <div className="space-y-8 animate-fade-in max-w-7xl mx-auto w-full">
        <div className="flex flex-col items-center gap-4 py-8">
            <Skeleton className="h-10 w-64" />
            <Skeleton className="h-6 w-32 rounded-full" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
             {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-28 w-full rounded-lg" />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <Skeleton className="h-96 w-full rounded-lg" />
            <div className="space-y-4">
                {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-lg" />)}
            </div>
        </div>
    </div>
);
