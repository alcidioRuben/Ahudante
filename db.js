const { Pool } = require('pg');

const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:cBdFWdDWENFgEucYwYMKJdyMxivvWLHl@mainline.proxy.rlwy.net:33597/railway';

const pool = new Pool({ connectionString: DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function init() {
    await pool.query(`
        create table if not exists contacts (
            jid text primary key,
            name text,
            last_activity_at timestamptz,
            last_greeted_at timestamptz,
            next_greet_at timestamptz
        );
    `);
}

async function upsertContact({ jid, name, lastActivityAt, lastGreetedAt, nextGreetAt }) {
    await pool.query(
        `insert into contacts (jid, name, last_activity_at, last_greeted_at, next_greet_at)
         values ($1, $2, to_timestamp($3/1000.0), to_timestamp($4/1000.0), to_timestamp($5/1000.0))
         on conflict (jid) do update set
           name = coalesce(excluded.name, contacts.name),
           last_activity_at = greatest(coalesce(contacts.last_activity_at, to_timestamp(0)), excluded.last_activity_at),
           last_greeted_at = greatest(coalesce(contacts.last_greeted_at, to_timestamp(0)), excluded.last_greeted_at),
           next_greet_at = greatest(coalesce(contacts.next_greet_at, to_timestamp(0)), excluded.next_greet_at)
        `,
        [jid, name || null, lastActivityAt || 0, lastGreetedAt || 0, nextGreetAt || 0]
    );
}

module.exports = { pool, init, upsertContact };


