import type { Db } from './db.js';

export interface MenuModifier {
  id: string;
  name: string;
  /** Money as text, e.g. "1.50". Never a JavaScript number. */
  priceDelta: string;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  /** Money as text, e.g. "12.50". Never a JavaScript number. */
  price: string;
  tags: string[];
  modifiers: MenuModifier[];
}

export interface MenuCategory {
  id: string;
  name: string;
  items: MenuItem[];
}

export interface Menu {
  branch: { code: string; name: string; currency: string };
  categories: MenuCategory[];
}

/**
 * One row of the joined query. Everything from a LEFT JOINed table can be null:
 * a branch may have no categories, a category no items, an item no modifiers.
 */
interface MenuRow extends Record<string, unknown> {
  branch_code: string;
  branch_name: string;
  currency: string;
  category_id: string | null;
  category_name: string | null;
  item_id: string | null;
  item_name: string | null;
  description: string | null;
  price: string | null;
  tags: string[] | null;
  modifier_id: string | null;
  modifier_name: string | null;
  price_delta: string | null;
}

/**
 * Returns the public menu of a branch: active categories, available items and
 * their modifiers, in display order. Returns undefined when the branch does not
 * exist or is inactive.
 */
export async function getMenu(db: Db, branchCode: string): Promise<Menu | undefined> {
  const { rows } = await db.query<MenuRow>(
    `SELECT b.code AS branch_code, b.name AS branch_name, b.currency,
            c.category_id, c.name AS category_name,
            i.item_id, i.name AS item_name, i.description, i.price, i.tags,
            m.modifier_id, m.name AS modifier_name, m.price_delta
       FROM app.branch b
       LEFT JOIN app.menu_category c      ON c.branch_id = b.branch_id AND c.is_active
       LEFT JOIN app.menu_item i          ON i.category_id = c.category_id AND i.is_available
       LEFT JOIN app.menu_item_modifier m ON m.item_id = i.item_id
      WHERE b.code = upper($1) AND b.is_active
      ORDER BY c.sort_order, c.name, i.sort_order, i.name, m.name`,
    [branchCode],
  );

  const first = rows[0];
  if (!first) return undefined;

  // The query returns one FLAT row per (category, item, modifier) combination.
  // Maps remember what we have already created, so each thing is built once.
  const categories = new Map<string, MenuCategory>();
  const items = new Map<string, MenuItem>();

  for (const row of rows) {
    if (row.category_id === null) continue; // branch with no categories

    let category = categories.get(row.category_id);
    if (!category) {
      category = { id: row.category_id, name: row.category_name ?? '', items: [] };
      categories.set(row.category_id, category);
    }

    if (row.item_id === null) continue; // category with no available items

    let item = items.get(row.item_id);
    if (!item) {
      item = {
        id: row.item_id,
        name: row.item_name ?? '',
        description: row.description,
        price: row.price ?? '0.00',
        tags: row.tags ?? [],
        modifiers: [],
      };
      items.set(row.item_id, item);
      category.items.push(item);
    }

    if (row.modifier_id === null) continue; // item with no modifiers

    item.modifiers.push({
      id: row.modifier_id,
      name: row.modifier_name ?? '',
      priceDelta: row.price_delta ?? '0.00',
    });
  }

  return {
    branch: { code: first.branch_code, name: first.branch_name, currency: first.currency },
    // A Map keeps insertion order, and rows arrive sorted, so the order is preserved.
    categories: [...categories.values()],
  };
}
