/**
 * Manual check for reservations. Books demo reservations for tomorrow evening
 * and prints what happened, so the rules can be checked by eye.
 * Usage: npm run reservations -- ADD01
 * Safe to run again: it first removes the demo reservations from the last run.
 */
import pg from 'pg';
import { getDatabaseUrl } from '../src/config.js';
import {
  createReservation,
  findAvailableTables,
  listReservations,
  type CreateReservationResult,
} from '../src/reservation-repository.js';

/** Tomorrow at the given UTC hour and minute. */
function tomorrowAt(hour: number, minute = 0): Date {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 1);
  date.setUTCHours(hour, minute, 0, 0);
  return date;
}

const time = (date: Date): string => date.toISOString().slice(11, 16);

function report(label: string, result: CreateReservationResult): void {
  const outcome = result.ok
    ? `BOOKED  table ${result.reservation.tableLabel}, ${time(result.reservation.startsAt)}-${time(result.reservation.endsAt)}`
    : `REFUSED ${result.reason}`;
  console.log(`  ${label.padEnd(46)} ${outcome}`);
}

async function main(branchCode: string | undefined): Promise<void> {
  if (!branchCode) {
    throw new Error('Give a branch code, for example: npm run reservations -- ADD01');
  }

  const pool = new pg.Pool({ connectionString: getDatabaseUrl() });
  try {
    await pool.query(`DELETE FROM app.reservation WHERE customer_name LIKE 'Demo %'`);

    const seven = tomorrowAt(19);
    const nine = tomorrowAt(21);
    const eleven = tomorrowAt(23);
    const guest = { customerPhone: '+000 000 0000' };

    console.log(`\n1. Tables free tomorrow ${time(seven)}-${time(nine)} UTC for 2 people:`);
    const free = await findAvailableTables(pool, {
      branchCode,
      partySize: 2,
      startsAt: seven,
      endsAt: nine,
    });
    for (const t of free) console.log(`  ${t.label.padEnd(6)} ${t.seats} seats`);
    const table = free[0];
    if (!table) {
      console.log('  (none: does this branch have tables? run npm run db:seed)');
      return;
    }

    console.log(`\n2. Booking rules, all on table ${table.label} (${table.seats} seats):`);
    const booking = { ...guest, tableId: table.id, partySize: 2 };
    report(
      'A books 19:00-21:00',
      await createReservation(pool, {
        ...booking,
        customerName: 'Demo A',
        startsAt: seven,
        endsAt: nine,
      }),
    );
    report(
      'B books 20:00-22:00 (overlaps A)',
      await createReservation(pool, {
        ...booking,
        customerName: 'Demo B',
        startsAt: tomorrowAt(20),
        endsAt: tomorrowAt(22),
      }),
    );
    report(
      'C books 21:00-23:00 (starts when A ends)',
      await createReservation(pool, {
        ...booking,
        customerName: 'Demo C',
        startsAt: nine,
        endsAt: eleven,
      }),
    );
    report(
      `D books for ${table.seats + 1} people (table too small)`,
      await createReservation(pool, {
        ...booking,
        customerName: 'Demo D',
        partySize: table.seats + 1,
        startsAt: tomorrowAt(12),
        endsAt: tomorrowAt(13),
      }),
    );
    report(
      'E books with the end before the start',
      await createReservation(pool, {
        ...booking,
        customerName: 'Demo E',
        startsAt: nine,
        endsAt: seven,
      }),
    );
    report(
      'F books a table that does not exist',
      await createReservation(pool, {
        ...booking,
        tableId: '999999',
        customerName: 'Demo F',
        startsAt: seven,
        endsAt: nine,
      }),
    );

    console.log('\n3. Five people try to book the same table at the same moment:');
    const lunch = { startsAt: tomorrowAt(13), endsAt: tomorrowAt(14) };
    const race = await Promise.all(
      [1, 2, 3, 4, 5].map((n) =>
        createReservation(pool, { ...booking, ...lunch, customerName: `Demo Racer ${n}` }),
      ),
    );
    const winners = race.filter((r) => r.ok).length;
    console.log(`  ${winners} booked, ${race.length - winners} refused (must be exactly 1 booked)`);

    console.log(`\n4. Table ${table.label} is no longer offered for 19:00-21:00:`);
    const stillFree = await findAvailableTables(pool, {
      branchCode,
      partySize: 2,
      startsAt: seven,
      endsAt: nine,
    });
    console.log(`  free now: ${stillFree.map((t) => t.label).join(', ') || '(none)'}`);

    console.log('\n5. Reservations tomorrow:');
    const all = await listReservations(pool, {
      branchCode,
      from: tomorrowAt(0),
      to: tomorrowAt(24),
    });
    for (const r of all) {
      console.log(
        `  ${time(r.startsAt)}-${time(r.endsAt)}  ${r.tableLabel.padEnd(5)} ${r.customerName.padEnd(14)} party of ${r.partySize}  ${r.status}`,
      );
    }
  } finally {
    await pool.end();
  }
}

main(process.argv[2]).catch((err: unknown) => {
  console.error(`Error: ${(err as Error).message}`);
  process.exitCode = 1;
});
