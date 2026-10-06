import { json } from '../../market/server/http.ts';

export async function readJson(
  request: Request,
  maxBodyBytes = 4096,
): Promise<{ value?: unknown; error?: Response }> {
  if (
    request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json'
  )
    return { error: json({ error: '请使用 JSON 格式。' }, 415) };
  if (Number(request.headers.get('content-length')) > maxBodyBytes)
    return { error: json({ error: `请求不能超过 ${maxBodyBytes / 1024} KB。` }, 413) };
  const reader = request.body?.getReader();
  if (!reader) return { error: json({ error: '请求格式错误。' }, 400) };
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBodyBytes) {
        await reader.cancel();
        return { error: json({ error: `请求不能超过 ${maxBodyBytes / 1024} KB。` }, 413) };
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { value: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) };
  } catch {
    return { error: json({ error: '请求格式错误。' }, 400) };
  } finally {
    reader.releaseLock();
  }
}
