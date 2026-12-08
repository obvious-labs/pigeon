/**
 * Data access barrel. The core layer imports from here, never from the
 * tables directly (edges → core → db; these functions are the db-facing
 * surface core composes).
 */
export * from './inbox';
export * from './types';
