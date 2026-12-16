import { getPg } from "./db";
import { hashToken, tokenValid } from "./konto-token";
import type { Order } from "./types";

let ready = false;
async function database() {
  const sql = (await getPg()) as {
    query: (q: string, args?: unknown[]) => Promise<Record<string, unknown>[]>;
  } | null;
  if (!sql) throw new Error("Kontodatenbank nicht verfügbar");
  if (!ready) {
    await sql.query(`CREATE TABLE IF NOT EXISTS customers (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      email text UNIQUE NOT NULL CHECK (email = lower(email)),
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await sql.query(`CREATE TABLE IF NOT EXISTS login_tokens (
      token_hash char(64) PRIMARY KEY,
      email text NOT NULL,
      expires_at timestamptz NOT NULL DEFAULT now() + interval '15 minutes',
      used_at timestamptz
    )`);
    ready = true;
  }
  return sql;
}

export async function saveToken(email: string, token: string) {
  const sql = await database();
  await sql.query(
    `WITH expired AS (DELETE FROM login_tokens WHERE expires_at <= now())
    INSERT INTO login_tokens (email, token_hash) VALUES ($1, $2)`,
    [email, hashToken(token)],
  );
}

export async function redeem(token: string) {
  const sql = await database();
  const args = [hashToken(token)];
  const [row] = await sql.query(
    "SELECT expires_at, used_at, now() AS db_now FROM login_tokens WHERE token_hash=$1",
    args,
  );
  if (
    !row ||
    !tokenValid(
      Number(row.expires_at),
      row.used_at as Date | null,
      Number(row.db_now),
    )
  )
    return null;

  // Die Bedingung im UPDATE entscheidet auch bei gleichzeitigen Anmeldungen.
  const [customer] = await sql.query(
    `WITH claimed AS (
    UPDATE login_tokens SET used_at=now()
    WHERE token_hash=$1 AND used_at IS NULL AND expires_at > now() RETURNING email
  ) INSERT INTO customers (email) SELECT email FROM claimed
    ON CONFLICT (email) DO UPDATE SET email=excluded.email RETURNING id`,
    args,
  );
  return customer ? String(customer.id) : null;
}

export type Account = {
  email: string;
  orders: { id: string; status: Order["status"] }[];
};

export async function loadAccount(id: string): Promise<Account | null> {
  const sql = await database();
  const rows = await sql.query(
    `SELECT c.email, o.id, o.status FROM customers c
    LEFT JOIN orders o ON lower(trim(o.customer_email))=c.email
    WHERE c.id=$1 ORDER BY o.created_at DESC`,
    [id],
  );
  if (!rows.length) return null;
  return {
    email: String(rows[0].email),
    orders: rows
      .filter((row) => row.id)
      .map((row) => ({
        id: String(row.id),
        status: row.status as Order["status"],
      })),
  };
}

export async function deleteAccount(id: string) {
  const sql = await database();
  await sql.query(
    `WITH removed AS (DELETE FROM customers WHERE id=$1 RETURNING email)
    DELETE FROM login_tokens WHERE email IN (SELECT email FROM removed)`,
    [id],
  );
}
