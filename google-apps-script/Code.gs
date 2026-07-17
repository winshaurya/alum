// ============================================================
// SGSITS Alumni Association — Google Sheets Web App Script
// Deploy as: Execute as = Me | Who has access = Anyone
// ============================================================

var SHEET_NAME = 'Registration Data';
var scriptProp = PropertiesService.getScriptProperties();

// ── Run this ONCE after pasting the script ──────────────────
function initialSetup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  scriptProp.setProperty('key', ss.getId());
  SpreadsheetApp.getUi().alert('Setup complete! Spreadsheet ID saved.');
}

// ── CORS helper ──────────────────────────────────────────────
function corsResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

// ── Handle OPTIONS pre-flight (browsers send this first) ────
function doOptions(e) {
  return corsResponse({ result: 'ok' });
}

// ── GET  — read members or stats ─────────────────────────────
// ?action=list            → returns all member rows as JSON array
// ?action=stats           → returns { total, lifeMembers, annualMembers, todayCount }
// ?action=list&search=xyz → filters rows where any cell contains xyz (case-insensitive)
function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'list';
    var search = (e && e.parameter && e.parameter.search) ? e.parameter.search.toLowerCase() : '';

    var doc    = SpreadsheetApp.openById(scriptProp.getProperty('key'));
    var sheet  = doc.getSheetByName(SHEET_NAME);

    if (!sheet) {
      return corsResponse({ result: 'error', error: 'Sheet "' + SHEET_NAME + '" not found.' });
    }

    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();

    if (lastRow < 1) {
      return corsResponse(action === 'stats'
        ? { total: 0, lifeMembers: 0, annualMembers: 0, todayCount: 0 }
        : []);
    }

    // Row 1 = headers, Row 2 = sample (skip), Rows 3+ = real data
    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];

    if (action === 'stats') {
      var dataRows = lastRow >= 3
        ? sheet.getRange(3, 1, lastRow - 2, lastCol).getValues()
        : [];

      var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
      var total = 0, lifeMembers = 0, annualMembers = 0, todayCount = 0;

      var membershipTypeIdx = headers.map(function(h){ return h.toString().toLowerCase(); })
        .indexOf('membership type');
      var submittedAtIdx = headers.map(function(h){ return h.toString().toLowerCase(); })
        .indexOf('submitted at');

      dataRows.forEach(function(row) {
        var hasData = row.some(function(cell) { return cell !== '' && cell !== null; });
        if (!hasData) return;
        total++;

        var mt = membershipTypeIdx >= 0 ? (row[membershipTypeIdx] || '').toString().toLowerCase() : '';
        if (mt === 'life')   lifeMembers++;
        if (mt === 'annual') annualMembers++;

        var sa = submittedAtIdx >= 0 ? (row[submittedAtIdx] || '').toString() : '';
        if (sa.indexOf(today) === 0) todayCount++;
      });

      return corsResponse({ total: total, lifeMembers: lifeMembers, annualMembers: annualMembers, todayCount: todayCount });
    }

    // action === 'list'
    if (lastRow < 3) return corsResponse([]);

    var dataRows = sheet.getRange(3, 1, lastRow - 2, lastCol).getValues();
    var members  = [];

    dataRows.forEach(function(row, idx) {
      var hasData = row.some(function(cell) { return cell !== '' && cell !== null; });
      if (!hasData) return;

      var obj = { rowIndex: idx + 3 };
      headers.forEach(function(header, colIdx) {
        var key = headerToKey(header.toString());
        var val = row[colIdx];
        obj[key] = (val instanceof Date)
          ? Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss')
          : val;
      });

      if (search) {
        var rowText = Object.values(obj).join(' ').toLowerCase();
        if (rowText.indexOf(search) === -1) return;
      }

      members.push(obj);
    });

    return corsResponse(members);

  } catch (err) {
    return corsResponse({ result: 'error', error: err.toString() });
  }
}

// ── POST — add a new member row ──────────────────────────────
// Accepts JSON body with field names matching column headers
// Field names can be camelCase (from our app) or exact header text
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.tryLock(10000);

  try {
    var doc   = SpreadsheetApp.openById(scriptProp.getProperty('key'));
    var sheet = doc.getSheetByName(SHEET_NAME);

    if (!sheet) {
      return corsResponse({ result: 'error', error: 'Sheet "' + SHEET_NAME + '" not found.' });
    }

    var lastCol = sheet.getLastColumn();
    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];

    // Parse incoming data — accept JSON body or form params
    var data = {};
    if (e && e.postData && e.postData.type === 'application/json') {
      data = JSON.parse(e.postData.contents);
    } else if (e && e.parameter) {
      data = e.parameter;
    }

    // Build the row by matching each header to our incoming data
    var newRow = headers.map(function(header) {
      var h = header.toString();

      // Skip office-use columns — leave blank
      if (isOfficeUseColumn(h)) return '';

      // Try exact match first
      if (data[h] !== undefined) return data[h] || '';

      // Try camelCase key derived from header
      var key = headerToKey(h);
      if (data[key] !== undefined) return data[key] || '';

      // Timestamp column
      if (h.toLowerCase() === 'submitted at' || h.toLowerCase() === 'timestamp') {
        return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
      }

      return '';
    });

    var nextRow = sheet.getLastRow() + 1;
    sheet.getRange(nextRow, 1, 1, newRow.length).setValues([newRow]);

    return corsResponse({ result: 'success', row: nextRow });

  } catch (err) {
    return corsResponse({ result: 'error', error: err.toString() });

  } finally {
    lock.releaseLock();
  }
}

// ── Helpers ──────────────────────────────────────────────────

// Convert a column header string to a camelCase key
// e.g. "Father's / Husband's Name" → "fathersHusbandsName"
// e.g. "Membership Type" → "membershipType"
function headerToKey(header) {
  return header
    .toString()
    .replace(/[^a-zA-Z0-9\s]/g, '')   // strip punctuation
    .trim()
    .split(/\s+/)
    .map(function(word, idx) {
      if (!word) return '';
      return idx === 0
        ? word.toLowerCase()
        : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join('');
}

// Columns the Secretary/Treasurer fills — we never overwrite these
function isOfficeUseColumn(header) {
  var officeUse = ['membership no.', 'membership no', 'receipt no.', 'receipt no',
                   'receipt date', 'amount received', 'received through'];
  return officeUse.indexOf(header.toLowerCase().trim()) >= 0;
}
