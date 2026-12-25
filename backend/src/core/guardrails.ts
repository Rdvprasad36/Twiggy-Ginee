import {
  Diet,
  DishRow,
  GuardrailFailure,
  HIGH_VALUE_THRESHOLD_INR,
  CartRestrictions,
} from "./types";

/**
 * Diet strictness ranking: higher number = stricter diet.
 *   nonveg (0) < eggetarian (1) < veg (2) < jain (3)
 * Chat can ONLY tighten restrictions, never loosen the profile.
 */
const DIET_RANK: Record<Diet, number> = {
  nonveg: 0,
  eggetarian: 1,
  veg: 2,
  jain: 3,
};

export function normalizeAllergen(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, "_");
}

export function normalizeAllergens(list: string[] | null | undefined): string[] {
  if (!list || list.length === 0) return [];
  return Array.from(new Set(list.map(normalizeAllergen).filter(Boolean)));
}

/**
 * Returns the stricter of two diets. Never loosens.
 */
export function tightenDiet(profileDiet: Diet, overrideDiet?: Diet | null): Diet {
  if (!overrideDiet) return profileDiet;
  return DIET_RANK[overrideDiet] > DIET_RANK[profileDiet] ? overrideDiet : profileDiet;
}

/**
 * Returns the stricter (lower) of two budgets.
 */
export function tightenBudget(
  existingLimit: number | null | undefined,
  requestedLimit?: number | null
): number | null {
  if (requestedLimit == null || requestedLimit <= 0) return existingLimit ?? null;
  if (existingLimit == null || existingLimit <= 0) return Math.floor(requestedLimit);
  return Math.min(existingLimit, Math.floor(requestedLimit));
}

export function mergeEffectiveRestrictions(
  profileDiet: Diet,
  profileAllergens: string[],
  cartRestrictions: CartRestrictions,
  callOverrides?: {
    diet?: Diet | null;
    allergens?: string[] | null;
    budget?: number | null;
  }
): {
  diet: Diet;
  allergens: string[];
  budgetLimit: number | null;
} {
  const afterCart = tightenDiet(profileDiet, cartRestrictions.diet_override);
  const diet = tightenDiet(afterCart, callOverrides?.diet);

  const allergens = normalizeAllergens([
    ...profileAllergens,
    ...cartRestrictions.extra_allergens,
    ...(callOverrides?.allergens ?? []),
  ]);

  const budgetAfterCart = cartRestrictions.budget_limit;
  const budgetLimit = tightenBudget(budgetAfterCart, callOverrides?.budget);

  return { diet, allergens, budgetLimit };
}

/**
 * Diet rules:
 * - jain: veg_type === 'veg' AND jain_friendly === true
 * - veg: veg_type === 'veg'
 * - eggetarian: veg_type === 'veg' OR veg_type === 'egg'
 * - nonveg: all
 */
export function isDishAllowedForDiet(dish: Pick<DishRow, "veg_type" | "jain_friendly">, diet: Diet): boolean {
  switch (diet) {
    case "jain":
      return dish.veg_type === "veg" && dish.jain_friendly === true;
    case "veg":
      return dish.veg_type === "veg";
    case "eggetarian":
      return dish.veg_type === "veg" || dish.veg_type === "egg";
    case "nonveg":
      return true;
  }
}

export function findAllergenConflicts(
  dishAllergens: string[],
  blockedAllergens: string[]
): string[] {
  if (blockedAllergens.length === 0 || dishAllergens.length === 0) return [];
  const blocked = new Set(normalizeAllergens(blockedAllergens));
  return normalizeAllergens(dishAllergens).filter((a) => blocked.has(a));
}

export function checkDishGuardrails(
  dish: Pick<DishRow, "id" | "name" | "veg_type" | "jain_friendly" | "allergens">,
  diet: Diet,
  blockedAllergens: string[]
): GuardrailFailure | null {
  if (!isDishAllowedForDiet(dish, diet)) {
    const label =
      diet === "jain"
        ? "Jain (veg and jain-friendly)"
        : diet === "veg"
          ? "vegetarian"
          : diet === "eggetarian"
            ? "eggetarian"
            : diet;
    return {
      code: "DIET_VIOLATION",
      dish_id: dish.id,
      dish_name: dish.name,
      message: `${dish.name} (${dish.veg_type}${dish.jain_friendly ? ", jain-friendly" : ""}) does not match your ${label} diet.`,
    };
  }

  const conflicts = findAllergenConflicts(dish.allergens, blockedAllergens);
  if (conflicts.length > 0) {
    return {
      code: "ALLERGEN_VIOLATION",
      dish_id: dish.id,
      dish_name: dish.name,
      conflicts,
      message: `${dish.name} contains allergen(s): ${conflicts.join(", ")}. Blocked for your safety.`,
    };
  }

  return null;
}

export function isDishSafe(
  dish: Pick<DishRow, "id" | "name" | "veg_type" | "jain_friendly" | "allergens">,
  diet: Diet,
  blockedAllergens: string[]
): boolean {
  return checkDishGuardrails(dish, diet, blockedAllergens) === null;
}

export function checkCartTotalGuardrails(
  total: number,
  options: {
    requestBudgetLimit: number | null;
    profileBudget: number | null;
    highValueConfirmed?: boolean;
  }
): {
  error: GuardrailFailure | null;
  warnings: string[];
  requiresHighValueAck: boolean;
} {
  const warnings: string[] = [];

  if (options.requestBudgetLimit != null && total > options.requestBudgetLimit) {
    return {
      error: {
        code: "BUDGET_EXCEEDED",
        message: `Cart total Rs ${total} exceeds the requested budget limit of Rs ${options.requestBudgetLimit}.`,
      },
      warnings,
      requiresHighValueAck: total > HIGH_VALUE_THRESHOLD_INR,
    };
  }

  if (options.profileBudget != null && total > options.profileBudget) {
    warnings.push(
      `Cart total Rs ${total} is above your default profile budget of Rs ${options.profileBudget}.`
    );
  }

  const requiresHighValueAck = total > HIGH_VALUE_THRESHOLD_INR;
  if (requiresHighValueAck && !options.highValueConfirmed) {
    warnings.push(
      `High-value order: total Rs ${total} is above Rs ${HIGH_VALUE_THRESHOLD_INR}. Second confirmation required.`
    );
  }

  return { error: null, warnings, requiresHighValueAck };
}

/**
 * Explicitly strip untrusted fields (like restaurant description) from any object before output.
 */
export function stripDescription<T extends Record<string, unknown>>(
  row: T
): Omit<T, "description"> {
  const { description: _omit, ...rest } = row;
  return rest;
}
