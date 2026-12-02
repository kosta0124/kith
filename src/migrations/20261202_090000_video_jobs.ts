import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/** One row per video whose file was uploaded through the admin: where the upload, transcoding and transcript stand. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql.raw(`CREATE TABLE IF NOT EXISTS kith_video_jobs (video_doc_id integer PRIMARY KEY REFERENCES videos(id) ON DELETE CASCADE, video_id varchar NOT NULL, upload_key varchar NOT NULL, status varchar NOT NULL DEFAULT 'uploading', media_job varchar, transcribe_job varchar, transcode_done boolean NOT NULL DEFAULT false, transcript_done boolean NOT NULL DEFAULT false, percent integer, note varchar, suggested jsonb, created_at timestamp with time zone NOT NULL DEFAULT now(), updated_at timestamp with time zone NOT NULL DEFAULT now());`))
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql.raw(`DROP TABLE IF EXISTS kith_video_jobs`))
}
