const ui    = require('./uiService');

async function sendConfirmation(interaction, content, options = { ephemeral: true }) {
    try {
    
        return await ui.startReplyInInteraction(interaction, { content, ephemeral: options.ephemeral });
    
    } catch (e) {
        try {
            if (!interaction.replied && !interaction.deferred) {
                return await interaction.reply({ content, ephemeral: options.ephemeral }).catch(()=>{});
            } else {
                return await interaction.editReply({ content }).catch(()=>{});
            }
        } catch (err) {
            console.error('confirmService.sendConfirmation failed', err);
        }
    }
}

module.exports = { sendConfirmation };
