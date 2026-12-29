import React from 'react';
import { MEDAL_TEXT, standingsRow, listRowClass } from '../ui/index.ts';
import { CheckeredFlagIcon } from '../icons/CheckeredFlagIcon.tsx';
import { F1CarIcon } from '../icons/F1CarIcon.tsx';
import type { User } from '../../types.ts';
import { rankedPlace, rankOrDash } from '../../utils/rank.ts';

/** The standings as a race to the flag: one car per member, distance by points. */
export const RaceChart: React.FC<{ users: User[], currentUser: User | null, hasMore: boolean, onFetchMore: () => void, isPaging: boolean, onSelectUser?: (user: User) => void }> = ({ users, currentUser, hasMore, onFetchMore, isPaging, onSelectUser }) => {
    // Safety check: ensure users is defined
    if (!users || users.length === 0) return null;

    const maxPoints = Math.max(...users.map(u => u.totalPoints || 0), 1);
    const isYou = (user: User) => user.id === currentUser?.id
        || (!!currentUser?.displayName && user.displayName?.toLowerCase() === currentUser.displayName.toLowerCase());
    // A member nobody has ranked yet (a new season, or no picks) has no place: the row's position
    // in the list is not a rank, and must not earn a medal.
    const rows = users.map(user => standingsRow(rankedPlace(user.rank) ?? 0, isYou(user)));
    
    // Top padding is set on its own: a later lg:py-6 used to win at lg and cut it to 24px, so the
    // tile's overflow-hidden clipped the finish flag, which sits 40px above the track.
    return (
        <div className="w-full px-1 md:px-2 pt-12 md:pt-16 pb-2 md:pb-4 lg:pb-6">
            <div className="relative">
                {/* Finish Line Icon */}
                <div className="absolute -top-10 right-8 sm:right-10 md:right-14 lg:right-16 transform translate-x-1/2 z-0">
                     <CheckeredFlagIcon className="w-8 h-8 text-pure-white opacity-50" />
                </div>

                <div className="absolute top-0 bottom-0 right-8 sm:right-10 md:right-14 lg:right-16 w-px border-r-2 border-dashed border-pure-white/10 z-0"></div>

                <div className="space-y-1 relative z-10 pb-8 pt-4">
                    {users.map((user, idx) => {
                        const points = user.totalPoints || 0;
                        const rank = rankedPlace(user.rank);
                        const percent = (points / maxPoints) * 100;
                        
                        let carColor = "text-primary-red"; 
                        let rankColor = "text-highlight-silver";
                        
                        if (rank === 1) {
                            carColor = `${MEDAL_TEXT[1]} drop-shadow-[0_0_10px_rgba(250,204,21,0.6)]`;
                            rankColor = MEDAL_TEXT[1];
                        } else if (rank === 2) {
                            carColor = `${MEDAL_TEXT[2]} drop-shadow-[0_0_10px_rgba(209,213,219,0.6)]`;
                            rankColor = MEDAL_TEXT[2];
                        } else if (rank === 3) {
                            carColor = `${MEDAL_TEXT[3]} drop-shadow-[0_0_10px_rgba(251,146,60,0.6)]`;
                            rankColor = MEDAL_TEXT[3];
                        }

                        // Safe display name handling
                        const displayName = user.displayName || "Unknown Team";
                        const shortName = displayName.length > 12 ? `${displayName.substring(0, 12)}...` : displayName;

                        const isCurrentUser = isYou(user);

                        return (
                            <div key={user.id} style={rows[idx].style} className={`flex items-center gap-1.5 sm:gap-2 md:gap-3 h-10 md:h-12 lg:h-14 group px-1 md:px-2 ${listRowClass(rows, idx)}`}>
                                <div className={`w-5 sm:w-6 md:w-8 text-center font-black text-xs sm:text-sm md:text-lg lg:text-xl ${rankColor} shrink-0`}>
                                    {rankOrDash(rank)}
                                </div>
                                <div className="w-[4.5rem] sm:w-24 md:w-60 lg:w-72 text-left font-semibold md:font-bold text-[10px] md:text-sm lg:text-base text-highlight-silver md:group-hover:text-pure-white transition-colors shrink-0 flex items-center gap-1.5">
                                    <span className="md:hidden truncate">
                                        {shortName}
                                    </span>
                                    <span className="hidden md:inline truncate">
                                        {displayName}
                                    </span>
                                    {isCurrentUser && (
                                        <span className="text-[8px] font-mono font-bold text-pure-white px-1.5 py-0.2 rounded border border-pure-white/30 shrink-0">
                                            YOU
                                        </span>
                                    )}
                                </div>
                                <div className="flex-1 relative h-full flex items-center ml-2 sm:ml-4 md:ml-6 mr-1 md:mr-2">
                                    <div className="absolute left-0 right-0 border-t border-pure-white/10 w-full"></div>
                                    <div 
                                        className="relative h-full flex items-center justify-end transition-all duration-1000 ease-out pr-5 sm:pr-6 md:pr-14 lg:pr-16 cursor-pointer"
                                        style={{ width: `${percent}%` }}
                                        onClick={() => onSelectUser?.(user)}
                                    >
                                        {/* The bar's onClick opens the inspection; the button gives it a name and a keyboard stop. */}
                                        <button type="button" aria-label={`Inspect ${displayName}`} className="relative group/car rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-red">
                                            <F1CarIcon aria-hidden="true" className={`w-5 h-5 sm:w-6 sm:h-6 md:w-8 md:h-8 lg:w-10 lg:h-10 transform -rotate-90 ${carColor} transition-transform group-hover/car:scale-125 group-focus-visible/car:scale-125`} />
                                            <div aria-hidden="true" className="absolute -top-7 left-1/2 -translate-x-1/2 glass-raised rounded-md text-pure-white text-[10px] px-2 py-1 opacity-0 group-hover/car:opacity-100 group-focus-visible/car:opacity-100 whitespace-nowrap pointer-events-none transition-opacity font-bold uppercase tracking-wider z-20">
                                                Inspect
                                            </div>
                                        </button>
                                    </div>
                                </div>
                                <div className="w-8 md:w-12 text-right font-mono font-bold text-xs md:text-sm text-pure-white shrink-0">
                                    {points}
                                </div>
                            </div>
                        );
                    })}

                    {/* Pagination [S1C-01] */}
                    {hasMore && (
                        <div className="flex justify-center pt-8">
                            <button 
                                // Fix: use onFetchMore from props instead of handleFetchMore
                                onClick={onFetchMore}
                                disabled={isPaging}
                                className="glass-pill glass-interactive text-pure-white font-bold py-2.5 px-8 rounded-full flex items-center gap-3 transition-all transform active:scale-95"
                            >
                                {isPaging ? (
                                    <svg className="animate-spin h-5 w-5 text-pure-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                                ) : (
                                    <CheckeredFlagIcon className="w-5 h-5 text-primary-red" />
                                )}
                                Load More Grid
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
