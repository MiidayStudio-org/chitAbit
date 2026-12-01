/**
 * Resumable Chunked / Multipart File Uploader
 * Supports up to 2 GB (or 4 GB with Pro Storage Tier enabled).
 */

export interface ChunkedUploadProgress {
  uploadId: string;
  uploadedBytes: number;
  totalBytes: number;
  percent: number;
}

export interface ChunkedUploadResult {
  url: string;
  name: string;
  size: number;
  type: 'image' | 'file';
}

export const STANDARD_MAX_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB
export const PRO_MAX_BYTES = 4 * 1024 * 1024 * 1024; // 4 GB

export async function uploadFileChunked(
  file: File,
  proTier: boolean,
  onProgress: (progress: ChunkedUploadProgress) => void,
  signal?: AbortSignal
): Promise<ChunkedUploadResult> {
  const maxAllowed = proTier ? PRO_MAX_BYTES : STANDARD_MAX_BYTES;
  if (file.size > maxAllowed) {
    throw new Error(`File exceeds ${proTier ? '4 GB' : '2 GB'} limit`);
  }

  // Small files (< 5 MB) can still use standard single-request upload for instant speed
  if (file.size <= 5 * 1024 * 1024) {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch('/api/upload', {
      method: 'POST',
      body: formData,
      signal,
    });
    const data = (await res.json()) as {
      url?: string;
      name?: string;
      size?: number;
      type?: 'image' | 'file';
      error?: string;
    };
    if (!res.ok || !data.url) {
      throw new Error(data.error || 'Upload failed');
    }
    onProgress({
      uploadId: 'direct',
      uploadedBytes: file.size,
      totalBytes: file.size,
      percent: 100,
    });
    return {
      url: data.url,
      name: data.name || file.name,
      size: data.size || file.size,
      type: data.type || (file.type.startsWith('image/') ? 'image' : 'file'),
    };
  }

  // 1. Initialize chunked upload session
  const initRes = await fetch('/api/platform/uploads/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename: file.name,
      mimeType: file.type || 'application/octet-stream',
      totalSize: file.size,
      proTier,
    }),
    signal,
  });

  const initData = (await initRes.json()) as {
    uploadId?: string;
    chunkSize?: number;
    totalChunks?: number;
    error?: string;
  };
  if (!initRes.ok || !initData.uploadId || !initData.chunkSize || !initData.totalChunks) {
    throw new Error(initData.error || 'Failed to initialize chunked upload');
  }

  const { uploadId, chunkSize, totalChunks } = initData;

  // 2. Upload chunks sequentially (resumable per chunk index)
  for (let i = 0; i < totalChunks; i++) {
    if (signal?.aborted) {
      throw new DOMException('Upload aborted', 'AbortError');
    }
    const start = i * chunkSize;
    const end = Math.min(file.size, start + chunkSize);
    const chunkBlob = file.slice(start, end);

    const chunkRes = await fetch(`/api/platform/uploads/${uploadId}/${i}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: chunkBlob,
      signal,
    });
    if (!chunkRes.ok) {
      throw new Error(`Chunk ${i + 1}/${totalChunks} failed`);
    }

    onProgress({
      uploadId,
      uploadedBytes: end,
      totalBytes: file.size,
      percent: Math.round((end / file.size) * 100),
    });
  }

  // 3. Assemble file on server
  const completeRes = await fetch(`/api/platform/uploads/${uploadId}/complete`, {
    method: 'POST',
    signal,
  });
  const completeData = (await completeRes.json()) as ChunkedUploadResult & { error?: string };
  if (!completeRes.ok || !completeData.url) {
    throw new Error(completeData.error || 'Failed to finalize upload');
  }

  return completeData;
}
