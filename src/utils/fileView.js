const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder }   = require('discord.js');
const { humanReadableSize }                                                                     = require('./formatters');
const { BACK_IDS, COMPONENT_IDS, EMOJI }                                                        = require('./constants');

function makeFileDetail(file, opts = {}) {
    const userMap               = opts.userMap || {};
    const messageUrl            = opts.messageUrl || null;
    const prefix                = opts.prefix || '';
    const statusEmoji           = opts.compromised ? `${EMOJI.STATUS_MAYBE} ` : `${EMOJI.STATUS_OK} `;
    const detail                = new EmbedBuilder().setTitle(`${statusEmoji}${file.name}`).setColor(opts.compromised ? 0xFFAA00 : 0x00FF99);

    detail.addFields({ name: 'Path', value: `\`${file.filePath}\``, inline: false });
    if (file.isNote) {
        detail.addFields(
            { name: 'Preview',      value: (file.content || '').substring(0, 1024) || 'No content',                                                         inline: false },
            { name: 'Characters',   value: `${file.size}`,                                                                                                  inline: true },
            { name: 'Status',       value: opts.compromised ? `${EMOJI.STATUS_MAYBE} May be compromised or missing message` : `${EMOJI.STATUS_OK} OK`,      inline: true },
            { name: 'Upload Date',  value: `<t:${Math.floor(new Date(file.timestamp).getTime()/1000)}:R>`,                                                  inline: true },
            { name: 'Uploader',     value: `${userMap[file.userId] || file.userId}`,                                                                        inline: true }
        );
    } else {
        detail.addFields(
            { name: 'Size',         value: humanReadableSize(file.size),                                                                                    inline: true },
            { name: 'Status',       value: opts.compromised ? `${EMOJI.STATUS_MAYBE} May be compromised or missing message` : `${EMOJI.STATUS_OK} OK`,      inline: true },
            { name: 'Upload Date',  value: `<t:${Math.floor(new Date(file.timestamp).getTime()/1000)}:R>`,                                                  inline: true },
            { name: 'Uploader',     value: `${userMap[file.userId] || file.userId}`,                                                                        inline: true }
        );

        if (file.url && /\.(png|jpe?g|gif|webp|svg)$/i.test(file.url)) detail.setImage(file.url);
    }

    const row                   = new ActionRowBuilder();
    if (!file.isNote)   row.addComponents(new ButtonBuilder().setLabel('Download').setStyle(ButtonStyle.Link).setURL(file.url));
    if (messageUrl)     row.addComponents(new ButtonBuilder().setLabel('Go to Message').setStyle(ButtonStyle.Link).setURL(messageUrl));

    const prefixKey             = prefix && prefix.endsWith('_') ? prefix.slice(0, -1) : (prefix || '');
    const backId                = prefixKey ? `${BACK_IDS.BACK_TO_FOLDER_PREFIX}${prefixKey}` : BACK_IDS.BACK_TO_LIST;
    const deleteId              = `delete_${prefixKey ? prefixKey + '_' : ''}${file.attachmentId}`;
    const renameId              = `${COMPONENT_IDS.RENAME_PREFIX}${prefixKey ? prefixKey + '_' : ''}${file.attachmentId}`;
    const components            = [row];
    
    row.addComponents(  new ButtonBuilder().setCustomId(backId).setLabel('Back').setStyle(ButtonStyle.Secondary),
                        new ButtonBuilder().setCustomId(deleteId).setLabel('Delete').setStyle(ButtonStyle.Danger), 
                        new ButtonBuilder().setCustomId(renameId).setLabel('Rename').setStyle(ButtonStyle.Primary)  );

    // Affiliated files
    if (opts.linkedFiles && Array.isArray(opts.linkedFiles) && opts.linkedFiles.length > 0) {
        const affCount          = opts.linkedFiles.length;
        const names             = opts.linkedFiles.map(f => f.name).slice(0, 5).map(n => n.length > 40 ? n.substring(0,37) + '...' : n);
        const affText           = `${affCount} affiliated file${affCount > 1 ? 's' : ''}` + (names.length ? ` — ${names.join(', ')}` : '');
        const selectRow         = new ActionRowBuilder();
        const menu              = new StringSelectMenuBuilder().setCustomId(`${COMPONENT_IDS.SELECT_LINKED_PREFIX}${file.attachmentId}`).setPlaceholder('Open affiliated file');
        
        for (const lf of opts.linkedFiles.slice(0,25))
            menu.addOptions({ label: lf.name.substring(0,100), description: lf.isNote ? `${lf.size} chars` : `${humanReadableSize(lf.size)}`, value: lf.attachmentId });
        

        detail.addFields({ name: 'Affiliated', value: affText, inline: false });
        selectRow.addComponents(menu);
        components.push(selectRow);
    }

    return { embed: detail, components };
}

module.exports = { makeFileDetail };
