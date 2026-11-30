export interface ServerHealthStatus {
  checked: boolean;
  online: boolean;
  builtinConfigured: boolean;
}

export const INITIAL_SERVER_HEALTH: ServerHealthStatus = {
  checked: false,
  online: true,
  builtinConfigured: true,
};

export async function checkServerHealth(): Promise<ServerHealthStatus> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch('/api/health', {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) {
      return { checked: true, online: false, builtinConfigured: false };
    }
    const data = (await res.json()) as { ok?: boolean; configured?: boolean };
    if (data && data.ok === true) {
      return {
        checked: true,
        online: true,
        builtinConfigured: Boolean(data.configured),
      };
    }
    return { checked: true, online: false, builtinConfigured: false };
  } catch {
    return { checked: true, online: false, builtinConfigured: false };
  } finally {
    window.clearTimeout(timer);
  }
}
