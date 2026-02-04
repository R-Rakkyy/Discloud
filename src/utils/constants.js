const PREFIX = '┆␥₊ˎ✧';
const SEPARATOR_CHANNEL_NAME = '⫘⫘⫘⫘⫘⫘⫘⫘⫘';
const UPLOAD_CATEGORY = '✧ Upload';
const DOWNLOAD_CATEGORY = '✧ Download';
const RULES_CHANNEL_NAME = '𐂂．rules';
const LOG_CHANNEL_NAME = '‧˚꒰🐾୭゛⋆𓂃';
const BASE_UPLOAD_CHANNEL = PREFIX + 'upload';
const BASE_DOWNLOAD_CHANNEL = PREFIX + 'download';

const BOT_NAME = process.env.BOT_NAME || 'Discloud';
const BOT_VERSION = process.env.BOT_VERSION || '0.0.0';
const BOT_ICON = process.env.BOT_ICON_URL || null;
const AUTO_DELETE_CONFIRM_SECONDS = Number(process.env.AUTO_DELETE_CONFIRM_SECONDS) || 20;

const EMOJI = {
    STATUS_OK: '✅',
    STATUS_MAYBE: '❓',
    MISSING_FOLDER: '🗂️',
    MISSING_MESSAGE: '📭'
};

module.exports = {
    PREFIX,
    SEPARATOR_CHANNEL_NAME,
    UPLOAD_CATEGORY,
    DOWNLOAD_CATEGORY,
    RULES_CHANNEL_NAME,
    LOG_CHANNEL_NAME,
    BASE_UPLOAD_CHANNEL,
    BASE_DOWNLOAD_CHANNEL,
    BOT_NAME,
    BOT_VERSION,
    BOT_ICON,
    AUTO_DELETE_CONFIRM_SECONDS,
    COMPONENT_IDS: {
        DISPLAY_LIST: 'display_list',
        LIST_FOLDERS: 'list_folders',
        CREATE_FOLDER: 'create_folder',
        ADD_NOTE: 'add_note',
        GO_TO_FOLDER_LIST: 'go_to_folder_list',
        PREV_PAGE: 'previous_page',
        NEXT_PAGE: 'next_page',
        PREV_FOLDERS_PAGE: 'prev_folders_page',
        NEXT_FOLDERS_PAGE: 'next_folders_page',
        SELECT_FILE: 'select_file',
        SELECT_FOLDER_FROM_LIST: 'select_folder_from_list',
        SELECT_FOLDER_INLINE: 'select_folder_inline',
        SELECT_LINKED_PREFIX: 'select_linked_',
        RENAME_PREFIX: 'rename_',
        MODAL_RENAME_PREFIX: 'modal_rename_',
        MODAL_CREATE_FOLDER: 'modal_create_folder',
        MODAL_ADD_NOTE: 'modal_add_note',
        CONFIRM_DELETE_PREFIX: 'confirm_delete_',
        CANCEL_DELETE_PREFIX: 'cancel_delete_',
        GARBAGE_DELETE_PREFIX: 'garbage_delete_',
        GARBAGE_DELETE_MSG_PREFIX: 'garbage_delete_msg_',
        OK: 'ok'
    },
    BACK_IDS: {
        BACK_TO_LIST: 'back_to_list',
        BACK_TO_FOLDER_PREFIX: 'back_to_folder_list_'
    }
};

module.exports.EMOJI = EMOJI;
