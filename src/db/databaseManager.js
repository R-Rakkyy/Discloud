const { Pool }      = require('pg');

const pool          = new Pool({
    host: process.env.PGHOST || 'postgres',
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD || '',
    database: process.env.PGDATABASE || 'discloud',
    port: process.env.PGPORT ? parseInt(process.env.PGPORT) : 5432,
});

async function addFile(file) {
    await pool.query(
        'INSERT INTO files (attachmentId, messageId, guildId, name, url, size, isNote, content, userId, timestamp, filePath) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
        [file.attachmentId, file.messageId, file.guildId, file.name, file.url || '', file.size || 0, file.isNote ? true : false, file.content || '', file.userId, file.timestamp, file.filePath]
    );
}

async function addNote(note) {
    await pool.query(
        'INSERT INTO files (attachmentId, messageId, guildId, name, url, size, isNote, content, userId, timestamp, filePath) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
        [note.attachmentId, note.messageId, note.guildId, note.name, '', note.size || 0, true, note.content || '', note.userId, note.timestamp, note.filePath]
    );
}

async function getFilesByUserInGuild(userId, guildId) {
    const res = await pool.query(`
        SELECT
            attachmentid AS "attachmentId",
            messageid AS "messageId",
            guildid AS "guildId",
            name,
            url,
            size,
            isnote AS "isNote",
            content,
            userid AS "userId",
            timestamp,
            filepath AS "filePath"
        FROM files WHERE userid = $1 AND guildid = $2 ORDER BY filepath, timestamp DESC`, [userId, guildId]);
    return res.rows;
}

async function getFilesByGuild(guildId) {
    const res = await pool.query(`
        SELECT
            attachmentid AS "attachmentId",
            messageid AS "messageId",
            guildid AS "guildId",
            name,
            url,
            size,
            isnote AS "isNote",
            content,
            userid AS "userId",
            timestamp,
            filepath AS "filePath"
        FROM files WHERE guildid = $1 ORDER BY filepath, timestamp DESC`, [guildId]);
    return res.rows;
}

async function getFilesByGuildAndPath(guildId, filePath) {
    const res = await pool.query(`
        SELECT
            attachmentid AS "attachmentId",
            messageid AS "messageId",
            guildid AS "guildId",
            name,
            url,
            size,
            isnote AS "isNote",
            content,
            userid AS "userId",
            timestamp,
            filepath AS "filePath"
        FROM files WHERE guildid = $1 AND filepath = $2 ORDER BY timestamp DESC`, [guildId, filePath]);
    return res.rows;
}

async function getFilesByUserAndPathInGuild(userId, guildId, filePath) {
    const res = await pool.query(`
        SELECT
            attachmentid AS "attachmentId",
            messageid AS "messageId",
            guildid AS "guildId",
            name,
            url,
            size,
            isnote AS "isNote",
            content,
            userid AS "userId",
            timestamp,
            filepath AS "filePath"
        FROM files WHERE userid = $1 AND guildid = $2 AND filepath = $3 ORDER BY timestamp DESC`, [userId, guildId, filePath]);
    return res.rows;
}

async function getAllFolders(guildId) {
    const res = await pool.query('SELECT DISTINCT filepath FROM files WHERE guildid = $1', [guildId]);
    return res;
}

async function getFileByAttachmentId(attachmentId) {
    const res = await pool.query('SELECT attachmentid AS "attachmentId", messageid AS "messageId", guildid AS "guildId", name, url, size, isnote AS "isNote", content, userid AS "userId", timestamp, filepath AS "filePath" FROM files WHERE attachmentid = $1 LIMIT 1', [attachmentId]);
    return res.rows[0] || null;
}

// note: name is case insensitive here
async function getFileByNameAndPath(guildId, filePath, name) {
    const res = await pool.query('SELECT attachmentid AS "attachmentId", messageid AS "messageId", guildid AS "guildId", name, url, size, isnote AS "isNote", content, userid AS "userId", timestamp, filepath AS "filePath" FROM files WHERE guildid = $1 AND filepath = $2 AND LOWER(name) = LOWER($3) LIMIT 1', [guildId, filePath, name]);
    return res.rows[0] || null;
}

async function deleteFile(attachmentId) {
    await pool.query('DELETE FROM files WHERE attachmentId = $1', [attachmentId]);
}

async function updateFileName(attachmentId, newName) {
    await pool.query('UPDATE files SET name = $1 WHERE attachmentId = $2', [newName, attachmentId]);
}

async function clearAllFilesForGuild(guildId) {
    await pool.query('DELETE FROM files WHERE guildId = $1', [guildId]);
}

module.exports = { addFile, addNote, getFileByAttachmentId, getFileByNameAndPath, getFilesByUserInGuild, getFilesByUserAndPathInGuild, getFilesByGuild, getFilesByGuildAndPath, deleteFile, clearAllFilesForGuild, updateFileName, getAllFolders };
