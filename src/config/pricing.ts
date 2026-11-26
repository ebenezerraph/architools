export const PRICE_OPTIONS = ['Free', 'Freemium', 'Paid'] as const;

export type PriceOption = (typeof PRICE_OPTIONS)[number];
