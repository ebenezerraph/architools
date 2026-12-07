// Keep in sync with the `price` select values in `.pages.yml` (including order).
// Adding a new price option (e.g. "Free Trial") requires updating both places.
export const PRICE_OPTIONS = ['Free', 'Paid', 'Freemium'] as const;

export type PriceOption = (typeof PRICE_OPTIONS)[number];
