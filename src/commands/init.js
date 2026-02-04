const setupCommand      = require('./setup');

const setupDataJson     = setupCommand.data.toJSON ? setupCommand.data.toJSON() : (typeof setupCommand.data === 'object' ? setupCommand.data : {});
const initData          = {
    name: 'init',
    toJSON: () => ({ ...setupDataJson, name: 'init', description: 'Initializes the required categories and channels for the cloud storage.' }),
};

module.exports = {
    data: initData,
    async execute(interaction) {
        return setupCommand.execute(interaction);
    },
};
