/**
 * 01_Config_Setup.gs
 * ตั้งค่ากลางของระบบ NEXUS และสร้างฐานข้อมูล 5 ชีต + โฟลเดอร์ Drive อัตโนมัติ
 */
const NEXUS_CFG = {
  APP_NAME: 'NEXUS Super-App',
  ROOT_FOLDER_NAME: 'NEXUS_Storage',
  SUBFOLDERS: {
    VAULT: '01_Vault_Files',
    PORTFOLIO: '02_Portfolio_Media'
  },
  SHEETS: {
    USERS: 'Users',
    VAULT: 'Vault',
    PORTFOLIO: 'Portfolio',
    SETTINGS: 'Settings_Tools',
    LOGS: 'Audit_Logs'
  },
  TOKEN_TTL_HOURS: 24
};

const SHEET_HEADERS = {
  Users: ['userId', 'username', 'passwordHash', 'displayName', 'position', 'rolePreset', 'active', 'expiresAt', 'permissionsJson', 'updatedAt'],
  Vault: ['id', 'title', 'type', 'category', 'scope', 'url', 'driveFileId', 'mimeType', 'summary', 'tags', 'pinned', 'isPersonal', 'createdBy', 'createdAt', 'updatedAt'],
  Portfolio: ['id', 'title', 'category', 'eventDateTH', 'location', 'detail', 'imagesJson', 'linksJson', 'filesJson', 'createdBy', 'createdAt'],
  Settings_Tools: ['key', 'ownerId', 'valueJson', 'updatedAt'],
  Audit_Logs: ['logId', 'timestamp', 'actorId', 'actorName', 'action', 'target', 'detail']
};

/**
 * รันฟังก์ชันนี้ 1 ครั้งเพื่อสร้างชีต โฟลเดอร์ Drive และแอดมินเริ่มต้น
 */
function setupDatabase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const props = PropertiesService.getScriptProperties();

  // 1. สร้าง Secret Key สำหรับเซ็น Token
  if (!props.getProperty('TOKEN_SECRET')) {
    props.setProperty('TOKEN_SECRET', Utilities.getUuid() + '-' + new Date().getTime());
  }

  // 2. สร้างชีตทั้ง 5 ชีตพร้อมหัวตาราง
  Object.keys(SHEET_HEADERS).forEach(name => {
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    if (sheet.getLastRow() === 0) {
      const headers = SHEET_HEADERS[name];
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length)
        .setBackground('#0f172a')
        .setFontColor('#ffffff')
        .setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  });

  // 3. สร้างโฟลเดอร์ Google Drive และจำ ID ไว้ใน Script Properties
  const rootFolder = getOrCreateFolder_(DriveApp, NEXUS_CFG.ROOT_FOLDER_NAME);
  const vaultFolder = getOrCreateFolder_(rootFolder, NEXUS_CFG.SUBFOLDERS.VAULT);
  const portfolioFolder = getOrCreateFolder_(rootFolder, NEXUS_CFG.SUBFOLDERS.PORTFOLIO);

  props.setProperty('FOLDER_ROOT_ID', rootFolder.getId());
  props.setProperty('FOLDER_VAULT_ID', vaultFolder.getId());
  props.setProperty('FOLDER_PORTFOLIO_ID', portfolioFolder.getId());

  // 4. สร้างบัญชี Admin เริ่มต้น (user: admin / pass: admin1234 -> ควรเปลี่ยนหลังล็อกอิน)
  const userSheet = ss.getSheetByName(NEXUS_CFG.SHEETS.USERS);
  if (userSheet.getLastRow() <= 1) {
    const adminPerms = {
      vault: { enabled: true, actions: ['view', 'create', 'edit', 'delete'], scopes: ['all'] },
      portfolio: { enabled: true, actions: ['view', 'create', 'edit', 'delete', 'print_a4'] },
      tools: { enabled: true, actions: ['thai_num', 'smart_paste', 'qr_gen', 'checklist'] },
      personal_pin: { enabled: true, actions: ['view', 'create', 'edit', 'delete'] },
      admin_console: { enabled: true, actions: ['manage_users', 'view_logs'] }
    };
    const now = new Date().toISOString();
    userSheet.appendRow([
      'usr_admin_01',
      'admin',
      hashText_('admin1234'),
      'ผู้ดูแลระบบ NEXUS',
      'กลุ่มงานการมีส่วนร่วมของประชาชน กผอ. สยศ.ตร.',
      'admin',
      true,
      '',
      JSON.stringify(adminPerms),
      now
    ]);
  }

  Logger.log('✅ ติดตั้งฐานข้อมูล NEXUS เรียบร้อย | Vault Folder ID: ' + vaultFolder.getId());
}

function getOrCreateFolder_(parent, folderName) {
  const it = parent.getFoldersByName(folderName);
  return it.hasNext() ? it.next() : parent.createFolder(folderName);
}

function getSheet_(name) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sheet) throw new Error('ไม่พบชีต: ' + name + ' (กรุณารัน setupDatabase ก่อน)');
  return sheet;
}

function hashText_(text) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8);
  return bytes.map(b => ('0' + ((b < 0 ? b + 256 : b)).toString(16)).slice(-2)).join('');
}
