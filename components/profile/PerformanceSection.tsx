import React, { useMemo, useState } from 'react';
import type { Constructor, Driver } from '../../types.ts';
import type { SelectionYield } from '../../services/scoringService.ts';
import { DataTable, SectionHeader, SegmentedControl, teamColor, type Column, type Segment } from '../ui/index.ts';
import { LeaderboardIcon } from '../icons/LeaderboardIcon.tsx';
import { listedEntities } from '../../utils/entityVisibility.ts';

type Kind = 'drivers' | 'teams';
type SortKey = 'average' | 'points' | 'picks';
interface Row { id: string; name: string; team?: string; color: string; y?: SelectionYield; rank?: number }

const KINDS: Segment<Kind>[] = [{ value: 'drivers', label: 'Drivers' }, { value: 'teams', label: 'Teams' }];
const SORTS: Segment<SortKey>[] = [{ value: 'average', label: 'Avg / pick' }, { value: 'points', label: 'Total' }, { value: 'picks', label: 'Picks' }];

/**
 * What each driver and team has earned this member per selection: picks, slot points and the
 * average. Picked entities rank by the chosen sort; the never-picked follow, by name, retired ones
 * left out.
 */
export const PerformanceSection: React.FC<{
  allDrivers: Driver[];
  allConstructors: Constructor[];
  selectionYield: { drivers: Record<string, SelectionYield>; teams: Record<string, SelectionYield> };
}> = ({ allDrivers, allConstructors, selectionYield }) => {
  const [kind, setKind] = useState<Kind>('drivers');
  const [sort, setSort] = useState<SortKey>('average');

  const rows = useMemo(() => {
    const picked = (id: string) => Boolean(selectionYield[kind][id]);
    const all: Row[] = kind === 'drivers'
      ? listedEntities(allDrivers, picked).map(d => ({
          id: d.id, name: d.name, team: allConstructors.find(c => c.id === d.constructorId)?.name,
          color: teamColor(d.constructorId, allConstructors), y: selectionYield.drivers[d.id],
        }))
      : listedEntities(allConstructors, picked).map(c => ({ id: c.id, name: c.name, color: teamColor(c.id, allConstructors), y: selectionYield.teams[c.id] }));
    const ranked = all.filter(r => r.y)
      .sort((a, b) => b.y![sort] - a.y![sort] || b.y!.points - a.y!.points || a.name.localeCompare(b.name))
      .map((r, i) => ({ ...r, rank: i + 1 }));
    const unpicked = all.filter(r => !r.y).sort((a, b) => a.name.localeCompare(b.name));
    return [...ranked, ...unpicked];
  }, [kind, sort, allDrivers, allConstructors, selectionYield]);

  const columns: Column<Row>[] = [
    { key: 'rank', header: '#', numeric: true, width: '3rem', render: r => r.rank ?? '' },
    {
      key: 'name', header: kind === 'drivers' ? 'Driver' : 'Team',
      render: r => (
        <span className="flex items-center gap-2.5 min-w-0">
          <span aria-hidden="true" className="h-4 w-1 shrink-0 rounded-full" style={{ backgroundColor: r.color }} />
          <span className={`truncate font-bold ${r.y ? 'text-pure-white' : 'text-highlight-silver'}`}>{r.name}</span>
          {r.team && <span className="hidden truncate text-[10px] uppercase tracking-wider text-highlight-silver sm:inline">{r.team}</span>}
        </span>
      ),
    },
    { key: 'picks', header: 'Picks', numeric: true, align: 'right', render: r => r.y ? r.y.picks : '—' },
    { key: 'points', header: 'Total', numeric: true, align: 'right', render: r => r.y ? r.y.points : '—' },
    {
      key: 'average', header: 'Avg / pick', numeric: true, align: 'right',
      render: r => r.y ? <span className="font-bold text-pure-white">{r.y.average.toFixed(1)}</span> : '—',
    },
  ];

  return (
    <section>
      <SectionHeader
        title="Performance"
        subtitle="Points each pick earned you, averaged per selection"
        icon={LeaderboardIcon}
      />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<Kind> segments={KINDS} value={kind} onChange={setKind} size="sm" />
        <SegmentedControl<SortKey> segments={SORTS} value={sort} onChange={setSort} size="sm" />
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={r => r.id}
        emptyTitle="Nothing to show yet"
      />
      <p className="mt-2 text-[11px] text-highlight-silver">
        Counts scored races only. A pick's points are its slot's GP, Sprint, Qualifying and Sprint Quali points; Fastest Lap and penalties are not included.
      </p>
    </section>
  );
};
