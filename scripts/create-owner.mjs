// Creates the first owner account.
// Usage: npm run create-owner -- owner@example.com "a-strong-password" "Owner Name"
import { createClient } from "@supabase/supabase-js";

const [email, password, ...nameParts] = process.argv.slice(2);
const fullName = nameParts.join(" ").trim();

if (!email || !password || !fullName) {
  console.error('Usage: npm run create-owner -- <email> <password> "<full name>"');
  process.exit(1);
}
if (password.length < 8) {
  console.error("Password must be at least 8 characters.");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.");
  process.exit(1);
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

const { data, error } = await admin.auth.admin.createUser({
  email: email.toLowerCase(),
  password,
  email_confirm: true,
  user_metadata: { full_name: fullName },
});
if (error) {
  console.error("Could not create user:", error.message);
  process.exit(1);
}

const { error: profileError } = await admin
  .from("profiles")
  .insert({ id: data.user.id, full_name: fullName, email: email.toLowerCase(), role: "owner" });
if (profileError) {
  await admin.auth.admin.deleteUser(data.user.id);
  console.error("Could not create owner profile:", profileError.message);
  console.error("Did you run supabase/migrations/0001_init.sql?");
  process.exit(1);
}

console.log(`Owner account created for ${email}. Sign in at /login.`);
