import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  RESOURCE_SCOPES,
  resourceKeys,
  resourceScopes,
  scopeForResourceKey,
  type ResourceKey,
} from '@/lib/resource-keys';

const SAMPLE_KEYS: ResourceKey[] = [
  resourceKeys.goals,
  resourceKeys.goal('goal-1'),
  resourceKeys.tasks,
  resourceKeys.habits,
  resourceKeys.habit('habit-1'),
  resourceKeys.habitEntries('habit-1'),
  resourceKeys.habitEntriesBulk('2026-12-01', ['habit-2', 'habit-1']),
  resourceKeys.habitEntriesBulk(undefined, []),
  resourceKeys.routines,
  resourceKeys.routine('routine-1'),
  resourceKeys.activities,
  resourceKeys.activityFeed('task_completed'),
];

afterEach(() => vi.restoreAllMocks());

describe('typed resource keys', () => {
  it('maps every supported resource key to a concrete scope', () => {
    for (const key of SAMPLE_KEYS) {
      const scope = scopeForResourceKey(key);
      expect(scope).not.toBe('global');
      expect(RESOURCE_SCOPES).toContain(scope);
    }
  });

  it('has at least one resource key for every supported scope', () => {
    for (const scope of RESOURCE_SCOPES) {
      expect(SAMPLE_KEYS.some((key) => scopeForResourceKey(key) === scope)).toBe(true);
    }
  });

  it('maps each key family to the exact expected scope', () => {
    expect(scopeForResourceKey(resourceKeys.goals)).toBe(resourceScopes.goals);
    expect(scopeForResourceKey(resourceKeys.goal('goal-1'))).toBe(resourceScopes.goals);
    expect(scopeForResourceKey(resourceKeys.tasks)).toBe(resourceScopes.tasks);
    expect(scopeForResourceKey(resourceKeys.habits)).toBe(resourceScopes.habits);
    expect(scopeForResourceKey(resourceKeys.habit('habit-1'))).toBe(resourceScopes.habits);
    expect(scopeForResourceKey(resourceKeys.habitEntries('habit-1'))).toBe(resourceScopes.habits);
    expect(
      scopeForResourceKey(resourceKeys.habitEntriesBulk('2026-12-01', ['habit-1'])),
    ).toBe(resourceScopes.habits);
    expect(scopeForResourceKey(resourceKeys.routines)).toBe(resourceScopes.routines);
    expect(scopeForResourceKey(resourceKeys.routine('routine-1'))).toBe(resourceScopes.routines);
    expect(scopeForResourceKey(resourceKeys.activities)).toBe(resourceScopes.activity);
    expect(scopeForResourceKey(resourceKeys.activityFeed('goal_created'))).toBe(
      resourceScopes.activity,
    );
  });

  it('builds order-independent keys for batched habit entries', () => {
    expect(resourceKeys.habitEntriesBulk(undefined, ['habit-b', 'habit-a'])).toBe(
      resourceKeys.habitEntriesBulk(undefined, ['habit-a', 'habit-b']),
    );
  });

  it('falls back to the global scope for unknown keys and warns once per key', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(scopeForResourceKey('legacy:unknown-widget')).toBe('global');
    expect(scopeForResourceKey('legacy:unknown-widget')).toBe('global');

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('legacy:unknown-widget'),
    );
  });

  it('rejects unknown keys at compile time', () => {
    // @ts-expect-error — arbitrary strings are not part of the ResourceKey union.
    const invalid: ResourceKey = 'legacy:unknown-widget';
    expect(invalid).toBe('legacy:unknown-widget');
  });
});
