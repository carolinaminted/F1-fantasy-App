import React, { createContext, useContext, useEffect, useState } from 'react';

// LightField is mounted in index.tsx, above App, so it cannot see the user or the season. App
// works out the one position the background may show and hands it up through this provider.
const RankContext = createContext<number | undefined>(undefined);
const SetRankContext = createContext<(rank: number | undefined) => void>(() => {});

export const WatermarkProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [rank, setRank] = useState<number | undefined>(undefined);
  return (
    <SetRankContext.Provider value={setRank}>
      <RankContext.Provider value={rank}>{children}</RankContext.Provider>
    </SetRankContext.Provider>
  );
};

export const useWatermarkRank = (): number | undefined => useContext(RankContext);

/** Shows `rank` in the background while the caller is mounted; `undefined` shows the year only. */
export const useShowWatermarkRank = (rank: number | undefined): void => {
  const setRank = useContext(SetRankContext);
  useEffect(() => {
    setRank(rank);
    return () => setRank(undefined);
  }, [setRank, rank]);
};
