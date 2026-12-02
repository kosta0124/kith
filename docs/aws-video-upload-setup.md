# AWS setup for video upload (and image upload)

This switches on two things in the admin: uploading a **video file** on a video's page (it is then converted to the
same set of files the existing videos have, and a transcript is written), and uploading **pictures**.

Everything is in the AWS account that owns the `kith` bucket. Put the values into Vercel
(Project → Settings → Environment Variables), not into chat. After adding them, redeploy.

## 1. A role for MediaConvert

IAM → Roles → Create role → trusted entity: AWS service → **MediaConvert**. Give it read and write access to the
`kith` bucket (the simplest is the policy below, attached to the role). Copy the role's ARN.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    { "Effect": "Allow", "Action": ["s3:GetObject", "s3:PutObject"], "Resource": "arn:aws:s3:::kith/*" },
    { "Effect": "Allow", "Action": ["s3:ListBucket"], "Resource": "arn:aws:s3:::kith" }
  ]
}
```

→ Vercel: `MEDIACONVERT_ROLE_ARN` = the role ARN

## 2. An access key for the site

IAM → Users → Create user (for example `kith-site`), no console access. Attach this policy, replacing
`ROLE_ARN_FROM_STEP_1`. Then create an access key for the user.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    { "Effect": "Allow", "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
      "Resource": ["arn:aws:s3:::kith/incoming/*", "arn:aws:s3:::kith/source/*", "arn:aws:s3:::kith/transcripts/*", "arn:aws:s3:::kith/uploads/*"] },
    { "Effect": "Allow", "Action": ["s3:ListBucket"], "Resource": "arn:aws:s3:::kith" },
    { "Effect": "Allow", "Action": ["mediaconvert:CreateJob", "mediaconvert:GetJob", "mediaconvert:DescribeEndpoints"], "Resource": "*" },
    { "Effect": "Allow", "Action": "iam:PassRole", "Resource": "ROLE_ARN_FROM_STEP_1" },
    { "Effect": "Allow", "Action": ["transcribe:StartTranscriptionJob", "transcribe:GetTranscriptionJob"], "Resource": "*" }
  ]
}
```

→ Vercel: `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_REGION` (the region shown on the `kith` bucket, for
example `us-west-1`), and `S3_BUCKET` = `kith` (this one switches on picture uploads; pictures go under `uploads/`).

## 3. Let the browser send files to the bucket

S3 → `kith` bucket → Permissions → Cross-origin resource sharing (CORS):

```json
[
  {
    "AllowedOrigins": ["https://kith-iota.vercel.app", "https://www.kidsinthehouse.com"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

## 4. Pictures must be readable through CloudFront

Uploaded pictures are stored in `kith/uploads/`. They need to be reachable the same way the videos are (through the
CloudFront address). Tell Claude once steps 1–3 are done; it will check a test upload and say if anything is missing.

## What happens to an uploaded video

- `incoming/{id}/…` the file you uploaded (can be deleted later; nothing on the site reads it)
- `source/{id}/index.m3u8` and `index_720p / _540p / _360p / _270p` (stream and MP4 files), `thumb_270p_0.jpg`
- `transcripts/{id}.json` the transcript from AWS Transcribe

Costs are AWS's usual per-minute prices for MediaConvert and Transcribe; nothing runs unless a video is uploaded.
This part has been tested with a stand-in for AWS only. The first real upload is the real test.
