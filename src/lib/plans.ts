// Plans and AI-marking limits. Prices are in RM and are starting guesses to test in the pilot.
export const PLANS = {
  free: { name: "Free", priceMonthly: 0, aiMonthlyLimit: 10, maxClasses: 1 },
  teacher: { name: "Teacher", priceMonthly: 25, aiMonthlyLimit: 60, maxClasses: 5 },
  school: { name: "School / panel", priceMonthly: 210, aiMonthlyLimit: 300, maxClasses: 40 },
} as const;
export type PlanId = keyof typeof PLANS;
