
import React from 'react';
import { PointsSystem, Driver, Constructor } from '../types.ts';
import { CheckeredFlagIcon } from './icons/CheckeredFlagIcon.tsx';
import { SprintIcon } from './icons/SprintIcon.tsx';
import { FastestLapIcon } from './icons/FastestLapIcon.tsx';
import { PolePositionIcon } from './icons/PolePositionIcon.tsx';
import { TrophyIcon } from './icons/TrophyIcon.tsx';
import { PageHeader } from './ui/PageHeader.tsx';
import { CATEGORY_THEME, TONE_THEME } from './ui/index.ts';
import { Page } from '../App.tsx';
import { BackIcon } from './icons/BackIcon.tsx';

interface PointsTransparencyProps {
    pointsSystem: PointsSystem;
    allDrivers: Driver[];
    allConstructors: Constructor[];
    setActivePage: (page: Page) => void;
    /**
     * Render the rules content alone, without page chrome, for hosting inside the
     * Standings rules drawer. The drawer supplies its own title and close control.
     */
    embedded?: boolean;
}

const PointTile: React.FC<{ rank: number; points: number; isTop?: boolean }> = ({ rank, points, isTop }) => (
    <div style={isTop ? { borderColor: 'rgba(218, 41, 28, 0.3)' } : undefined}
        className={`relative flex flex-col items-center justify-center p-2 md:p-3 rounded-xl transition-transform duration-300 hover:scale-105 select-none ${isTop ? 'glass-dense' : 'glass g-surface'}`}>
        <span className={`text-[10px] md:text-sm font-black uppercase tracking-widest mb-1 ${isTop ? 'text-primary-red' : 'text-highlight-silver'}`}>
            {rank === 1 ? 'Winner' : rank === 2 ? '2nd' : rank === 3 ? '3rd' : `P${rank}`}
        </span>
        <span className="text-2xl md:text-4xl font-black text-pure-white leading-none mb-1">{points}</span>
        <span className="text-[9px] md:text-xs font-bold text-highlight-silver/60 uppercase tracking-widest">Points</span>
    </div>
);

const QualiRow: React.FC<{ rank: number; points: number }> = ({ rank, points }) => (
    <div className="flex justify-between items-center py-2.5 border-b border-pure-white/5 last:border-0 select-none">
        {/* Adjusted labels to Q2/Q3 if it's the last two ranks of a 3-part qualifying system, 
            or keep Q1-3 based on actual system index. F1 usually awards for Q1/2/3 logic in fantasy. */}
        <span className="text-highlight-silver text-sm font-bold uppercase tracking-widest">Q{rank}</span>
        <span className="font-bold text-pure-white text-lg">{points} <span className="text-xs text-highlight-silver font-normal uppercase">pts</span></span>
    </div>
);

const PointsCard: React.FC<{ 
    title: string; 
    icon: React.FC<any>; 
    subtitle?: string;
    className?: string;
    headerColor?: string;
    children: React.ReactNode;
}> = ({ title, icon: Icon, subtitle, className, headerColor, children }) => (
    <div className={`glass g-surface rounded-2xl flex flex-col overflow-hidden select-none ${className}`}>
        {/* Header */}
        <div className={`px-4 py-3.5 flex items-center gap-3 border-b border-pure-white/5 shrink-0`}>
            <div className={`p-2 rounded-lg ${headerColor || `${TONE_THEME.neutral.bg} text-pure-white`}`}>
                <Icon className="w-5 h-5" />
            </div>
            <div>
                <h3 className="text-base font-bold text-pure-white leading-none uppercase tracking-wider">{title}</h3>
                {subtitle && <p className="text-[10px] text-highlight-silver mt-1 uppercase font-semibold tracking-tight">{subtitle}</p>}
            </div>
        </div>
        {/* Body */}
        <div className="p-4 flex-1 flex flex-col justify-center min-h-0">
            {children}
        </div>
    </div>
);

