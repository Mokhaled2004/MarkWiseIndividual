import crypto from "node:crypto";

function getB2Config() {
  const endpoint = (process.env.B2_INDIVIDUAL_ENDPOINT || "").trim().replace(/\/+$/, "");
  const region = (process.env.B2_INDIVIDUAL_REGION || "eu-central-003").trim();
  const bucket = (process.env.B2_INDIVIDUAL_BUCKET || "").trim();
  const keyId = (process.env.B2_INDIVIDUAL_KEY_ID || "").trim();
  const appKey = (process.env.B2_INDIVIDUAL_APP_KEY || "").trim();
  return { endpoint, region, bucket, keyId, appKey };
}

export function isIndividualB2Configured(): boolean {
  const { endpoint, bucket, keyId, appKey } = getB2Config();
  return Boolean(endpoint && bucket && keyId && appKey);
}

export function buildUserSubmissionKey(params: {
  userId: string;
  subjectCode: string;
  paperId: string;
  submissionId: string;
  filename?: string;
}): string {
  const safeUser = params.userId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const safeSubj = params.subjectCode.toUpperCase().replace(/[^A-Z0-9_-]/g, "_");
  const safePaper = params.paperId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const safeSub = params.submissionId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const fname = (params.filename || "submission.pdf").replace(/[^a-zA-Z0-9._-]/g, "_");
  return `users/${safeUser}/${safeSubj}/${safePaper}/${safeSub}/${fname}`;
}

export function buildApiClientKey(apiKeyId: string, jobId: string, filename = "submission.pdf"): string {
  const safeKey = apiKeyId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const safeJob = jobId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const fname = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  return `api_clients/${safeKey}/${safeJob}/${fname}`;
}

function signS3Request(params: {
  method: "GET" | "PUT" | "DELETE";
  objectKey: string;
  body?: Buffer;
  contentType?: string;
}): { url: string; headers: Record<string, string> } {
  const { endpoint, region, bucket, keyId, appKey } = getB2Config();
  if (!endpoint || !bucket || !keyId || !appKey) {
    throw new Error("B2_INDIVIDUAL_* environment variables are not configured.");
  }

  const parsed = new URL(endpoint);
  const host = parsed.host;
  const encodedKey = params.objectKey
    .replace(/^\/+/, "")
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  const canonicalUri = `/${encodeURIComponent(bucket)}/${encodedKey}`;
  const url = `${endpoint}${canonicalUri}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = crypto
    .createHash("sha256")
    .update(params.body ?? Buffer.alloc(0))
    .digest("hex");

  const canonicalHeaders =
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = [
    params.method,
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    crypto.createHash("sha256").update(canonicalRequest).digest("hex"),
  ].join("\n");

  const hmac = (k: Buffer | string, msg: string) =>
    crypto.createHmac("sha256", k).update(msg).digest();

  const kDate = hmac(`AWS4${appKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto
    .createHmac("sha256", kSigning)
    .update(stringToSign)
    .digest("hex");

  const headers: Record<string, string> = {
    Host: host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${keyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  if (params.contentType) {
    headers["Content-Type"] = params.contentType;
  }
  return { url, headers };
}

export async function putIndividualObject(
  objectKey: string,
  body: Buffer,
  contentType = "application/pdf"
): Promise<void> {
  const { url, headers } = signS3Request({
    method: "PUT",
    objectKey,
    body,
    contentType,
  });
  const res = await fetch(url, { method: "PUT", headers, body: new Uint8Array(body) });
  if (!res.ok) {
    throw new Error(`B2 upload failed (${res.status}): ${await res.text()}`);
  }
}

export async function getIndividualObject(objectKey: string): Promise<Buffer> {
  const { url, headers } = signS3Request({ method: "GET", objectKey });
  const res = await fetch(url, { method: "GET", headers });
  if (!res.ok) {
    throw new Error(`B2 download failed (${res.status})`);
  }
  return Buffer.from(await res.arrayBuffer());
}

export async function deleteIndividualObject(objectKey: string): Promise<void> {
  const { url, headers } = signS3Request({ method: "DELETE", objectKey });
  await fetch(url, { method: "DELETE", headers });
}
