const { getFilesByGuildAndPath, addNote, deleteFile }           = require('../db/databaseManager');
const { DOWNLOAD_CATEGORY, BASE_DOWNLOAD_CHANNEL, PREFIX }      = require('../utils/constants');

async function addMessageNote(message, filePath, noteNameRaw = null) {    
    let name;
   
    if (noteNameRaw && noteNameRaw.trim().length > 0) {
        const all               = await getFilesByGuildAndPath(message.guild.id, filePath);
        let noteCount           = 1;
        
        for (i = 0; i < 5000; i++) { // arbitrary large limit to avoid infinite loop
            const noteName       = `Note_${i+1}`;
            const found          = all.find(f => f.isNote && f.filePath === filePath && f.name === noteName);

            if (found)              noteCount++;
            else                    break;
        }

        name = noteNameRaw.trim();
    }
    else
        name = `Note_${noteCount}`;
    const note = { attachmentId: `${message.id}_note`, messageId: message.id, guildId: message.guild.id, name, url: '', size: message.content.length, isNote: true, userId: message.author.id, timestamp: new Date().toISOString(), filePath };
    await addNote(note);
}

async function replaceOldFile(decision, message) {
    try {          
        await deleteFile(decision.existing.attachmentId).catch((e)=>{ console.error('deleteFile error', e); });
        
        const downloadChannelName       = decision.existing.filePath === '/' ? BASE_DOWNLOAD_CHANNEL : PREFIX + decision.existing.filePath.substring(1);
        const downloadChannel           = message.guild.channels.cache.find(c => c.name === downloadChannelName && c.parent?.name === DOWNLOAD_CATEGORY);
        
        if (downloadChannel) {
            const oldMsg                = await downloadChannel.messages.fetch(decision.existing.messageId).catch((e)=>{ console.error('fetch oldMsg error', e); return null; });
            if (oldMsg) {
                await oldMsg.delete().catch((e)=>{ console.error('delete oldMsg error', e); });
            } else {
                console.warn('Direct upload: old mirrored message not found', decision.existing.messageId);
            }
        } else {
            console.warn('Direct upload: old download channel not found for cleanup', downloadChannelName);
        }

    } catch (e) { 
        console.error('Error cleaning replaced file', e); 
        throw e;
    }
}

module.exports = { addMessageNote, replaceOldFile };