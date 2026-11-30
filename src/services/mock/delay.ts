/**
 * Small artificial delay so loading states are visible while the product runs
 * on mock data. Set MOCK_SERVICE_LATENCY=0 to disable during development.
 */
const configuredLatency = Number(process.env.MOCK_SERVICE_LATENCY ?? 120);
const latencyMs =
  Number.isFinite(configuredLatency) && configuredLatency >= 0
    ? configuredLatency
    : 120;

export async function simulateLatency(override?: number): Promise<void> {
  const duration = override ?? latencyMs;
  if (duration <= 0) return;

  await new Promise((resolve) => setTimeout(resolve, duration));
}
