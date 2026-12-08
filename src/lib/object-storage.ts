import { Storage } from "@google-cloud/storage";

const REPLIT_SIDECAR_ENDPOINT = "http://127.0.0.1:1106";

export const storageClient = new Storage({
  credentials: {
    audience: "replit",
    subject_token_type: "access_token",
    token_url: `${REPLIT_SIDECAR_ENDPOINT}/token`,
    type: "external_account",
    credential_source: {
      url: `${REPLIT_SIDECAR_ENDPOINT}/credential`,
      format: {
        type: "json",
        subject_token_field_name: "access_token",
      },
    },
    universe_domain: "googleapis.com",
  },
  projectId: "",
} as ConstructorParameters<typeof Storage>[0]);

function parseObjectPath(path: string): { bucketName: string; objectName: string } {
  if (!path.startsWith("/")) path = `/${path}`;
  const parts = path.split("/");
  if (parts.length < 3) throw new Error(`Caminho inválido: ${path}`);
  return { bucketName: parts[1], objectName: parts.slice(2).join("/") };
}

export async function createPresignedUploadUrl(): Promise<{ uploadUrl: string; objectKey: string; fileUrl: string }> {
  const privateDir = process.env.PRIVATE_OBJECT_DIR;
  if (!privateDir) throw new Error("PRIVATE_OBJECT_DIR não configurado.");

  const { randomUUID } = await import("crypto");
  const uuid = randomUUID();
  const fullPath = `${privateDir}/uploads/${uuid}`;
  const { bucketName, objectName } = parseObjectPath(fullPath);
  const objectKey = `/${bucketName}/${objectName}`;
  const fileUrl = `https://storage.googleapis.com/${bucketName}/${objectName}`;

  const response = await fetch(`${REPLIT_SIDECAR_ENDPOINT}/object-storage/signed-object-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      bucket_name: bucketName,
      object_name: objectName,
      method: "PUT",
      expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Falha ao gerar URL de upload: ${response.status} ${text}`);
  }

  const { signed_url } = await response.json();
  return { uploadUrl: signed_url, objectKey, fileUrl };
}

export async function createPresignedDownloadUrl(objectKey: string): Promise<string> {
  const { bucketName, objectName } = parseObjectPath(objectKey);

  const response = await fetch(`${REPLIT_SIDECAR_ENDPOINT}/object-storage/signed-object-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      bucket_name: bucketName,
      object_name: objectName,
      method: "GET",
      expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Falha ao gerar URL de download: ${response.status} ${text}`);
  }

  const { signed_url } = await response.json();
  return signed_url;
}

export async function uploadObjectBuffer(
  buffer: Buffer,
  mimeType: string,
): Promise<{ objectKey: string; fileUrl: string }> {
  const privateDir = process.env.PRIVATE_OBJECT_DIR;
  if (!privateDir) throw new Error("PRIVATE_OBJECT_DIR não configurado.");

  const { randomUUID } = await import("crypto");
  const uuid = randomUUID();
  const fullPath = `${privateDir}/uploads/${uuid}`;
  const { bucketName, objectName } = parseObjectPath(fullPath);
  const objectKey = `/${bucketName}/${objectName}`;
  const fileUrl = `https://storage.googleapis.com/${bucketName}/${objectName}`;

  const bucket = storageClient.bucket(bucketName);
  const file = bucket.file(objectName);
  await file.save(buffer, { contentType: mimeType, resumable: false });

  return { objectKey, fileUrl };
}

export async function deleteObject(objectKey: string): Promise<void> {
  const { bucketName, objectName } = parseObjectPath(objectKey);
  const bucket = storageClient.bucket(bucketName);
  const file = bucket.file(objectName);
  const [exists] = await file.exists();
  if (exists) {
    await file.delete();
  }
}
