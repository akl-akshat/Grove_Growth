/**
 * scripts/seed-auth-users.mjs
 *
 * Creates Supabase Auth users matching the seed data.
 * Uses the Supabase Auth REST API with the anon key.
 *
 * Run: node scripts/seed-auth-users.mjs
 */

const SUPABASE_URL = 'https://xvkcdegltedxpbhflawj.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh2a2NkZWdsdGVkeHBiaGZsYXdqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQxOTMyODYsImV4cCI6MjA4OTc2OTI4Nn0.2oyiXcZ0KzEval-ZY6eKGM_rhtHjXjkMmK6kNwZlKxQ';

const PASSWORD = 'password123';

const USERS = [
  { email: 'demo.student@test.com',   full_name: 'Demo Student',    college_id: 'c0000001-0000-0000-0000-000000000001' },
  { email: 'demo.admin@test.com',     full_name: 'Demo Admin',      college_id: null },
];

async function signupUser(user) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({
      email: user.email,
      password: PASSWORD,
      data: {
        full_name: user.full_name,
        college_id: user.college_id,
      },
    }),
  });

  const body = await res.json();

  if (!res.ok) {
    console.error(`  ✗ ${user.email}: ${body.msg || body.message || JSON.stringify(body)}`);
    return null;
  }

  console.log(`  ✓ ${user.email} → id: ${body.id || body.user?.id || 'pending confirmation'}`);
  return body;
}

async function main() {
  console.log('=== Seeding Auth Users ===\n');
  console.log(`Password for all: ${PASSWORD}\n`);

  for (const user of USERS) {
    await signupUser(user);
  }

  console.log('\n=== Done ===');
  console.log('\nNOTE: If email confirmation is enabled in Supabase,');
  console.log('you need to confirm the emails in the Supabase Dashboard:');
  console.log('  Authentication → Users → click user → Confirm email');
  console.log('\nAfter confirming, you can log in with:');
  console.log('  Student: demo.student@test.com / password123');
  console.log('  Admin:   demo.admin@test.com   / password123');
  console.log('\nTo make the admin user, run this SQL in Supabase SQL Editor:');
  console.log("  UPDATE users SET role = 'ADMIN' WHERE email = 'demo.admin@test.com';");
}

main().catch(console.error);
