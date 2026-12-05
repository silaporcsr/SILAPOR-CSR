import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import Database from 'better-sqlite3';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const DB_PATH = path.join(DATA_DIR, 'silapor_csr.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.pbkdf2Sync(password, actualSalt, 100000, 64, 'sha512').toString('hex');
  return { hash: derived, salt: actualSalt };
}

export function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const derived = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512');
  const expected = Buffer.from(storedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function generateAccessToken(fiscalYear = new Date().getFullYear()): string {
  const suffix = crypto.randomInt(1000, 9999);
  return `TKN-${fiscalYear}-${suffix}`;
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function generateNextRegCode(fiscalYear: number): string {
  const prefix = `REG-CSR-KAI3-${fiscalYear}-`;
  const rows = db
    .prepare('SELECT reg_code FROM recipients WHERE reg_code LIKE ?')
    .all(`${prefix}%`) as Array<{ reg_code: string }>;

  let maxSeq = 0;
  for (const row of rows) {
    const suffix = row.reg_code.slice(prefix.length);
    const num = Number.parseInt(suffix, 10);
    if (Number.isFinite(num) && num > maxSeq) {
      maxSeq = num;
    }
  }
  const nextSeq = String(maxSeq + 1).padStart(4, '0');
  return `${prefix}${nextSeq}`;
}

export function generateReceiptNumber(fiscalYear: number): string {
  const prefix = `BKT-LPJ-KAI3-${fiscalYear}-`;
  const rows = db
    .prepare('SELECT receipt_number FROM lpj_submissions WHERE receipt_number LIKE ?')
    .all(`${prefix}%`) as Array<{ receipt_number: string | null }>;

  let maxSeq = 0;
  for (const row of rows) {
    if (!row.receipt_number) continue;
    const suffix = row.receipt_number.slice(prefix.length);
    const num = Number.parseInt(suffix, 10);
    if (Number.isFinite(num) && num > maxSeq) {
      maxSeq = num;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

function createSamplePdfBuffer(title: string, subtitle: string): Buffer {
  const safeTitle = title.replace(/[()\\]/g, ' ');
  const safeSub = subtitle.replace(/[()\\]/g, ' ');
  const stream = `BT /F1 14 Tf 50 750 Td (${safeTitle}) Tj 0 -24 Td /F1 10 Tf (${safeSub}) Tj 0 -20 Td (Dokumen Lampiran Resmi SILAPOR CSR PT KAI Divre III Palembang) Tj ET`;
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];

  let body = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, 'utf8'));
    body += obj;
  }
  const xrefPos = Buffer.byteLength(body, 'utf8');
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    body += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(body, 'utf8');
}

function crc32Png(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32Png(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function createSampleReceiptPngBuffer(accentRgb: [number, number, number]): Buffer {
  const width = 420;
  const height = 260;
  const raw = Buffer.alloc(height * (1 + width * 4));
  const [ar, ag, ab] = accentRgb;

  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 4;
      const border = x < 8 || x >= width - 8 || y < 8 || y >= height - 8;
      const headerBar = y >= 16 && y <= 54 && x >= 18 && x <= width - 18;
      const accentRule = y >= 58 && y <= 62 && x >= 18 && x <= width - 18;
      const line1 = y >= 84 && y <= 94 && x >= 26 && x <= 260;
      const line2 = y >= 112 && y <= 122 && x >= 26 && x <= 340;
      const line3 = y >= 140 && y <= 150 && x >= 26 && x <= 300;
      const totalBox = y >= 174 && y <= 216 && x >= 26 && x <= 230;
      const stampRing =
        Math.hypot(x - 335, y - 196) >= 26 && Math.hypot(x - 335, y - 196) <= 32;

      if (border) {
        raw[px] = 0; raw[px + 1] = 59; raw[px + 2] = 112; raw[px + 3] = 255;
      } else if (headerBar) {
        raw[px] = 0; raw[px + 1] = 59; raw[px + 2] = 112; raw[px + 3] = 255;
      } else if (accentRule) {
        raw[px] = ar; raw[px + 1] = ag; raw[px + 2] = ab; raw[px + 3] = 255;
      } else if (totalBox) {
        raw[px] = 241; raw[px + 1] = 245; raw[px + 2] = 249; raw[px + 3] = 255;
      } else if (line1 || line2 || line3) {
        raw[px] = 71; raw[px + 1] = 85; raw[px + 2] = 105; raw[px + 3] = 255;
      } else if (stampRing) {
        raw[px] = ar; raw[px + 1] = ag; raw[px + 2] = ab; raw[px + 3] = 255;
      } else {
        raw[px] = 255; raw[px + 1] = 255; raw[px + 2] = 255; raw[px + 3] = 255;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', zlib.deflateSync(raw)),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const SAMPLE_SIGNATURE_DATA_URL =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="100" viewBox="0 0 320 100"><path d="M24 68 C48 22, 74 20, 82 64 C90 80, 114 34, 134 46 C148 54, 152 72, 174 52 C196 32, 224 42, 248 58 C264 68, 286 48, 298 44" fill="none" stroke="#003B70" stroke-width="2.5" stroke-linecap="round"/></svg>',
  );

function ensureColumn(tableName: string, columnName: string, columnDef: string): void {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDef}`);
  }
}

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Administrator CSR',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token TEXT PRIMARY KEY,
      admin_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      agency_name TEXT NOT NULL,
      division_name TEXT NOT NULL,
      office_address TEXT NOT NULL,
      office_email TEXT NOT NULL,
      office_phone TEXT NOT NULL,
      custom_public_domain TEXT NOT NULL DEFAULT '',
      deadline_warning_days INTEGER NOT NULL DEFAULT 14,
      custom_logo_data_url TEXT NOT NULL DEFAULT '',
      custom_logos_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS recipients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reg_code TEXT NOT NULL UNIQUE,
      access_token TEXT NOT NULL,
      organization_name TEXT NOT NULL,
      program_name TEXT NOT NULL,
      sector TEXT NOT NULL,
      proposal_number TEXT NOT NULL,
      fiscal_year INTEGER NOT NULL,
      grant_amount INTEGER NOT NULL,
      disbursement_date TEXT NOT NULL,
      deadline_date TEXT NOT NULL,
      pic_name TEXT NOT NULL,
      pic_position TEXT NOT NULL DEFAULT 'Penanggung Jawab',
      pic_phone TEXT NOT NULL,
      pic_email TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Belum Mengumpulkan',
      admin_notes TEXT NOT NULL DEFAULT '',
      reminder_sent_at TEXT,
      reminder_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS lpj_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_id INTEGER NOT NULL UNIQUE,
      receipt_number TEXT,
      lpj_number TEXT NOT NULL DEFAULT '',
      report_day TEXT NOT NULL DEFAULT '',
      report_date TEXT NOT NULL DEFAULT '',
      report_month TEXT NOT NULL DEFAULT '',
      report_year TEXT NOT NULL DEFAULT '',
      organization_name TEXT NOT NULL DEFAULT '',
      organization_address TEXT NOT NULL DEFAULT '',
      pic_name TEXT NOT NULL DEFAULT '',
      pic_position TEXT NOT NULL DEFAULT '',
      pic_phone TEXT NOT NULL DEFAULT '',
      pic_email TEXT NOT NULL DEFAULT '',
      activity_summary TEXT NOT NULL DEFAULT '',
      beneficiary_count INTEGER NOT NULL DEFAULT 0,
      total_expenditure INTEGER NOT NULL DEFAULT 0,
      realization_pct REAL NOT NULL DEFAULT 0,
      remaining_funds INTEGER NOT NULL DEFAULT 0,
      sign_place TEXT NOT NULL DEFAULT 'Palembang',
      sign_date TEXT NOT NULL DEFAULT '',
      statement_accepted INTEGER NOT NULL DEFAULT 0,
      signature_data_url TEXT NOT NULL DEFAULT '',
      stamp_data_url TEXT NOT NULL DEFAULT '',
      org_logo_data_url TEXT NOT NULL DEFAULT '',
      is_draft INTEGER NOT NULL DEFAULT 1,
      submitted_at TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (recipient_id) REFERENCES recipients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS lpj_expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      submission_id INTEGER NOT NULL,
      description TEXT NOT NULL,
      volume REAL NOT NULL DEFAULT 1,
      unit TEXT NOT NULL DEFAULT 'Paket',
      unit_price INTEGER NOT NULL DEFAULT 0,
      subtotal INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (submission_id) REFERENCES lpj_submissions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS lpj_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      submission_id INTEGER NOT NULL,
      category TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      file_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      file_data BLOB NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (submission_id) REFERENCES lpj_submissions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS verification_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_id INTEGER NOT NULL,
      submission_id INTEGER,
      action TEXT NOT NULL,
      status_after TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      actor_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (recipient_id) REFERENCES recipients(id) ON DELETE CASCADE
    );
  `);

  // Safe migrations if DB existed from prior run
  ensureColumn('lpj_submissions', 'report_day', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('lpj_submissions', 'report_month', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('lpj_submissions', 'report_year', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('lpj_submissions', 'sign_place', "TEXT NOT NULL DEFAULT 'Palembang'");
  ensureColumn('lpj_submissions', 'sign_date', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('system_settings', 'custom_logos_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('recipients', 'pic_position', "TEXT NOT NULL DEFAULT 'Penanggung Jawab'");
  ensureColumn('lpj_documents', 'notes', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('lpj_submissions', 'stamp_data_url', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('lpj_submissions', 'org_logo_data_url', "TEXT NOT NULL DEFAULT ''");

  const adminCount = (db.prepare('SELECT COUNT(*) as count FROM admins').get() as { count: number }).count;
  if (adminCount === 0) {
    const { hash, salt } = hashPassword('KAIdivre03pg');
    db.prepare(
      'INSERT INTO admins (username, password_hash, salt, full_name, role) VALUES (?, ?, ?, ?, ?)',
    ).run('admin.csr', hash, salt, 'Tim TJSL / CSR Divre III Palembang', 'Administrator Utama CSR');
  }

  const settingsCount = (db.prepare('SELECT COUNT(*) as count FROM system_settings').get() as { count: number }).count;
  if (settingsCount === 0) {
    db.prepare(
      `INSERT INTO system_settings (
        id, agency_name, division_name, office_address, office_email, office_phone,
        custom_public_domain, deadline_warning_days, custom_logo_data_url, custom_logos_json
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      'PT Kereta Api Indonesia (Persero)',
      'Divisi Regional III Palembang',
      'Jl. Jenderal Ahmad Yani No. 541, 13 Ulu, Palembang, Sumatera Selatan',
      'csr.divre3@kai.id',
      '(0711) 511155',
      '',
      14,
      '',
      '[]',
    );
  }

  const recipientCount = (db.prepare('SELECT COUNT(*) as count FROM recipients').get() as { count: number }).count;
  if (recipientCount === 0) {
    seedInitialData();
  }
}

function seedInitialData(): void {
  const insertRecipient = db.prepare(`
    INSERT INTO recipients (
      reg_code, access_token, organization_name, program_name, sector,
      proposal_number, fiscal_year, grant_amount, disbursement_date, deadline_date,
      pic_name, pic_phone, pic_email, address, status, admin_notes,
      reminder_sent_at, reminder_count
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertSubmission = db.prepare(`
    INSERT INTO lpj_submissions (
      recipient_id, receipt_number, lpj_number, report_day, report_date, report_month, report_year,
      organization_name, organization_address, pic_name, pic_position, pic_phone, pic_email,
      activity_summary, beneficiary_count, total_expenditure, realization_pct,
      remaining_funds, sign_place, sign_date, statement_accepted, signature_data_url, is_draft, submitted_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertExpense = db.prepare(`
    INSERT INTO lpj_expenses (submission_id, description, volume, unit, unit_price, subtotal, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertDocument = db.prepare(`
    INSERT INTO lpj_documents (submission_id, category, file_name, mime_type, file_size, file_data)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertHistory = db.prepare(`
    INSERT INTO verification_history (recipient_id, submission_id, action, status_after, notes, actor_name, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    // 1. REG-CSR-KAI3-2026-0001 — Yayasan Pendidikan Cerdas Sriwijaya (Terverifikasi)
    const r1 = insertRecipient.run(
      'REG-CSR-KAI3-2026-0001',
      'TKN-2026-0001',
      'Yayasan Pendidikan Cerdas Sriwijaya',
      'Pengembangan Perpustakaan Digital & Literasi Anak Wilayah Stasiun Kertapati',
      'Pendidikan & Literasi',
      'PROP/CSR-KAI3/2026/001',
      2026,
      50000000,
      '2026-06-15',
      '2026-10-30',
      'Drs. Ahmad Syukri',
      '081271889021',
      'sekretariat@cerdassriwijaya.or.id',
      'Jl. Ki Merogan No. 88, Kertapati, Kota Palembang',
      'Terverifikasi',
      'Seluruh dokumen LPJ utama, kuitansi pembayaran, nota pembelian, dan dokumentasi fisik telah diverifikasi lengkap.',
      null,
      0,
    );
    const s1 = insertSubmission.run(
      r1.lastInsertRowid,
      'BKT-LPJ-KAI3-2026-0001',
      '008/LPJ-YPCS/X/2026',
      'Kamis',
      '2026-10-22',
      'Oktober',
      '2026',
      'Yayasan Pendidikan Cerdas Sriwijaya',
      'Jl. Ki Merogan No. 88, Kertapati, Kota Palembang',
      'Drs. Ahmad Syukri',
      'Ketua Yayasan',
      '081271889021',
      'sekretariat@cerdassriwijaya.or.id',
      'Renovasi ruang baca ramah anak, pengadaan 5 unit komputer literasi digital, dan distribusi 650 buku bacaan edukatif.',
      280,
      49650000,
      99.3,
      350000,
      'Palembang',
      '2026-10-22',
      1,
      SAMPLE_SIGNATURE_DATA_URL,
      0,
      '2026-10-22 10:15:00',
    );
    const s1Id = Number(s1.lastInsertRowid);
    insertExpense.run(s1Id, 'Pengadaan 5 Unit Komputer & Meja Baca', 5, 'Paket', 5800000, 29000000, 1);
    insertExpense.run(s1Id, 'Pengadaan Buku Bacaan Anak & Rak Perpustakaan', 650, 'Eksemplar', 24000, 15600000, 2);
    insertExpense.run(s1Id, 'Pengecatan & Penataan Ruang Literasi', 1, 'Paket', 5050000, 5050000, 3);
    const pdf1a = createSamplePdfBuffer(
      'LPJ Utama - Yayasan Pendidikan Cerdas Sriwijaya',
      'No Bukti: BKT-LPJ-KAI3-2026-0001 | Realisasi: Rp 49.650.000 (99.3%)',
    );
    const pdf1b = createSamplePdfBuffer(
      'Kuitansi Pembayaran & Nota Pembelian Komputer',
      'Yayasan Pendidikan Cerdas Sriwijaya | TA 2026',
    );
    const img1c = createSampleReceiptPngBuffer([245, 130, 32]);
    insertDocument.run(s1Id, 'LPJ utama', 'LPJ_Utama_YPCS_2026.pdf', 'application/pdf', pdf1a.length, pdf1a);
    insertDocument.run(s1Id, 'Kuitansi pembayaran', 'Kuitansi_Bermeterai_YPCS.pdf', 'application/pdf', pdf1b.length, pdf1b);
    insertDocument.run(s1Id, 'Nota pembelian', 'Nota_Toko_Buku_YPCS.png', 'image/png', img1c.length, img1c);
    insertHistory.run(
      r1.lastInsertRowid,
      s1Id,
      'Verifikasi & Setujui LPJ',
      'Terverifikasi',
      'Seluruh dokumen LPJ utama, kuitansi pembayaran, nota pembelian, dan dokumentasi fisik telah diverifikasi lengkap.',
      'Admin TJSL Divre III',
      '2026-10-25 14:20:00',
    );

    // 2. REG-CSR-KAI3-2026-0002 — Koperasi Tani Bumi Prabumulih (Menunggu Verifikasi)
    const r2 = insertRecipient.run(
      'REG-CSR-KAI3-2026-0002',
      'TKN-2026-0002',
      'Koperasi Tani Bumi Prabumulih',
      'Pengadaan Mesin Pencacah Kompos Organik & Bibit Unggul',
      'Lingkungan & Pemberdayaan Ekonomi',
      'PROP/CSR-KAI3/2026/021',
      2026,
      65000000,
      '2026-08-20',
      '2026-12-05',
      'Siti Aminah',
      '081367221145',
      'koptan.prabumulih@gmail.com',
      'Jl. Lingkar Timur KM 4, Prabumulih Timur, Sumatera Selatan',
      'Menunggu Verifikasi',
      '',
      null,
      0,
    );
    const s2 = insertSubmission.run(
      r2.lastInsertRowid,
      'BKT-LPJ-KAI3-2026-0002',
      '042/LPJ-KTBP/XI/2026',
      'Rabu',
      '2026-11-18',
      'November',
      '2026',
      'Koperasi Tani Bumi Prabumulih',
      'Jl. Lingkar Timur KM 4, Prabumulih Timur, Sumatera Selatan',
      'Siti Aminah',
      'Ketua Koperasi',
      '081367221145',
      'koptan.prabumulih@gmail.com',
      'Pengadaan 2 unit mesin pencacah kompos kapasitas 500 kg/jam, pelatihan 60 petani anggota, dan distribusi 1.200 bibit cabai serta terong unggul.',
      60,
      64250000,
      98.85,
      750000,
      'Prabumulih',
      '2026-11-18',
      1,
      SAMPLE_SIGNATURE_DATA_URL,
      0,
      '2026-11-18 14:22:00',
    );
    const s2Id = Number(s2.lastInsertRowid);
    insertExpense.run(s2Id, 'Mesin Pencacah Kompos Organik Kapasitas 500 kg/jam', 2, 'Unit', 18500000, 37000000, 1);
    insertExpense.run(s2Id, 'Pengadaan Bibit Unggul Hortikultura (Cabai & Terong)', 1200, 'Polybag', 12500, 15000000, 2);
    insertExpense.run(s2Id, 'Pupuk Organik & Media Tanam Awal', 250, 'Karung', 35000, 8750000, 3);
    insertExpense.run(s2Id, 'Pelatihan Teknis Petani & Konsumsi Pendampingan', 1, 'Paket', 3500000, 3500000, 4);
    const pdf2a = createSamplePdfBuffer(
      'LPJ Utama - Koperasi Tani Bumi Prabumulih',
      'No LPJ: 042/LPJ-KTBP/XI/2026 | Nilai Bantuan: Rp 65.000.000',
    );
    const pdf2b = createSamplePdfBuffer(
      'Nota Pembelian Mesin Pencacah & Bibit',
      'Total Realisasi: Rp 64.250.000 | Koperasi Tani Bumi Prabumulih',
    );
    const img2c = createSampleReceiptPngBuffer([245, 130, 32]);
    insertDocument.run(s2Id, 'LPJ utama', 'LPJ_Utama_Koptan_Prabumulih_2026.pdf', 'application/pdf', pdf2a.length, pdf2a);
    insertDocument.run(s2Id, 'Nota pembelian', 'Nota_Pembelian_Mesin_Kompos.pdf', 'application/pdf', pdf2b.length, pdf2b);
    insertDocument.run(s2Id, 'Kuitansi pembayaran', 'Kwitansi_Mesin_Kompos_Prabumulih.png', 'image/png', img2c.length, img2c);
    insertHistory.run(
      r2.lastInsertRowid,
      s2Id,
      'Pengiriman LPJ Pemohon',
      'Menunggu Verifikasi',
      'LPJ dan 2 dokumen pendukung dikirim oleh Siti Aminah.',
      'Siti Aminah (Pemohon)',
      '2026-11-18 14:22:00',
    );

    // 3. REG-CSR-KAI3-2026-0003 — Karang Taruna Lahat Bersatu (Perlu Revisi)
    const r3 = insertRecipient.run(
      'REG-CSR-KAI3-2026-0003',
      'TKN-2026-0003',
      'Karang Taruna Lahat Bersatu',
      'Pelatihan Bengkel Motor & Kewirausahaan Pemuda Sekitar Jalur KA',
      'Pelatihan Vokasi & UMKM',
      'PROP/CSR-KAI3/2026/009',
      2026,
      35000000,
      '2026-08-01',
      '2026-12-10',
      'Rizky Pratama',
      '082188450019',
      'kt.lahatbersatu@gmail.com',
      'Jl. Mayor Ruslan No. 17, Pasar Lama, Kab. Lahat',
      'Perlu Revisi',
      'Mohon melampirkan nota pembelian peralatan bengkel bertanda tangan supplier dan foto dokumentasi penyerahan alat kepada 25 peserta pelatihan.',
      '2026-11-16 09:30:00',
      1,
    );
    const s3 = insertSubmission.run(
      r3.lastInsertRowid,
      'BKT-LPJ-KAI3-2026-0003',
      '019/LPJ-KTLB/XI/2026',
      'Sabtu',
      '2026-11-14',
      'November',
      '2026',
      'Karang Taruna Lahat Bersatu',
      'Jl. Mayor Ruslan No. 17, Pasar Lama, Kab. Lahat',
      'Rizky Pratama',
      'Ketua Karang Taruna',
      '082188450019',
      'kt.lahatbersatu@gmail.com',
      'Pelatihan servis ringan sepeda motor bagi 25 pemuda binaan selama 10 hari beserta bantuan tool kit mekanik dasar.',
      25,
      34100000,
      97.43,
      900000,
      'Lahat',
      '2026-11-14',
      1,
      SAMPLE_SIGNATURE_DATA_URL,
      0,
      '2026-11-14 11:05:00',
    );
    const s3Id = Number(s3.lastInsertRowid);
    insertExpense.run(s3Id, 'Pengadaan Tool Kit Mekanik Lengkap', 25, 'Set', 950000, 23750000, 1);
    insertExpense.run(s3Id, 'Honorarium Instruktur Bersertifikat (10 Hari)', 1, 'Paket', 6500000, 6500000, 2);
    insertExpense.run(s3Id, 'Modul Pelatihan & Konsumsi Peserta', 25, 'Paket', 154000, 3850000, 3);
    const pdf3 = createSamplePdfBuffer(
      'LPJ Awal Karang Taruna Lahat Bersatu',
      'Menunggu kelengkapan nota bertanda tangan dan dokumentasi foto.',
    );
    insertDocument.run(s3Id, 'LPJ utama', 'LPJ_KT_Lahat_2026.pdf', 'application/pdf', pdf3.length, pdf3);
    insertHistory.run(
      r3.lastInsertRowid,
      s3Id,
      'Pengiriman LPJ Pemohon',
      'Menunggu Verifikasi',
      'LPJ dikirim oleh Rizky Pratama.',
      'Rizky Pratama (Pemohon)',
      '2026-11-14 11:05:00',
    );
    insertHistory.run(
      r3.lastInsertRowid,
      s3Id,
      'Minta Revisi',
      'Perlu Revisi',
      'Mohon melampirkan nota pembelian peralatan bengkel bertanda tangan supplier dan foto dokumentasi penyerahan alat kepada 25 peserta pelatihan.',
      'Admin TJSL Divre III',
      '2026-11-16 09:30:00',
    );

    // 4. REG-CSR-KAI3-2026-0004 — Posyandu Melati 13 Ulu Palembang (Terlambat)
    const r4 = insertRecipient.run(
      'REG-CSR-KAI3-2026-0004',
      'TKN-2026-0004',
      'Posyandu Melati 13 Ulu Palembang',
      'Pengadaan Alat Antropometri & Program Gizi Balita Sehat',
      'Kesehatan Masyarakat',
      'PROP/CSR-KAI3/2026/005',
      2026,
      28500000,
      '2026-07-28',
      '2026-11-10',
      'Dewi Sartika',
      '081278903344',
      'posyandu.melati13ulu@gmail.com',
      'Lorong Keramat RT 12, Kel. 13 Ulu, Seberang Ulu II, Palembang',
      'Belum Mengumpulkan',
      '',
      '2026-11-12 08:15:00',
      1,
    );
    insertHistory.run(
      r4.lastInsertRowid,
      null,
      'Pengiriman Pengingat Tenggat',
      'Belum Mengumpulkan',
      'Pengingat WhatsApp dikirim karena batas waktu 10 Nov 2026 telah terlewati.',
      'Admin TJSL Divre III',
      '2026-11-12 08:15:00',
    );

    // 5. REG-CSR-KAI3-2026-0005 — Taman Baca Stasiun Kertapati (Mendekati Tenggat)
    const r5 = insertRecipient.run(
      'REG-CSR-KAI3-2026-0005',
      'TKN-2026-0005',
      'Taman Baca Masyarakat Kertapati',
      'Bantuan Sarana Meja Belajar & Pojok Baca Keluarga Pra-Sejahtera',
      'Pendidikan & Literasi',
      'PROP/CSR-KAI3/2026/018',
      2026,
      24000000,
      '2026-09-25',
      '2026-11-28',
      'Hendra Wijaya',
      '081274009911',
      'tbm.kertapati@gmail.com',
      'Jl. Kemas Rindo, Kertapati, Kota Palembang',
      'Belum Mengumpulkan',
      '',
      null,
      0,
    );
    insertHistory.run(
      r5.lastInsertRowid,
      null,
      'Registrasi Penerima Bantuan',
      'Belum Mengumpulkan',
      'Penyaluran dana bantuan CSR tahap II selesai dicairkan.',
      'Admin TJSL Divre III',
      '2026-09-25 09:00:00',
    );

    // 6. REG-CSR-KAI3-2026-0006 — Pondok Pesantren Nurul Huda Muara Enim (Belum Mengumpulkan - tenggat aman)
    const r6 = insertRecipient.run(
      'REG-CSR-KAI3-2026-0006',
      'TKN-2026-0006',
      'Pondok Pesantren Nurul Huda Muara Enim',
      'Pembangunan Sarana Air Bersih & Sanitasi Lingkungan',
      'Infrastruktur Sosial & Sanitasi',
      'PROP/CSR-KAI3/2026/029',
      2026,
      80000000,
      '2026-10-12',
      '2026-12-28',
      'Ustadz Fauzan Hakim',
      '081373458890',
      'sekretariat@nurulhudame.or.id',
      'Jl. Lintas Sumatera KM 11, Kab. Muara Enim, Sumatera Selatan',
      'Belum Mengumpulkan',
      '',
      null,
      0,
    );
    insertHistory.run(
      r6.lastInsertRowid,
      null,
      'Registrasi Penerima Bantuan',
      'Belum Mengumpulkan',
      'Bantuan pembangunan sarana sanitasi santri telah dicairkan.',
      'Admin TJSL Divre III',
      '2026-10-12 11:00:00',
    );

    // 7. REG-CSR-KAI3-2025-0014 — Arsip 2025 Terverifikasi
    const r7 = insertRecipient.run(
      'REG-CSR-KAI3-2025-0014',
      'TKN-2025-0014',
      'Kelompok Nelayan Tepian Musi',
      'Bantuan Perahu Fiber & Jaring Ramah Lingkungan',
      'Pemberdayaan Ekonomi Pesisir',
      'PROP/CSR-KAI3/2025/048',
      2025,
      55000000,
      '2025-07-12',
      '2025-10-15',
      'M. Yusuf Alamsyah',
      '081271440982',
      'nelayan.musi@gmail.com',
      'Kel. 3/4 Ulu, Tepian Sungai Musi, Kota Palembang',
      'Terverifikasi',
      'Arsip laporan tahun 2025 lengkap dan telah diaudit internal.',
      null,
      0,
    );
    const s7 = insertSubmission.run(
      r7.lastInsertRowid,
      'BKT-LPJ-KAI3-2025-0014',
      '014/LPJ-KNTM/X/2025',
      'Jumat',
      '2025-10-10',
      'Oktober',
      '2025',
      'Kelompok Nelayan Tepian Musi',
      'Kel. 3/4 Ulu, Tepian Sungai Musi, Kota Palembang',
      'M. Yusuf Alamsyah',
      'Ketua Kelompok',
      '081271440982',
      'nelayan.musi@gmail.com',
      'Pengadaan 4 unit perahu fiber dan 20 set jaring ramah lingkungan bagi anggota kelompok nelayan Tepian Musi.',
      28,
      55000000,
      100,
      0,
      'Palembang',
      '2025-10-10',
      1,
      SAMPLE_SIGNATURE_DATA_URL,
      0,
      '2025-10-10 13:18:00',
    );
    const s7Id = Number(s7.lastInsertRowid);
    insertExpense.run(s7Id, 'Perahu Fiber Kapasitas 500 kg', 4, 'Unit', 10500000, 42000000, 1);
    insertExpense.run(s7Id, 'Jaring Tangkap Ramah Lingkungan & Pelampung', 20, 'Set', 650000, 13000000, 2);
    const pdf7 = createSamplePdfBuffer(
      'Arsip LPJ 2025 - Kelompok Nelayan Tepian Musi',
      'No Bukti: BKT-LPJ-KAI3-2025-0014 | Realisasi 100%',
    );
    insertDocument.run(s7Id, 'LPJ utama', 'LPJ_Nelayan_Musi_2025.pdf', 'application/pdf', pdf7.length, pdf7);
    insertHistory.run(
      r7.lastInsertRowid,
      s7Id,
      'Verifikasi & Setujui LPJ',
      'Terverifikasi',
      'Arsip laporan tahun 2025 lengkap dan telah diaudit internal.',
      'Admin TJSL Divre III',
      '2025-10-14 16:00:00',
    );
  });

  tx();
}
