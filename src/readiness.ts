// Pure readiness logic: takes the checks as input, so it needs no database or Redis
// and is easy to unit test.
export type CheckResult = "ok" | "down";

export interface ReadinessReport {
  status: "ok" | "unavailable";
  checks: Record<string, CheckResult>;
}

export type Check = () => Promise<unknown>;

// A check that hangs must not hang the health endpoint, so each one gets a deadline.
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), ms);
  });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
}

export async function runChecks(checks: Record<string, Check>, timeoutMs = 2000): Promise<ReadinessReport> {
  const entries = await Promise.all(
    Object.entries(checks).map(async ([name, check]): Promise<[string, CheckResult]> => {
      try {
        await withTimeout(check(), timeoutMs);
        return [name, "ok"];
      } catch {
        return [name, "down"];
      }
    }),
  );
  const results = Object.fromEntries(entries);
  const allOk = Object.values(results).every((r) => r === "ok");
  return { status: allOk ? "ok" : "unavailable", checks: results };
}