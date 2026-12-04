/** Picks Supabase when the project URL and service role key are both set. */
import { config } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { MemoryStore } from './memoryStore.js';
import { SupabaseStore } from './supabaseStore.js';

export async function openStore() {
  const { url, serviceRoleKey } = config.supabase;
  const httpsUrl = url?.startsWith('https://') ? url : null;
  if (httpsUrl && serviceRoleKey) {
    const store = new SupabaseStore({ url: httpsUrl, serviceRoleKey });
    await store.ready();
    return store;
  }
  if (url || serviceRoleKey) {
    logger.warn('Supabase is incomplete, so leads stay in memory until restart', {
      httpsUrl: Boolean(httpsUrl),
      serviceRoleKey: Boolean(serviceRoleKey),
    });
  }
  const memory = new MemoryStore();
  memory.kind = 'memory';
  return memory;
}
