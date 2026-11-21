import * as migration_20261121_000020_initial from './20261121_000020_initial';

import * as migration_20261121_010000_search_index from './20261121_010000_search_index';

export const migrations = [
  {
    up: migration_20261121_000020_initial.up,
    down: migration_20261121_000020_initial.down,
    name: '20261121_000020_initial'
  },
  {
    up: migration_20261121_010000_search_index.up,
    down: migration_20261121_010000_search_index.down,
    name: '20261121_010000_search_index',
  },
];
