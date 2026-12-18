/**
 * Prints a branch's menu, to check getMenu by eye.
 * Usage: npm run menu -- MEL01
 */
import pg from 'pg';
import { getDatabaseUrl } from '../src/config.js';
import { getMenu } from '../src/menu-repository.js';

async function main(branchCode: string | undefined): Promise<void> {
  if (!branchCode) {
    throw new Error('Give a branch code, for example: npm run menu -- MEL01');
  }

  const pool = new pg.Pool({ connectionString: getDatabaseUrl() });
  try {
    const menu = await getMenu(pool, branchCode);
    if (!menu) {
      console.log(`No active branch with code "${branchCode}".`);
      return;
    }

    console.log(`${menu.branch.name} (${menu.branch.code}), prices in ${menu.branch.currency}`);
    for (const category of menu.categories) {
      console.log(`\n${category.name}`);
      for (const item of category.items) {
        const tags = item.tags.length > 0 ? `  [${item.tags.join(', ')}]` : '';
        console.log(`  ${item.name.padEnd(20)} ${item.price.padStart(8)}${tags}`);
        for (const modifier of item.modifiers) {
          console.log(`      + ${modifier.name.padEnd(22)} ${modifier.priceDelta.padStart(6)}`);
        }
      }
    }
  } finally {
    await pool.end();
  }
}

main(process.argv[2]).catch((err: unknown) => {
  console.error(`Error: ${(err as Error).message}`);
  process.exitCode = 1;
});
