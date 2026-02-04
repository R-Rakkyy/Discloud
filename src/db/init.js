const { Pool }      = require('pg');

async function initializeDatabase() {
    const config    = {
        host: process.env.PGHOST || 'postgres',
        user: process.env.PGUSER || 'postgres',
        password: process.env.PGPASSWORD || '',
        database: process.env.PGDATABASE || 'discloud',
        port: process.env.PGPORT ? parseInt(process.env.PGPORT) : 5432,
    };

    const maxAttempts       = 10;
    const delayMs           = 1000;
    let attempt             = 0;
    let pool;
    const wait = (ms) => new Promise(res => setTimeout(res, ms));

    while (attempt < maxAttempts) {
        try {
            pool = new Pool(config);
            await pool.query(`
                CREATE TABLE IF NOT EXISTS files (
                    attachmentId TEXT PRIMARY KEY,
                    messageId TEXT NOT NULL,
                    guildId TEXT NOT NULL,
                    name TEXT NOT NULL,
                    url TEXT NOT NULL,
                    size BIGINT NOT NULL,
                    isNote BOOLEAN DEFAULT FALSE,
                    content TEXT DEFAULT '',
                    userId TEXT NOT NULL,
                    timestamp TEXT NOT NULL,
                    filePath TEXT NOT NULL DEFAULT '/'
                )
            `);
            
            console.log("Postgres: 'files' table checked/created successfully.");
            break;
        } catch (err) {
            attempt++;
            console.error(`Postgres init attempt ${attempt} failed:`, err.code || err.message || err);
            if (attempt >= maxAttempts) {
                if (pool) await pool.end().catch(()=>{});
                console.error('Postgres init failed after retries:', err);
                throw err;
            }
            if (pool) await pool.end().catch(()=>{});
            await wait(delayMs);
        }
    }

    if (pool) await pool.end().catch(()=>{});
}

module.exports = { initializeDatabase };
