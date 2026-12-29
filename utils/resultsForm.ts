import type { Event, EventResult } from '../types.ts';

export const emptyResults = (event: Event): EventResult => ({
    grandPrixFinish: Array(10).fill(null),
    gpQualifying: Array(3).fill(null),
    fastestLap: null,
    p22Driver: null,
    ...(event.hasSprint && {
        sprintFinish: Array(8).fill(null),
        sprintQualifying: Array(3).fill(null),
    }),
});

/**
 * What the results form starts from. Stored results are laid over the empty slots, not used in
 * their place: a race saved before it was marked a sprint weekend has no sprint lists, and the
 * form would have no sprint slots to fill while Save still reported success.
 */
export const resultsForForm = (event: Event, stored: EventResult | undefined): EventResult =>
    ({ ...emptyResults(event), ...stored });
