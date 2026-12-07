import Stripe from "stripe";

/**
 * Lazily-constructed Stripe client.
 *
 * Constructing `new Stripe()` at module load means merely *importing* this file
 * requires STRIPE_SECRET_KEY — which breaks `next build` (and Vercel), where the
 * route modules are evaluated during "collecting page data" without runtime
 * secrets. Deferring construction to first use keeps the build secret-free while
 * preserving every existing `stripe.customers.create(...)` call site via a Proxy.
 */
let instance: Stripe | null = null;

function getStripe(): Stripe {
  if (!instance) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) {
      throw new Error(
        "STRIPE_SECRET_KEY is not set — required to call the Stripe API.",
      );
    }
    instance = new Stripe(key, {
      apiVersion: "2026-02-25.clover",
      typescript: true,
    });
  }
  return instance;
}

export const stripe = new Proxy({} as Stripe, {
  get(_target, prop) {
    const client = getStripe();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
