import React, { useState } from 'react';
import type { User } from '../../types.ts';
import { Tile, SectionHeader } from '../ui/index.ts';
import { EditProfileForm } from './EditProfileForm.tsx';
import { usePasswordReset } from './usePasswordReset.ts';

/**
 * The Profile tab's details: read-only until Edit turns the same card into the form. Reset password sits
 * beside Edit in the header row, where the old Manage Account dropdown's only other action used to live.
 * `onPayDues` is set only while dues are unpaid.
 */
export const ProfileDetails: React.FC<{ user: User; onPayDues?: () => void }> = ({ user, onPayDues }) => {
  const [editing, setEditing] = useState(false);
  const { reset, isResetting, cooldown } = usePasswordReset(user.email);
  // Two per row from sm up, filled across: display name beside email, then first name beside last name.
  const rows: [string, string | undefined][] = [
    ['Display name', user.displayName],
    ['Email', user.email],
    ['First name', user.firstName],
    ['Last name', user.lastName],
  ];

  return (
    <section>
      <SectionHeader
        title="Details"
        subtitle={editing ? 'Email cannot be changed' : 'Your name as the league sees it'}
        action={!editing && (
          <div className="flex items-center gap-2">
            <button
              onClick={reset}
              disabled={isResetting || cooldown}
              className={`glass-pill glass-interactive rounded-full px-4 py-1.5 text-xs font-bold whitespace-nowrap ${cooldown ? 'text-tone-success' : 'text-highlight-silver hover:text-pure-white'}`}
            >
              {isResetting ? 'Sending…' : cooldown ? '✓ Link sent' : 'Reset password'}
            </button>
            <button
              onClick={() => setEditing(true)}
              className="glass-pill glass-interactive rounded-full px-4 py-1.5 text-xs font-bold text-pure-white"
            >
              Edit
            </button>
          </div>
        )}
      />
      {/* The page's top tile now the identity tile is gone, so it bends (rollout spec, section 3). */}
      <Tile lens padding="lg">
        {editing ? (
          <EditProfileForm user={user} onDone={() => setEditing(false)} />
        ) : (
          <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
            {rows.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-[10px] font-bold uppercase tracking-wider text-highlight-silver">{label}</dt>
                <dd className="mt-1 break-words text-base font-bold text-pure-white">{value || '—'}</dd>
              </div>
            ))}
            {onPayDues && (
              <div className="sm:col-span-2">
                <dt className="text-[10px] font-bold uppercase tracking-wider text-highlight-silver">Dues</dt>
                <dd className="mt-1">
                  <button
                    onClick={onPayDues}
                    className="rounded-full border border-primary-red/50 bg-primary-red/15 px-4 py-1.5 text-[11px] font-black uppercase tracking-wider text-tone-danger transition-colors hover:bg-primary-red hover:text-on-primary"
                  >
                    Dues: Unpaid
                  </button>
                </dd>
              </div>
            )}
          </dl>
        )}
      </Tile>
    </section>
  );
};
