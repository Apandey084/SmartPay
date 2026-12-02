import prisma from "@/lib/prisma";

export { prisma };

/**
 * Executes a database operation with automatic retry on transient MongoDB network/timeout errors.
 */
export async function withDbRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err;
      const msg = String(err?.message || "");
      const isTransient =
        msg.includes("Server selection timed out") ||
        msg.includes("ECONNRESET") ||
        msg.includes("ETIMEDOUT") ||
        err?.code === "P1001" ||
        err?.code === "P1008";

      if (!isTransient || attempt === retries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
    }
  }
  throw lastError;
}

export default prisma;
