import XLSX from 'xlsx';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Paths
const excelPath = path.resolve(__dirname, '../../../data.xlsx');
const outputPath = path.resolve(__dirname, '../src/data/alumni.json');

console.log(`Starting Excel to JSON conversion:`);
console.log(`- Source: ${excelPath}`);
console.log(`- Destination: ${outputPath}`);

try {
  if (!fs.existsSync(excelPath)) {
    console.warn(`Warning: Excel file does not exist at ${excelPath}. Skipping conversion. Vercel builds will use the checked-in alumni.json.`);
    process.exit(0);
  }

  const workbook = XLSX.readFile(excelPath);
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  
  // Convert sheet to JSON array of arrays
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
  
  if (rows.length === 0) {
    console.error(`Error: Excel sheet is empty.`);
    process.exit(1);
  }

  // Row 1 is header: ['User Registration Id', 'First Name', 'Last Name', 'Email', 'Mobile', 'Gender', 'Joining Year', 'Passing Year', 'Degree', 'Branch']
  const headers = rows[0];
  
  const colIndex = {
    regId: headers.indexOf('User Registration Id'),
    firstName: headers.indexOf('First Name'),
    lastName: headers.indexOf('Last Name'),
    email: headers.indexOf('Email'),
    mobile: headers.indexOf('Mobile'),
    gender: headers.indexOf('Gender'),
    joiningYear: headers.indexOf('Joining Year'),
    passingYear: headers.indexOf('Passing Year'),
    degree: headers.indexOf('Degree'),
    branch: headers.indexOf('Branch')
  };

  const alumni = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;

    const val = (idx) => {
      if (idx === -1 || idx >= row.length) return null;
      const v = row[idx];
      if (v === undefined || v === null || String(v).trim() === '') return null;
      return v;
    };

    const firstName = val(colIndex.firstName);
    const lastName = val(colIndex.lastName);
    
    // Ignore rows that don't even have a first name
    if (!firstName) continue;

    // Process and normalise mobile number
    let mobile = val(colIndex.mobile);
    if (mobile !== null) {
      mobile = String(mobile).replace(/\D/g, '').slice(-10);
    }

    // Combine First and Last Name for full name matching
    const lastStr = lastName ? ` ${lastName}` : '';
    const fullName = `${firstName}${lastStr}`.trim().toUpperCase();

    // Process regId
    let registrationId = val(colIndex.regId);
    if (registrationId !== null) {
      registrationId = String(registrationId).trim();
    }

    alumni.push({
      registrationId,
      firstName: String(firstName).trim(),
      lastName: lastName ? String(lastName).trim() : null,
      fullName,
      email: val(colIndex.email) ? String(val(colIndex.email)).trim().toLowerCase() : null,
      mobile,
      gender: val(colIndex.gender) ? String(val(colIndex.gender)).trim() : null,
      joiningYear: val(colIndex.joiningYear) ? String(val(colIndex.joiningYear)).trim() : null,
      passingYear: val(colIndex.passingYear) ? String(val(colIndex.passingYear)).trim() : null,
      degree: val(colIndex.degree) ? String(val(colIndex.degree)).trim() : null,
      branch: val(colIndex.branch) ? String(val(colIndex.branch)).trim() : null
    });
  }

  // Ensure output directory exists
  const dir = path.dirname(outputPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(outputPath, JSON.stringify(alumni, null, 2), 'utf-8');
  console.log(`Successfully converted ${alumni.length} alumni records to JSON.`);
} catch (error) {
  console.error('Failed to convert Excel to JSON:', error);
  process.exit(1);
}
