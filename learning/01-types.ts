// Lesson 1: types. Run with:  npx tsx learning/01-types.ts

// 1. Primitive types. TypeScript usually works the type out by itself (inference).
const branchName = 'DineDesk Bole'; // string
const tableCount = 24; // number
const isOpen = true; // boolean
console.log(branchName, tableCount, isOpen);

// 2. Arrays and objects.
const roles: string[] = ['owner', 'manager', 'waiter'];
const branch: { code: string; seats: number } = { code: 'ADD01', seats: 80 };
console.log(roles.length, branch.code);

// 3. A union of literal values: only these exact strings are allowed.
type StaffRole = 'owner' | 'manager' | 'waiter' | 'kitchen' | 'cashier';
const role: StaffRole = 'waiter';
// const wrong: StaffRole = 'chef';   // <- uncomment to see the compile error
console.log(role);

// 4. An interface describes an object. "?" marks an optional property.
interface Staff {
  id: number;
  fullName: string;
  role: StaffRole;
  phone?: string;
}
const dawit: Staff = { id: 3, fullName: 'Dawit Alemu', role: 'waiter' };

// 5. Optional means "string or undefined", so you must check before using it.
function phoneLabel(staff: Staff): string {
  if (staff.phone === undefined) return 'no phone on file';
  return staff.phone.trim(); // here TypeScript knows it is a string (narrowing)
}
console.log(phoneLabel(dawit));

// 6. Two shortcuts for missing values.
console.log(dawit.phone?.length); // ?.  stop and give undefined if phone is missing
console.log(dawit.phone ?? 'n/a'); // ??  use the right side if the left is missing

// 7. null vs undefined: undefined = "not provided"; null = "deliberately empty".
//  A SQL NULL arrives in JavaScript as null.
const shippedAt: Date | null = null;
console.log(shippedAt === null ? 'not shipped' : 'shipped');
