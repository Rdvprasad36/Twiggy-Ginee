import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

interface RawRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string | null;
  lat: number;
  lng: number;
  rating: number | null;
  open_hours: string;
  is_open: boolean;
  price_band: number | null;
}

interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number | null;
}

async function main() {
  loadEnvLocal();
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error("ERROR: DATABASE_URL is missing in backend/.env.local");
    process.exit(1);
  }

  const sql = neon(dbUrl);
  const schemaPath = path.resolve(process.cwd(), "db", "schema.sql");
  const schemaSql = fs.readFileSync(schemaPath, "utf8");

  console.log("Applying schema.sql...");
  const statements = schemaSql
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  for (const stmt of statements) {
    await sql.query(stmt);
  }

  const dataDir = path.resolve(process.cwd(), "..", "data");
  const restaurants: RawRestaurant[] = JSON.parse(
    fs.readFileSync(path.join(dataDir, "restaurants.json"), "utf8")
  );
  const dishes: RawDish[] = JSON.parse(
    fs.readFileSync(path.join(dataDir, "dishes.json"), "utf8")
  );

  console.log(`Seeding ${restaurants.length} restaurants...`);
  let restInserted = 0;
  for (const r of restaurants) {
    const res = await sql`
      INSERT INTO restaurants (id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band)
      VALUES (${r.id}, ${r.name}, ${r.city}, ${r.cuisine}, ${r.description}, ${r.lat}, ${r.lng}, ${r.rating}, ${r.open_hours}, ${r.is_open}, ${r.price_band})
      ON CONFLICT (id) DO NOTHING
      RETURNING id
    `;
    if (res.length > 0) restInserted += 1;
  }

  console.log(`Seeding ${dishes.length} dishes in batches...`);
  let dishInserted = 0;
  const BATCH_SIZE = 100;
  for (let i = 0; i < dishes.length; i += BATCH_SIZE) {
    const chunk = dishes.slice(i, i + BATCH_SIZE);
    const values: unknown[] = [];
    const placeholders: string[] = [];
    chunk.forEach((d, idx) => {
      const base = idx * 10;
      placeholders.push(
        `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10})`
      );
      values.push(
        d.id,
        d.restaurant_id,
        d.name,
        d.veg_type,
        d.jain_friendly,
        d.spice_level,
        d.allergens,
        d.price,
        d.prep_minutes,
        d.rating
      );
    });
    const res = await sql.query(
      `INSERT INTO dishes (id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating)
       VALUES ${placeholders.join(", ")}
       ON CONFLICT (id) DO NOTHING
       RETURNING id`,
      values
    );
    dishInserted += res.length;
  }

  const [{ count: restTotal }] = (await sql`SELECT count(*)::int AS count FROM restaurants`) as { count: number }[];
  const [{ count: dishTotal }] = (await sql`SELECT count(*)::int AS count FROM dishes`) as { count: number }[];

  console.log(
    JSON.stringify(
      {
        restaurants_inserted: restInserted,
        restaurants_total: restTotal,
        dishes_inserted: dishInserted,
        dishes_total: dishTotal,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
