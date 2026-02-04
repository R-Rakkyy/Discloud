const { ActionRowBuilder, ButtonBuilder, ButtonStyle }  = require('discord.js');
const { COMPONENT_IDS }                                 = require('../utils/constants');

async function safeUpdate(interaction, originMessage, payload) {

    /* Try updating the interaction first, then the original message, then fall back to reply/followUp */
    try {
        return await interaction.update(payload);
    } catch (e) {}

    /* Try editing the original message if provided */
    try {
        if (originMessage) return await originMessage.edit(payload);
    } catch (e) {}

    /* Fallback: reply or followUp */
    try {
        if (interaction.replied || interaction.deferred) return await interaction.followUp({ ...payload, ephemeral: true });
        else return await interaction.reply({ ...payload, ephemeral: true });
    } catch (e) {
        if (e && e.code === 10062) {
            return;
        }
        console.error('safeUpdate: all update methods failed', e);
    }
    return;
}

function paginationRow(prevId, nextId, page = 0, totalPages = 1) {
    const pId   = prevId || COMPONENT_IDS.PREV_PAGE;
    const nId   = nextId || COMPONENT_IDS.NEXT_PAGE;
    const row   = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(pId).setLabel('Previous').setStyle(ButtonStyle.Primary).setDisabled(page === 0),
        new ButtonBuilder().setCustomId(nId).setLabel('Next').setStyle(ButtonStyle.Primary).setDisabled(page >= totalPages - 1)
    );

    return row;
}

function confirmDeleteRow(confirmId, cancelId, confirmLabel = 'Confirm Delete') {
    const row   = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(confirmId).setLabel(confirmLabel).setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(cancelId).setLabel('Cancel').setStyle(ButtonStyle.Secondary)
    );

    return row;
}


async function startReplyInInteraction(interaction, payload) {
    // payload: { embeds, components, content, ephemeral }
    // Prefer editing a deferred/replied interaction first, then open a new ephemeral reply for components.
    try {
        if (interaction.deferred || interaction.replied) {
            try {
                await interaction.editReply(payload);
            } catch (e) { }
            const msg = await interaction.fetchReply().catch(()=>null);
            return msg;
        }

        // When invoked from a message component, open a new ephemeral reply to avoid editing original message
        if (typeof interaction.isMessageComponent === 'function' && interaction.isMessageComponent()) {
            try {
                await interaction.reply({ ...payload, ephemeral: true });
            } catch (e) { }
            const msg = await interaction.fetchReply().catch(()=>null);
            return msg;
        }

        try { await interaction.reply(payload); } catch (e) { }
        const msg = await interaction.fetchReply().catch(()=>null);
        return msg;
    } catch (err) {
        try { const chMsg = await interaction.channel.send(payload).catch(()=>null); return chMsg; } catch (e) { return null; }
    }
}

module.exports = { safeUpdate, paginationRow, confirmDeleteRow, startReplyInInteraction };
