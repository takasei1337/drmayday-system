// Track the lifetime of each request, including aborts and retries.
const listeners = new Set();
let pending = 0;
function change(delta) {
  pending += delta;
  for (const listener of listeners) listener();
}
export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const isBusy = () => pending > 0;
export async function trackRequest(request) {
  change(1);
  try {
    return await request();
  } finally {
    change(-1);
  }
}
