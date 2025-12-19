export type Entitlements = {
  isPremium: boolean;
  maxScoreRunsPerDay: number;
  maxDocuments: number;
  maxUploadBytes: number;
};

export function computeEntitlements(stripeStatus: string | null | undefined): Entitlements {
  const isPremium = stripeStatus === "active" || stripeStatus === "trialing";

  return {
    isPremium,
    maxScoreRunsPerDay: isPremium ? 200 : 10,
    maxDocuments: isPremium ? 200 : 5,
    maxUploadBytes: isPremium ? 10 * 1024 * 1024 : 2 * 1024 * 1024,
  };
}
