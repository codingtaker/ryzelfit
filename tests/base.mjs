// Base Postgres jetable, en mémoire, avec le minimum de Supabase dont les migrations ont besoin.
import fs from "node:fs";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";

const DIR = new URL("../supabase/migrations/", import.meta.url);
export const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort();
export const id = (c) => "00000000-0000-0000-0000-00000000000" + c;

export async function openBase() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage; grant usage on schema auth, storage to authenticated, anon;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant select, insert on storage.objects to authenticated;
    create function storage.foldername(n text) returns text[] language sql immutable as
      $$ select (string_to_array(n, '/'))[1:array_length(string_to_array(n, '/'), 1) - 1] $$;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`);
  const migrate = async (list) => { for (const f of list) await db.exec(fs.readFileSync(new URL(f, DIR), "utf8")); };
  /** Exécute une requête comme le ferait un joueur connecté : mêmes droits, même RLS. */
  const as = async (user, sql, params = [], role = "authenticated") => {
    await db.exec(`reset role; set app.uid='${user}'; set role ${role};`);
    try { return (await db.query(sql, params)).rows; } finally { await db.exec("reset role"); }
  };
  return { db, migrate, as };
}

let count = 0;
export const ok = (label) => { count++; console.log("ok -", label); };
export const refuse = async (pattern, action) => { await assert.rejects(action, pattern); ok("refus : " + pattern); };
export const done = () => console.log(count, "contrôles passés");