const PointsTransparency: React.FC<PointsTransparencyProps> = ({ pointsSystem, setActivePage, embedded = false }) => {
    
    const hubAction = (
        <button 
            onClick={() => setActivePage('league-hub')}
            className="flex items-center gap-2 text-highlight-silver hover:text-pure-white transition-colors glass-pill glass-interactive px-4 py-2 rounded-full"
        >
            <BackIcon className="w-4 h-4" /> 
            <span className="text-sm font-bold">League Hub</span>
        </button>
    );

    return (
        <div className={embedded ? 'w-full' : 'flex flex-col md:h-full w-full max-w-7xl mx-auto md:pb-safe'}>
            {!embedded && (
                <div className="flex-none">
                    <PageHeader 
                        title="SCORING RULES" 
                        icon={TrophyIcon} 
                        leftAction={hubAction}
                    />
                </div>
            )}

            {/* Dashboard Grid - Using h-full context to align columns on desktop, auto on mobile */}
            <div 
                className={embedded ? 'px-0' : 'md:flex-1 md:overflow-y-auto custom-scrollbar md:min-h-0 px-1'}
                style={embedded ? undefined : { overscrollBehaviorY: 'contain', WebkitOverflowScrolling: 'touch' }}
            >
                <div className={`grid grid-cols-1 gap-4 content-start ${embedded ? '' : 'md:grid-cols-12 h-auto md:min-h-full pb-24 md:pb-0'}`}>
                    
                    {/* LEFT COLUMN: RACE EVENTS */}
                    <div className="md:col-span-8 flex flex-col gap-4">
                        
                        {/* Grand Prix */}
                        <PointsCard 
                            title="Grand Prix" 
                            subtitle="Sunday Feature Race (Top 10)" 
                            icon={CheckeredFlagIcon} 
                            headerColor="bg-primary-red text-on-primary"
                        >
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                                {pointsSystem.grandPrixFinish.map((p, i) => (
                                    <PointTile key={i} rank={i + 1} points={p} isTop={i < 3} />
                                ))}
                            </div>
                        </PointsCard>

                        {/* Sprint Race */}
                        <PointsCard 
                            title="Sprint Race" 
                            subtitle="Saturday Sprint (Top 8)" 
                            icon={SprintIcon} 
                            headerColor={`${TONE_THEME.neutral.bg} text-pure-white`}
                        >
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                {pointsSystem.sprintFinish.map((p, i) => (
                                    <PointTile key={i} rank={i + 1} points={p} isTop={i === 0} />
                                ))}
                            </div>
                        </PointsCard>

                    </div>

                    {/* RIGHT COLUMN: SIDEBAR - Height matched flex container */}
                    <div className="md:col-span-4 flex flex-col gap-4 h-full">
                        
                        {/* Qualifying */}
                        <PointsCard 
                            title="Qualifying" 
                            subtitle="GP & Sprint Sessions" 
                            icon={PolePositionIcon} 
                            headerColor="bg-blue-600 text-on-primary"
                            className="flex-none"
                        >
                            <div className="space-y-1">
                                {pointsSystem.gpQualifying.map((p, i) => (
                                    <QualiRow key={i} rank={i + 1} points={p} />
                                ))}
                            </div>
                        </PointsCard>

                        {/* Fastest Lap */}
                        <PointsCard 
                            title="Fastest Lap" 
                            icon={FastestLapIcon} 
                            headerColor="bg-purple-600 text-on-primary"
                            className="flex-none"
                        >
                            <div className="flex items-center justify-between py-2">
                                <span className="text-xs text-highlight-silver uppercase tracking-widest font-bold">Award Bonus</span>
                                <div className="flex items-baseline gap-1">
                                    <span className={`text-4xl font-black ${CATEGORY_THEME.fl.text}`}>{pointsSystem.fastestLap}</span>
                                    <span className={`text-xs font-bold uppercase ${CATEGORY_THEME.fl.text}`}>pts</span>
                                </div>
                            </div>
                        </PointsCard>

                        {/* Logic Breakdown / Rules Info - flex-1 to fill the vertical gap and align bottom */}
                        <div className="glass g-surface rounded-2xl p-5 flex flex-col justify-between flex-1 min-h-[160px]">
                            <div>
                                <h4 className="text-xs font-black text-highlight-silver uppercase tracking-[0.2em] mb-4">Scoring Mechanics</h4>
                                <div className="space-y-4">
                                    <div className="flex gap-4">
                                        <div className="w-1.5 h-auto rounded-full bg-primary-red shrink-0"></div>
                                        <div className="flex-1">
                                            <span className="block text-primary-red font-black text-[10px] uppercase tracking-wider mb-1">Team Score</span>
                                            <p className="text-xs leading-relaxed text-ghost-white opacity-80 italic">Sum of <strong className="text-pure-white not-italic">both</strong> drivers' points for the session.</p>
                                        </div>
                                    </div>
                                    <div className="flex gap-4">
                                        <div className="w-1.5 h-auto rounded-full bg-tone-info shrink-0"></div>
                                        <div className="flex-1">
                                            <span className="block text-tone-info font-black text-[10px] uppercase tracking-wider mb-1">Driver Score</span>
                                            <p className="text-xs leading-relaxed text-ghost-white opacity-80 italic">Points earned individually by your <strong className="text-pure-white not-italic">selected</strong> drivers.</p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="pt-4 border-t border-pure-white/5 mt-4">
                                <p className="text-[10px] text-center font-mono text-highlight-silver opacity-40 uppercase tracking-widest">
                                    Total = Teams + Drivers + FL - Pen.
                                </p>
                            </div>
                        </div>

                    </div>
                </div>
            </div>
        </div>
    );
};

export default PointsTransparency;
