import { api } from './api';

/**
 * Saves a file the server makes, such as a PDF. The shared client reads answers as text, so this asks for the bytes itself.
 * `renewPath` is any small request of the same page: it makes the client renew an expired session before the second try.
 */
export async function downloadFile(path: string, fileName: string, renewPath: string): Promise<void> {
  const ask = () => fetch(`${api.baseUrl}${path}`, { credentials: 'include' });
  let response = await ask();
  if (response.status === 401) {
    await api.get(renewPath);
    response = await ask();
  }
  if (!response.ok) {
    const problem = await response.json().catch(() => null) as { message?: string } | null;
    throw new Error(problem?.message || 'The file could not be downloaded. Please try again.');
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
