/** Every game Patience can play, by id. */
import { freecell } from "./freecell.js";
import { klondike } from "./klondike.js";
import { spider } from "./spider.js";
import type { TableState, VariantId } from "./table.js";
import type { Variant } from "./variant.js";

export const VARIANTS: Readonly<Record<VariantId, Variant | undefined>> = {
  klondike,
  freecell,
  spider,
};

export const VARIANT_IDS = Object.keys(VARIANTS) as VariantId[];

export function variantById(id: VariantId): Variant {
  const variant = VARIANTS[id];
  if (!variant) throw new Error(`variant ${id} isn't available`);
  return variant;
}

export const variantOf = (state: TableState): Variant => variantById(state.variant);
