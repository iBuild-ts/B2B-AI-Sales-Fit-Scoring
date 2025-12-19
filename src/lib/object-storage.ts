import { S3Client, DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

type StorageConfig = {
  bucket: string;
  region?: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
};

function readConfig(): StorageConfig | null {
  const bucket = process.env.UPLOADS_BUCKET;
  if (!bucket) return null;
  return {
    bucket,
    region: process.env.UPLOADS_REGION,
    endpoint: process.env.UPLOADS_ENDPOINT,
    accessKeyId: process.env.UPLOADS_ACCESS_KEY_ID,
    secretAccessKey: process.env.UPLOADS_SECRET_ACCESS_KEY,
  };
}

function createClient(cfg: StorageConfig) {
  return new S3Client({
    region: cfg.region || "auto",
    endpoint: cfg.endpoint,
    forcePathStyle: Boolean(cfg.endpoint),
    credentials:
      cfg.accessKeyId && cfg.secretAccessKey
        ? {
            accessKeyId: cfg.accessKeyId,
            secretAccessKey: cfg.secretAccessKey,
          }
        : undefined,
  });
}

export function objectStorageEnabled() {
  return Boolean(readConfig());
}

export async function putObject(args: {
  key: string;
  body: Buffer;
  contentType: string;
}) {
  const cfg = readConfig();
  if (!cfg) throw new Error("Object storage not configured");
  const client = createClient(cfg);
  await client.send(
    new PutObjectCommand({
      Bucket: cfg.bucket,
      Key: args.key,
      Body: args.body,
      ContentType: args.contentType,
    }),
  );
}

export async function deleteObject(args: { key: string }) {
  const cfg = readConfig();
  if (!cfg) throw new Error("Object storage not configured");
  const client = createClient(cfg);
  await client.send(
    new DeleteObjectCommand({
      Bucket: cfg.bucket,
      Key: args.key,
    }),
  );
}

export async function getSignedDownloadUrl(args: { key: string }) {
  const cfg = readConfig();
  if (!cfg) throw new Error("Object storage not configured");
  const client = createClient(cfg);
  const cmd = new GetObjectCommand({
    Bucket: cfg.bucket,
    Key: args.key,
  });
  return getSignedUrl(client, cmd, { expiresIn: 60 });
}
