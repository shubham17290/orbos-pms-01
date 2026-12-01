/**
 * Central resource-key contract for data loading and invalidation.
 *
 * Every async resource the app loads has a key here. The key is mapped to one
 * of the coarse invalidation scopes below, so a mutation can refetch only the
 * resources it affects. Add a new key family here (and a test) whenever a new
 * resource hook is introduced.
 */

export const resourceScopes = {
  goals: 'goals',
  tasks: 'tasks',
  habits: 'habits',
  routines: 'routines',
  activity: 'activity',
} as const;

export type ResourceScope = (typeof resourceScopes)[keyof typeof resourceScopes];

export const RESOURCE_SCOPES: readonly ResourceScope[] = Object.values(resourceScopes);

export type SingletonResourceKey =
  | 'goals'
  | 'tasks'
  | 'habits'
  | 'routines'
  | 'activities';

/**
 * The complete set of resource keys. Parameterised keys stay parameterised so
 * callers cannot invent an unregistered key without a TypeScript error.
 */
export type ResourceKey =
  | SingletonResourceKey
  | `goal:${string}`
  | `habit:${string}`
  | `habit-entries:${string}`
  | `habit-entries-bulk:${string}`
  | `routine:${string}`
  | `activities:${string}`;

/**
 * Builders for every supported key. Production code uses these instead of
 * scattering string literals; `ResourceKey` keeps the set exhaustive.
 */
export const resourceKeys = {
  goals: 'goals' as const,
  goal: (id: string): `goal:${string}` => `goal:${id}`,
  tasks: 'tasks' as const,
  habits: 'habits' as const,
  habit: (id: string): `habit:${string}` => `habit:${id}`,
  habitEntries: (habitId: string): `habit-entries:${string}` => `habit-entries:${habitId}`,
  /** Sorted ids make the key stable regardless of caller ordering. */
  habitEntriesBulk: (
    date: string | undefined,
    ids: readonly string[],
  ): `habit-entries-bulk:${string}` =>
    `habit-entries-bulk:${date ?? 'all'}:${[...ids].sort().join(',')}`,
  routines: 'routines' as const,
  routine: (id: string): `routine:${string}` => `routine:${id}`,
  activities: 'activities' as const,
  /** A filtered activity feed is its own key so a filter change resets page 1. */
  activityFeed: (filter: string): `activities:${string}` => `activities:${filter}`,
} as const;

const exactScopes: Readonly<Record<SingletonResourceKey, ResourceScope>> = {
  goals: resourceScopes.goals,
  tasks: resourceScopes.tasks,
  habits: resourceScopes.habits,
  routines: resourceScopes.routines,
  activities: resourceScopes.activity,
};

const prefixedScopes: ReadonlyArray<{ prefix: string; scope: ResourceScope }> = [
  { prefix: 'goal:', scope: resourceScopes.goals },
  // Longer habits prefixes first; `habit:` must not swallow `habit-entries`.
  { prefix: 'habit-entries-bulk:', scope: resourceScopes.habits },
  { prefix: 'habit-entries:', scope: resourceScopes.habits },
  { prefix: 'habit:', scope: resourceScopes.habits },
  { prefix: 'routine:', scope: resourceScopes.routines },
  { prefix: 'activities:', scope: resourceScopes.activity },
];

const warnedUnknownKeys = new Set<string>();

function warnUnknownResourceKey(key: string): void {
  // Development/test only: production falls back silently rather than writing
  // a warning on every render of an unknown legacy key.
  if (process.env.NODE_ENV === 'production' || warnedUnknownKeys.has(key)) return;
  warnedUnknownKeys.add(key);
  console.warn(
    `[orb-os] Unknown resource key "${key}". Falling back to global invalidation; ` +
      'add the key to frontend/lib/resource-keys.ts so it can be invalidated precisely.',
  );
}

/**
 * Typed callers get a concrete scope. The string overload preserves the old
 * behaviour for legacy/unregistered keys: they fall back to the global scope
 * (never to a different resource's scope) and log a one-time warning.
 */
export function scopeForResourceKey(key: ResourceKey): ResourceScope;
export function scopeForResourceKey(key: string): ResourceScope | 'global';
export function scopeForResourceKey(key: string): ResourceScope | 'global' {
  if (Object.prototype.hasOwnProperty.call(exactScopes, key)) {
    return exactScopes[key as SingletonResourceKey];
  }
  for (const { prefix, scope } of prefixedScopes) {
    if (key.startsWith(prefix)) return scope;
  }
  warnUnknownResourceKey(key);
  return 'global';
}
