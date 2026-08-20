import { z } from 'zod'
import { fetchJson } from './http'

const PromiseSchema = z.object({
  order: z.string(),
  revision: z.number(),
  state: z.string(),
  windowStart: z.string(),
  windowEnd: z.string(),
  deliveredAt: z.string().optional(),
})

const PromisesPayloadSchema = z.object({
  source: z.string().optional(),
  note: z.string().optional(),
  promises: z.array(PromiseSchema),
})

export type PromiseRecord = z.infer<typeof PromiseSchema>

export async function getPromises(): Promise<PromiseRecord[]> {
  const raw = await fetchJson<unknown>('promises')
  return PromisesPayloadSchema.parse(raw).promises
}

/** The promise for an order, used by the reconcile step. */
export function promiseForOrder(
  promises: PromiseRecord[],
  order: string,
): PromiseRecord | undefined {
  return promises
    .filter((promise) => promise.order === order)
    .sort((a, b) => b.revision - a.revision)[0]
}
