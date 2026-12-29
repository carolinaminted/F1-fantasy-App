import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as subject from './resultsForm.ts';
import type { Event, EventResult } from '../types.ts';

const event = (hasSprint: boolean) => ({ id: 'e1', hasSprint }) as Event;

test('a race with nothing stored starts with every slot empty', () => {
  assert.deepEqual(subject.resultsForForm(event(false), undefined), {
    grandPrixFinish: Array(10).fill(null), gpQualifying: Array(3).fill(null), fastestLap: null, p22Driver: null,
  });
  assert.equal(subject.resultsForForm(event(true), undefined).sprintFinish?.length, 8);
  assert.equal(subject.resultsForForm(event(true), undefined).sprintQualifying?.length, 3);
});

test('a race saved before it became a sprint weekend still gets its sprint slots', () => {
  const stored: EventResult = { grandPrixFinish: ['ver'], gpQualifying: ['ver'], fastestLap: 'ver', p22Driver: null };
  const form = subject.resultsForForm(event(true), stored);
  assert.deepEqual(form.sprintFinish, Array(8).fill(null));
  assert.deepEqual(form.sprintQualifying, Array(3).fill(null));
  assert.deepEqual(form.grandPrixFinish, ['ver']);
});

test('stored results are shown as stored', () => {
  const stored: EventResult = { grandPrixFinish: ['ver'], gpQualifying: [], sprintFinish: ['nor'], sprintQualifying: ['nor'], fastestLap: null, p22Driver: 'bot' };
  assert.deepEqual(subject.resultsForForm(event(true), stored), stored);
});
