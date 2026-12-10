import * as migration_20261121_000020_initial from './20261121_000020_initial';

import * as migration_20261121_010000_search_index from './20261121_010000_search_index';
import * as migration_20261130_230000_excerpts from './20261130_230000_excerpts';
import * as migration_20261201_010000_playlists from './20261201_010000_playlists';
import * as migration_20261201_030000_product_groups from './20261201_030000_product_groups';
import * as migration_20261201_040000_livetv_guests from './20261201_040000_livetv_guests';
import * as migration_20261201_043000_press_logos from './20261201_043000_press_logos';
import * as migration_20261201_070000_expert_cards from './20261201_070000_expert_cards';
import * as migration_20261201_080000_post_body_search from './20261201_080000_post_body_search';
import * as migration_20261201_090000_blogger_profiles from './20261201_090000_blogger_profiles';
import * as migration_20261201_130000_search_text from './20261201_130000_search_text';
import * as migration_20261201_173000_setup_code_field from './20261201_173000_setup_code_field';
import * as migration_20261202_050000_stats from './20261202_050000_stats';
import * as migration_20261202_060000_members from './20261202_060000_members';
import * as migration_20261202_080000_billing from './20261202_080000_billing';
import * as migration_20261202_090000_video_jobs from './20261202_090000_video_jobs';
import * as migration_20261202_100000_ai_usage from './20261202_100000_ai_usage';
import * as migration_20261210_120000_media_alt_optional from './20261210_120000_media_alt_optional';
import * as migration_20261210_150000_post_import_report from './20261210_150000_post_import_report';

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
  {
    up: migration_20261130_230000_excerpts.up,
    down: migration_20261130_230000_excerpts.down,
    name: '20261130_230000_excerpts',
  },
  {
    up: migration_20261201_010000_playlists.up,
    down: migration_20261201_010000_playlists.down,
    name: '20261201_010000_playlists',
  },
  {
    up: migration_20261201_030000_product_groups.up,
    down: migration_20261201_030000_product_groups.down,
    name: '20261201_030000_product_groups',
  },
  {
    up: migration_20261201_040000_livetv_guests.up,
    down: migration_20261201_040000_livetv_guests.down,
    name: '20261201_040000_livetv_guests',
  },
  {
    up: migration_20261201_043000_press_logos.up,
    down: migration_20261201_043000_press_logos.down,
    name: '20261201_043000_press_logos',
  },
  {
    up: migration_20261201_070000_expert_cards.up,
    down: migration_20261201_070000_expert_cards.down,
    name: '20261201_070000_expert_cards',
  },
  {
    up: migration_20261201_080000_post_body_search.up,
    down: migration_20261201_080000_post_body_search.down,
    name: '20261201_080000_post_body_search',
  },
  {
    up: migration_20261201_090000_blogger_profiles.up,
    down: migration_20261201_090000_blogger_profiles.down,
    name: '20261201_090000_blogger_profiles',
  },
  {
    up: migration_20261201_130000_search_text.up,
    down: migration_20261201_130000_search_text.down,
    name: '20261201_130000_search_text',
  },
  {
    up: migration_20261201_173000_setup_code_field.up,
    down: migration_20261201_173000_setup_code_field.down,
    name: '20261201_173000_setup_code_field',
  },
  {
    up: migration_20261202_050000_stats.up,
    down: migration_20261202_050000_stats.down,
    name: '20261202_050000_stats',
  },
  {
    up: migration_20261202_060000_members.up,
    down: migration_20261202_060000_members.down,
    name: '20261202_060000_members',
  },
  {
    up: migration_20261202_080000_billing.up,
    down: migration_20261202_080000_billing.down,
    name: '20261202_080000_billing',
  },
  {
    up: migration_20261202_090000_video_jobs.up,
    down: migration_20261202_090000_video_jobs.down,
    name: '20261202_090000_video_jobs',
  },
  {
    up: migration_20261202_100000_ai_usage.up,
    down: migration_20261202_100000_ai_usage.down,
    name: '20261202_100000_ai_usage',
  },
  {
    up: migration_20261210_120000_media_alt_optional.up,
    down: migration_20261210_120000_media_alt_optional.down,
    name: '20261210_120000_media_alt_optional',
  },
  {
    up: migration_20261210_150000_post_import_report.up,
    down: migration_20261210_150000_post_import_report.down,
    name: '20261210_150000_post_import_report',
  },
];
