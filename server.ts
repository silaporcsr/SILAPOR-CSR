import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import dotenv from 'dotenv';
import {
  db,
  generateAccessToken,
  generateNextRegCode,
  generateReceiptNumber,
  generateSessionToken,
  hashPassword,
  initializeDatabase,
  verifyPassword,
} from './server/db.ts';
import {
  buildAttachmentDownloadFilename,
  calculateExpenseMetrics,
  computeMonitoringStatus,
  parseApplicantAccessInput,
  resolvePublicBaseUrl,
  validateLpjSubmission,
} from './src/utils/silaporLogic.ts';

dotenv.config();
initializeDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
  },
  fileFilter: (_req, file, cb) => {
    const allowedMime = [
      'application/pdf',
      'image/jpeg',
      'image/jpg',
      'image/pjpeg',
      'image/png',
      'image/x-png',
      'image/webp',
    ];
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExt = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'];
    if (allowedMime.includes(file.mimetype.toLowerCase()) && allowedExt.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Format dokumen harus PDF, JPG, JPEG, PNG, atau WEBP (maksimal 10 MB).'));
    }
  },
});

interface AuthenticatedRequest extends Request {
  admin?: {
    id: number;
    username: string;
    full_name: string;
    role: string;
    token: string;
  };
}

function getSystemSettings(): Record<string, unknown> & {
  custom_logos: string[];
  custom_logo_data_url: string;
} {
  const row = db.prepare('SELECT * FROM system_settings WHERE id = 1').get() as Record<string, unknown>;
  let customLogos: string[] = [];
  if (typeof row?.custom_logos_json === 'string' && row.custom_logos_json.trim()) {
    try {
      const parsed = JSON.parse(row.custom_logos_json);
      if (Array.isArray(parsed)) {
        customLogos = parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
      }
    } catch {
      customLogos = [];
    }
  }
  if (customLogos.length === 0 && typeof row?.custom_logo_data_url === 'string' && row.custom_logo_data_url.trim()) {
    customLogos = [row.custom_logo_data_url.trim()];
  }
  return {
    ...row,
    custom_logos: customLogos,
    custom_logo_data_url: customLogos[0] || '',
  };
}

function requireAdminAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Sesi admin tidak ditemukan. Silakan login terlebih dahulu.' });
    return;
  }

  const session = db
    .prepare(
      `SELECT s.token, s.expires_at, a.id, a.username, a.full_name, a.role
       FROM admin_sessions s
       JOIN admins a ON a.id = s.admin_id
       WHERE s.token = ?`,
    )
    .get(token) as
    | {
        token: string;
        expires_at: string;
        id: number;
        username: string;
        full_name: string;
        role: string;
      }
    | undefined;

  if (!session || new Date(session.expires_at).getTime() < Date.now()) {
    if (session) {
      db.prepare('DELETE FROM admin_sessions WHERE token = ?').run(token);
    }
    res.status(401).json({ error: 'Sesi admin telah kedaluwarsa. Silakan login kembali.' });
    return;
  }

  req.admin = {
    id: session.id,
    username: session.username,
    full_name: session.full_name,
    role: session.role,
    token: session.token,
  };
  next();
}

function loadApplicantBundle(regCode: string) {
  const recipient = db
    .prepare('SELECT * FROM recipients WHERE UPPER(reg_code) = UPPER(?)')
    .get(regCode) as Record<string, unknown> | undefined;

  if (!recipient) return null;

  const submission = db
    .prepare('SELECT * FROM lpj_submissions WHERE recipient_id = ?')
    .get(recipient.id) as Record<string, unknown> | undefined;

  const expenses = submission
    ? (db
        .prepare('SELECT * FROM lpj_expenses WHERE submission_id = ? ORDER BY sort_order ASC, id ASC')
        .all(submission.id) as Array<Record<string, unknown>>)
    : [];

  const documents = submission
    ? (db
        .prepare(
          'SELECT id, submission_id, category, notes, file_name, mime_type, file_size, created_at FROM lpj_documents WHERE submission_id = ? ORDER BY id DESC',
        )
        .all(submission.id) as Array<Record<string, unknown>>)
    : [];

  const history = db
    .prepare('SELECT * FROM verification_history WHERE recipient_id = ? ORDER BY created_at DESC, id DESC')
    .all(recipient.id) as Array<Record<string, unknown>>;

  const settings = getSystemSettings();

  return {
    recipient,
    submission: submission || null,
    expenses,
    documents,
    history,
    settings,
  };
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'SILAPOR CSR PT KAI Divre III Palembang' });
});

// Public settings & runtime domain helper
app.get('/api/public/settings', (req, res) => {
  const settings = getSystemSettings();
  const originHeader = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
  const publicBaseUrl = resolvePublicBaseUrl(
    originHeader,
    String(settings.custom_public_domain || ''),
    process.env.APP_URL || '',
  );
  res.json({
    settings,
    publicBaseUrl,
  });
});

// Applicant access verification (by reg_code, URL, or WhatsApp text)
app.post('/api/applicant/verify', (req, res) => {
  const rawInput = String(req.body?.input || '');
  const directReg = String(req.body?.regCode || '');
  const directToken = String(req.body?.token || '');

  const parsed = rawInput
    ? parseApplicantAccessInput(rawInput)
    : { regCode: directReg.trim().toUpperCase(), token: directToken.trim() };

  if (!parsed.regCode) {
    res.status(400).json({
      error:
        'Nomor Registrasi tidak terdeteksi. Masukkan kode seperti REG-CSR-KAI3-2026-0001 atau tempel pesan tautan WhatsApp lengkap.',
    });
    return;
  }

  const recipient = db
    .prepare('SELECT * FROM recipients WHERE UPPER(reg_code) = UPPER(?)')
    .get(parsed.regCode) as { reg_code: string; access_token: string; status: string } | undefined;

  if (!recipient) {
    res.status(404).json({
      error: `Nomor Registrasi "${parsed.regCode}" tidak terdaftar dalam database CSR PT KAI Divre III Palembang.`,
    });
    return;
  }

  const effectiveToken = parsed.token || directToken.trim();

  if (recipient.status === 'Perlu Revisi' && !effectiveToken && !req.body?.bypassTokenForAdmin) {
    res.status(403).json({
      error:
        'Laporan berstatus Perlu Revisi. Masukkan Token Akses resmi (misal TKN-2026-0003) pada kolom Token Akses atau tempel pesan WhatsApp lengkap.',
    });
    return;
  }

  if (effectiveToken && effectiveToken.toUpperCase() !== recipient.access_token.toUpperCase()) {
    res.status(403).json({
      error: 'Token akses pada tautan tidak cocok dengan Nomor Registrasi tersebut.',
    });
    return;
  }

  const bundle = loadApplicantBundle(recipient.reg_code);
  res.json(bundle);
});

app.get('/api/applicant/portal/:regCode', (req, res) => {
  const regCode = String(req.params.regCode || '').trim().toUpperCase();
  const token = String(req.query.token || '').trim();
  const bundle = loadApplicantBundle(regCode);

  if (!bundle) {
    res.status(404).json({ error: 'Data penerima bantuan tidak ditemukan.' });
    return;
  }

  if (token && token !== bundle.recipient.access_token) {
    res.status(403).json({ error: 'Token akses tautan tidak valid.' });
    return;
  }

  res.json(bundle);
});

app.post('/api/applicant/portal/:regCode/save', (req, res) => {
  const regCode = String(req.params.regCode || '').trim().toUpperCase();
  const recipient = db
    .prepare('SELECT * FROM recipients WHERE UPPER(reg_code) = UPPER(?)')
    .get(regCode) as
    | {
        id: number;
        reg_code: string;
        fiscal_year: number;
        grant_amount: number;
        status: string;
      }
    | undefined;

  if (!recipient) {
    res.status(404).json({ error: 'Nomor Registrasi penerima bantuan tidak ditemukan.' });
    return;
  }

  const isDraft = Boolean(req.body?.isDraft);
  const lpjNumber = String(req.body?.lpj_number || '').trim();
  const reportDay = String(req.body?.report_day || '').trim();
  const reportDate = String(req.body?.report_date || '').trim();
  const reportMonth = String(req.body?.report_month || '').trim();
  const reportYear = String(req.body?.report_year || '').trim();
  const organizationName = String(req.body?.organization_name || '').trim();
  const organizationAddress = String(req.body?.organization_address || '').trim();
  const picName = String(req.body?.pic_name || '').trim();
  const picPosition = String(req.body?.pic_position || '').trim();
  const picPhone = String(req.body?.pic_phone || '').trim();
  const picEmail = String(req.body?.pic_email || '').trim();
  const activitySummary = String(req.body?.activity_summary || '').trim();
  const beneficiaryCount = Math.max(0, Number(req.body?.beneficiary_count) || 0);
  const signPlace = String(req.body?.sign_place || 'Palembang').trim();
  const signDate = String(req.body?.sign_date || reportDate).trim();
  const statementAccepted = req.body?.statement_accepted ? 1 : 0;
  const signatureDataUrl = String(req.body?.signature_data_url || '').trim();
  const stampDataUrl = String(req.body?.stamp_data_url || '').trim();
  const orgLogoDataUrl = String(req.body?.org_logo_data_url || '').trim();
  const rawExpenses = Array.isArray(req.body?.expenses) ? req.body.expenses : [];

  if (orgLogoDataUrl.toLowerCase().startsWith('data:application/pdf')) {
    res.status(400).json({ error: 'Format PDF tidak diperbolehkan untuk logo lembaga. Unggah gambar PNG, JPG, WEBP, atau SVG.' });
    return;
  }
  if (stampDataUrl.toLowerCase().startsWith('data:application/pdf')) {
    res.status(400).json({ error: 'Format PDF tidak diperbolehkan untuk cap/stempel lembaga. Unggah gambar PNG, JPG, WEBP, atau SVG.' });
    return;
  }

  const cleanedExpenses = rawExpenses
    .map((item: Record<string, unknown>, index: number) => {
      const description = String(item.description || '').trim();
      const volume = Math.max(0, Number(item.volume) || 0);
      const unit = String(item.unit || 'Paket').trim() || 'Paket';
      const unit_price = Math.max(0, Math.round(Number(item.unit_price) || 0));
      const subtotal = Math.round(volume * unit_price);
      return {
        description,
        volume,
        unit,
        unit_price,
        subtotal,
        sort_order: index + 1,
      };
    })
    .filter((item: { description: string; subtotal: number }) => item.description.length > 0 || item.subtotal > 0);

  if (!isDraft) {
    const existingSubForDocs = db
      .prepare('SELECT id FROM lpj_submissions WHERE recipient_id = ?')
      .get(recipient.id) as { id: number } | undefined;
    const documentCount = existingSubForDocs
      ? (
          db
            .prepare('SELECT COUNT(*) as count FROM lpj_documents WHERE submission_id = ?')
            .get(existingSubForDocs.id) as { count: number }
        ).count
      : 0;

    const validation = validateLpjSubmission({
      lpjNumber,
      reportDate,
      reportDay,
      reportMonth,
      reportYear,
      beneficiaryCount,
      picName,
      picPosition,
      organizationName,
      picPhone,
      picEmail,
      organizationAddress,
      activitySummary,
      expenses: cleanedExpenses,
      documentCount,
      signPlace,
      signDate,
      statementAccepted: Boolean(statementAccepted),
      signatureDataUrl,
    });

    if (!validation.isValid) {
      res.status(400).json({ error: validation.firstError });
      return;
    }
  }

  const metrics = calculateExpenseMetrics(cleanedExpenses, recipient.grant_amount);

  const tx = db.transaction(() => {
    const existing = db
      .prepare('SELECT id, receipt_number FROM lpj_submissions WHERE recipient_id = ?')
      .get(recipient.id) as { id: number; receipt_number: string | null } | undefined;

    let submissionId: number;
    let receiptNumber = existing?.receipt_number || null;
    if (!isDraft && !receiptNumber) {
      receiptNumber = generateReceiptNumber(recipient.fiscal_year);
    }

    const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);

    if (existing) {
      db.prepare(
        `UPDATE lpj_submissions SET
          receipt_number = COALESCE(?, receipt_number),
          lpj_number = ?,
          report_day = ?,
          report_date = ?,
          report_month = ?,
          report_year = ?,
          organization_name = ?,
          organization_address = ?,
          pic_name = ?,
          pic_position = ?,
          pic_phone = ?,
          pic_email = ?,
          activity_summary = ?,
          beneficiary_count = ?,
          total_expenditure = ?,
          realization_pct = ?,
          remaining_funds = ?,
          sign_place = ?,
          sign_date = ?,
          statement_accepted = ?,
          signature_data_url = ?,
          stamp_data_url = ?,
          org_logo_data_url = ?,
          is_draft = ?,
          submitted_at = CASE WHEN ? = 0 THEN ? ELSE submitted_at END,
          updated_at = ?
        WHERE id = ?`,
      ).run(
        receiptNumber,
        lpjNumber,
        reportDay,
        reportDate,
        reportMonth,
        reportYear,
        organizationName,
        organizationAddress,
        picName,
        picPosition,
        picPhone,
        picEmail,
        activitySummary,
        beneficiaryCount,
        metrics.totalExpenditure,
        metrics.realizationPct,
        metrics.remainingFunds,
        signPlace,
        signDate,
        statementAccepted,
        signatureDataUrl,
        stampDataUrl,
        orgLogoDataUrl,
        isDraft ? 1 : 0,
        isDraft ? 1 : 0,
        nowIso,
        nowIso,
        existing.id,
      );
      submissionId = existing.id;
    } else {
      const inserted = db
        .prepare(
          `INSERT INTO lpj_submissions (
            recipient_id, receipt_number, lpj_number, report_day, report_date, report_month, report_year,
            organization_name, organization_address, pic_name, pic_position, pic_phone, pic_email,
            activity_summary, beneficiary_count, total_expenditure, realization_pct,
            remaining_funds, sign_place, sign_date, statement_accepted, signature_data_url, stamp_data_url, org_logo_data_url, is_draft, submitted_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          recipient.id,
          receiptNumber,
          lpjNumber,
          reportDay,
          reportDate,
          reportMonth,
          reportYear,
          organizationName,
          organizationAddress,
          picName,
          picPosition,
          picPhone,
          picEmail,
          activitySummary,
          beneficiaryCount,
          metrics.totalExpenditure,
          metrics.realizationPct,
          metrics.remainingFunds,
          signPlace,
          signDate,
          statementAccepted,
          signatureDataUrl,
          stampDataUrl,
          orgLogoDataUrl,
          isDraft ? 1 : 0,
          isDraft ? null : nowIso,
          nowIso,
        );
      submissionId = Number(inserted.lastInsertRowid);
    }

    db.prepare('DELETE FROM lpj_expenses WHERE submission_id = ?').run(submissionId);
    const insExp = db.prepare(
      'INSERT INTO lpj_expenses (submission_id, description, volume, unit, unit_price, subtotal, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    for (const exp of cleanedExpenses) {
      insExp.run(submissionId, exp.description, exp.volume, exp.unit, exp.unit_price, exp.subtotal, exp.sort_order);
    }

    if (!isDraft) {
      db.prepare("UPDATE recipients SET status = 'Menunggu Verifikasi', updated_at = ? WHERE id = ?").run(
        nowIso,
        recipient.id,
      );
      db.prepare(
        `INSERT INTO verification_history (recipient_id, submission_id, action, status_after, notes, actor_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        recipient.id,
        submissionId,
        'Pengiriman LPJ Pemohon',
        'Menunggu Verifikasi',
        `LPJ (${lpjNumber}) berhasil dikirim dengan nomor bukti ${receiptNumber}.`,
        `${picName || organizationName} (Pemohon)`,
        nowIso,
      );
    } else {
      db.prepare('UPDATE recipients SET updated_at = ? WHERE id = ?').run(nowIso, recipient.id);
    }
  });

  tx();
  res.json(loadApplicantBundle(recipient.reg_code));
});

app.post('/api/applicant/portal/:regCode/documents', (req, res) => {
  upload.array('files', 15)(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err.message || 'Gagal mengunggah file dokumen.' });
      return;
    }

    const regCode = String(req.params.regCode || '').trim().toUpperCase();
    const category = String(req.body?.category || 'Dokumen Lainnya').trim();
    const docNotes = String(req.body?.notes || '').trim();
    const files = (req.files as Express.Multer.File[]) || [];

    if (files.length === 0) {
      res.status(400).json({ error: 'Pilih minimal satu file PDF/JPG/PNG untuk diunggah.' });
      return;
    }

    const recipient = db
      .prepare('SELECT * FROM recipients WHERE UPPER(reg_code) = UPPER(?)')
      .get(regCode) as
      | {
          id: number;
          organization_name: string;
          address: string;
          pic_name: string;
          pic_phone: string;
          pic_email: string;
          grant_amount: number;
        }
      | undefined;

    if (!recipient) {
      res.status(404).json({ error: 'Nomor Registrasi tidak ditemukan.' });
      return;
    }

    let submission = db
      .prepare('SELECT id FROM lpj_submissions WHERE recipient_id = ?')
      .get(recipient.id) as { id: number } | undefined;

    if (!submission) {
      const inserted = db
        .prepare(
          `INSERT INTO lpj_submissions (
            recipient_id, organization_name, organization_address, pic_name, pic_phone, pic_email,
            remaining_funds, is_draft
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        )
        .run(
          recipient.id,
          recipient.organization_name,
          recipient.address,
          recipient.pic_name,
          recipient.pic_phone,
          recipient.pic_email,
          recipient.grant_amount,
        );
      submission = { id: Number(inserted.lastInsertRowid) };
    }

    const insertDoc = db.prepare(
      `INSERT INTO lpj_documents (submission_id, category, notes, file_name, mime_type, file_size, file_data)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );

    const tx = db.transaction(() => {
      for (const file of files) {
        insertDoc.run(submission!.id, category, docNotes, file.originalname, file.mimetype, file.size, file.buffer);
      }
    });
    tx();

    const documents = db
      .prepare(
        'SELECT id, submission_id, category, notes, file_name, mime_type, file_size, created_at FROM lpj_documents WHERE submission_id = ? ORDER BY id DESC',
      )
      .all(submission.id);

    res.json({ documents });
  });
});

app.delete('/api/applicant/portal/:regCode/documents/:docId', (req, res) => {
  const regCode = String(req.params.regCode || '').trim().toUpperCase();
  const docId = Number(req.params.docId);

  const recipient = db
    .prepare('SELECT id FROM recipients WHERE UPPER(reg_code) = UPPER(?)')
    .get(regCode) as { id: number } | undefined;

  if (!recipient) {
    res.status(404).json({ error: 'Nomor Registrasi tidak ditemukan.' });
    return;
  }

  const submission = db
    .prepare('SELECT id FROM lpj_submissions WHERE recipient_id = ?')
    .get(recipient.id) as { id: number } | undefined;

  if (!submission) {
    res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
    return;
  }

  db.prepare('DELETE FROM lpj_documents WHERE id = ? AND submission_id = ?').run(docId, submission.id);

  const documents = db
    .prepare(
      'SELECT id, submission_id, category, notes, file_name, mime_type, file_size, created_at FROM lpj_documents WHERE submission_id = ? ORDER BY id DESC',
    )
    .all(submission.id);

  res.json({ documents });
});

app.get('/api/documents/:docId/download', (req, res) => {
  const docId = Number(req.params.docId);
  const doc = db
    .prepare(
      `SELECT d.file_name, d.mime_type, d.file_data, r.program_name
       FROM lpj_documents d
       LEFT JOIN lpj_submissions s ON s.id = d.submission_id
       LEFT JOIN recipients r ON r.id = s.recipient_id
       WHERE d.id = ?`,
    )
    .get(docId) as
    | { file_name: string; mime_type: string; file_data: Buffer; program_name: string | null }
    | undefined;

  if (!doc) {
    res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
    return;
  }

  const forceDownload = req.query.download === '1';
  const safeName = buildAttachmentDownloadFilename(doc.file_name, doc.program_name);
  res.setHeader('Content-Type', doc.mime_type);
  res.setHeader(
    'Content-Disposition',
    `${forceDownload ? 'attachment' : 'inline'}; filename="${safeName}"`,
  );
  res.send(doc.file_data);
});

// ======================== ADMIN AUTH & ENDPOINTS ========================

app.post('/api/admin/login', (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');

  if (!username || !password) {
    res.status(400).json({ error: 'Username dan password wajib diisi.' });
    return;
  }

  const admin = db.prepare('SELECT * FROM admins WHERE username = ?').get(username) as
    | {
        id: number;
        username: string;
        password_hash: string;
        salt: string;
        full_name: string;
        role: string;
      }
    | undefined;

  if (!admin || !verifyPassword(password, admin.password_hash, admin.salt)) {
    res.status(401).json({ error: 'Username atau password admin tidak sesuai.' });
    return;
  }

  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO admin_sessions (token, admin_id, expires_at) VALUES (?, ?, ?)').run(
    token,
    admin.id,
    expiresAt,
  );

  res.json({
    token,
    admin: {
      id: admin.id,
      username: admin.username,
      full_name: admin.full_name,
      role: admin.role,
    },
  });
});

app.get('/api/admin/me', requireAdminAuth, (req: AuthenticatedRequest, res) => {
  res.json({ admin: req.admin });
});

app.post('/api/admin/logout', requireAdminAuth, (req: AuthenticatedRequest, res) => {
  if (req.admin?.token) {
    db.prepare('DELETE FROM admin_sessions WHERE token = ?').run(req.admin.token);
  }
  res.json({ ok: true });
});

app.get('/api/admin/dashboard', requireAdminAuth, (_req: AuthenticatedRequest, res) => {
  const settings = getSystemSettings();
  const threshold = Number(settings.deadline_warning_days) || 14;

  const recipients = db
    .prepare(
      `SELECT r.*,
        s.id as submission_id,
        s.receipt_number,
        s.lpj_number,
        s.total_expenditure,
        s.realization_pct,
        s.remaining_funds,
        s.is_draft,
        s.submitted_at,
        (SELECT COUNT(*) FROM lpj_documents d WHERE d.submission_id = s.id) as document_count
      FROM recipients r
      LEFT JOIN lpj_submissions s ON s.recipient_id = r.id
      ORDER BY r.fiscal_year DESC, r.id DESC`,
    )
    .all() as Array<
    Record<string, unknown> & {
      status?: string;
      deadline_date?: string;
      grant_amount?: number;
      total_expenditure?: number | null;
    }
  >;

  const enriched = recipients.map((rec) => {
    const monitoring = computeMonitoringStatus(
      {
        status: String(rec.status || 'Belum Mengumpulkan'),
        deadline_date: String(rec.deadline_date || ''),
      },
      threshold,
    );
    return {
      ...rec,
      monitoring_status: monitoring.category,
      days_remaining: monitoring.daysRemaining,
    };
  });

  const history = db
    .prepare(
      `SELECT h.*, r.reg_code, r.organization_name
       FROM verification_history h
       JOIN recipients r ON r.id = h.recipient_id
       ORDER BY h.created_at DESC, h.id DESC
       LIMIT 20`,
    )
    .all();

  const totalGrant = enriched.reduce((sum, r) => sum + (Number(r.grant_amount) || 0), 0);
  const totalRealized = enriched.reduce((sum, r) => sum + (Number(r.total_expenditure) || 0), 0);

  const counts = {
    total: enriched.length,
    belumMengumpulkan: enriched.filter((r) => r.monitoring_status === 'Belum Mengumpulkan').length,
    mendekatiTenggat: enriched.filter((r) => r.monitoring_status === 'Mendekati Tenggat').length,
    terlambat: enriched.filter((r) => r.monitoring_status === 'Terlambat').length,
    perluRevisi: enriched.filter((r) => r.monitoring_status === 'Perlu Revisi').length,
    menungguVerifikasi: enriched.filter((r) => r.monitoring_status === 'Menunggu Verifikasi').length,
    terverifikasi: enriched.filter((r) => r.monitoring_status === 'Terverifikasi').length,
    totalGrant,
    totalRealized,
  };

  res.json({
    counts,
    recipients: enriched,
    recentHistory: history,
    settings,
  });
});

app.post('/api/admin/recipients', requireAdminAuth, (req: AuthenticatedRequest, res) => {
  const organizationName = String(req.body?.organization_name || '').trim();
  const programName = String(req.body?.program_name || '').trim();
  const sector = String(req.body?.sector || '').trim();
  const proposalNumber = String(req.body?.proposal_number || '').trim();
  const fiscalYear = Number(req.body?.fiscal_year) || new Date().getFullYear();
  const grantAmount = Math.max(0, Math.round(Number(req.body?.grant_amount) || 0));
  const disbursementDate = String(req.body?.disbursement_date || '').trim();
  const deadlineDate = String(req.body?.deadline_date || '').trim();
  const picName = String(req.body?.pic_name || '').trim();
  const picPosition = String(req.body?.pic_position || 'Penanggung Jawab').trim() || 'Penanggung Jawab';
  const picPhone = String(req.body?.pic_phone || '').trim();
  const picEmail = String(req.body?.pic_email || '').trim();
  const address = String(req.body?.address || '').trim();

  if (!organizationName || !programName || !proposalNumber || !deadlineDate || !picName || !picPhone) {
    res.status(400).json({
      error: 'Nama Lembaga, Nama Program, Nomor Proposal, Batas Waktu LPJ, Nama PIC, dan No. HP PIC wajib diisi.',
    });
    return;
  }

  const regCode = generateNextRegCode(fiscalYear);
  const accessToken = generateAccessToken(fiscalYear);
  const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);

  const inserted = db
    .prepare(
      `INSERT INTO recipients (
        reg_code, access_token, organization_name, program_name, sector,
        proposal_number, fiscal_year, grant_amount, disbursement_date, deadline_date,
        pic_name, pic_position, pic_phone, pic_email, address, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Belum Mengumpulkan', ?, ?)`,
    )
    .run(
      regCode,
      accessToken,
      organizationName,
      programName,
      sector || 'Sosial & Pemberdayaan',
      proposalNumber,
      fiscalYear,
      grantAmount,
      disbursementDate || nowIso.slice(0, 10),
      deadlineDate,
      picName,
      picPosition,
      picPhone,
      picEmail,
      address,
      nowIso,
      nowIso,
    );

  const recipientId = Number(inserted.lastInsertRowid);
  db.prepare(
    `INSERT INTO verification_history (recipient_id, submission_id, action, status_after, notes, actor_name, created_at)
     VALUES (?, NULL, 'Tambah Penerima Bantuan', 'Belum Mengumpulkan', ?, ?, ?)`,
  ).run(
    recipientId,
    `Nomor registrasi ${regCode} dibuat untuk ${organizationName}.`,
    req.admin?.full_name || 'Admin CSR',
    nowIso,
  );

  const created = db.prepare('SELECT * FROM recipients WHERE id = ?').get(recipientId);
  res.status(201).json({ recipient: created });
});

app.put('/api/admin/recipients/:id', requireAdminAuth, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM recipients WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Data penerima bantuan tidak ditemukan.' });
    return;
  }

  const organizationName = String(req.body?.organization_name || existing.organization_name).trim();
  const programName = String(req.body?.program_name || existing.program_name).trim();
  const sector = String(req.body?.sector || existing.sector).trim();
  const proposalNumber = String(req.body?.proposal_number || existing.proposal_number).trim();
  const fiscalYear = Number(req.body?.fiscal_year) || Number(existing.fiscal_year);
  const grantAmount = Math.max(0, Math.round(Number(req.body?.grant_amount ?? existing.grant_amount)));
  const disbursementDate = String(req.body?.disbursement_date || existing.disbursement_date).trim();
  const deadlineDate = String(req.body?.deadline_date || existing.deadline_date).trim();
  const picName = String(req.body?.pic_name || existing.pic_name).trim();
  const picPosition = String(req.body?.pic_position ?? existing.pic_position ?? 'Penanggung Jawab').trim() || 'Penanggung Jawab';
  const picPhone = String(req.body?.pic_phone || existing.pic_phone).trim();
  const picEmail = String(req.body?.pic_email ?? existing.pic_email).trim();
  const address = String(req.body?.address ?? existing.address).trim();
  const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);

  db.prepare(
    `UPDATE recipients SET
      organization_name = ?, program_name = ?, sector = ?, proposal_number = ?,
      fiscal_year = ?, grant_amount = ?, disbursement_date = ?, deadline_date = ?,
      pic_name = ?, pic_position = ?, pic_phone = ?, pic_email = ?, address = ?, updated_at = ?
    WHERE id = ?`,
  ).run(
    organizationName,
    programName,
    sector,
    proposalNumber,
    fiscalYear,
    grantAmount,
    disbursementDate,
    deadlineDate,
    picName,
    picPosition,
    picPhone,
    picEmail,
    address,
    nowIso,
    id,
  );

  const updated = db.prepare('SELECT * FROM recipients WHERE id = ?').get(id);
  res.json({ recipient: updated });
});

app.delete('/api/admin/recipients/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const result = db.prepare('DELETE FROM recipients WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Data penerima bantuan tidak ditemukan.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/admin/recipients/:id/remind', requireAdminAuth, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const recipient = db.prepare('SELECT * FROM recipients WHERE id = ?').get(id) as
    | { id: number; status: string; organization_name: string }
    | undefined;
  if (!recipient) {
    res.status(404).json({ error: 'Data penerima bantuan tidak ditemukan.' });
    return;
  }

  const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const channel = String(req.body?.channel || 'WhatsApp');

  db.prepare('UPDATE recipients SET reminder_sent_at = ?, reminder_count = reminder_count + 1 WHERE id = ?').run(
    nowIso,
    id,
  );
  db.prepare(
    `INSERT INTO verification_history (recipient_id, submission_id, action, status_after, notes, actor_name, created_at)
     VALUES (?, NULL, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    `Pengingat Tenggat (${channel})`,
    recipient.status,
    `Pengingat pelaporan LPJ dikirim kepada ${recipient.organization_name} melalui ${channel}.`,
    req.admin?.full_name || 'Admin CSR',
    nowIso,
  );

  const updated = db.prepare('SELECT * FROM recipients WHERE id = ?').get(id);
  res.json({ recipient: updated });
});

app.get('/api/admin/submissions/:recipientId', requireAdminAuth, (req, res) => {
  const recipientId = Number(req.params.recipientId);
  const recipient = db.prepare('SELECT * FROM recipients WHERE id = ?').get(recipientId) as
    | { reg_code: string }
    | undefined;

  if (!recipient) {
    res.status(404).json({ error: 'Penerima bantuan tidak ditemukan.' });
    return;
  }

  res.json(loadApplicantBundle(recipient.reg_code));
});

app.post('/api/admin/submissions/:recipientId/verify', requireAdminAuth, (req: AuthenticatedRequest, res) => {
  const recipientId = Number(req.params.recipientId);
  const decision = String(req.body?.decision || ''); // 'approve' | 'revision'
  const notes = String(req.body?.notes || '').trim();

  const recipient = db.prepare('SELECT * FROM recipients WHERE id = ?').get(recipientId) as
    | { id: number; reg_code: string }
    | undefined;
  if (!recipient) {
    res.status(404).json({ error: 'Penerima bantuan tidak ditemukan.' });
    return;
  }

  if (decision !== 'approve' && decision !== 'revision') {
    res.status(400).json({ error: 'Keputusan verifikasi tidak valid.' });
    return;
  }

  if (decision === 'revision' && !notes) {
    res.status(400).json({ error: 'Catatan revisi wajib diisi saat meminta perbaikan LPJ.' });
    return;
  }

  const submission = db
    .prepare('SELECT id FROM lpj_submissions WHERE recipient_id = ?')
    .get(recipientId) as { id: number } | undefined;

  const newStatus = decision === 'approve' ? 'Terverifikasi' : 'Perlu Revisi';
  const actionLabel = decision === 'approve' ? 'Verifikasi Disetujui' : 'Permintaan Revisi Admin';
  const defaultNote =
    decision === 'approve'
      ? 'LPJ dan seluruh dokumen pendukung dinyatakan lengkap dan sesuai.'
      : notes;
  const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);

  const tx = db.transaction(() => {
    db.prepare('UPDATE recipients SET status = ?, admin_notes = ?, updated_at = ? WHERE id = ?').run(
      newStatus,
      notes || (decision === 'approve' ? defaultNote : ''),
      nowIso,
      recipientId,
    );

    if (submission && decision === 'revision') {
      db.prepare('UPDATE lpj_submissions SET is_draft = 1, updated_at = ? WHERE id = ?').run(nowIso, submission.id);
    }

    db.prepare(
      `INSERT INTO verification_history (recipient_id, submission_id, action, status_after, notes, actor_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      recipientId,
      submission?.id || null,
      actionLabel,
      newStatus,
      notes || defaultNote,
      req.admin?.full_name || 'Admin CSR',
      nowIso,
    );
  });

  tx();
  res.json(loadApplicantBundle(recipient.reg_code));
});

app.get('/api/admin/archive', requireAdminAuth, (req, res) => {
  const yearFilter = req.query.year ? Number(req.query.year) : null;
  const statusFilter = String(req.query.status || '').trim();
  const search = String(req.query.search || '').trim().toLowerCase();

  let query = `
    SELECT r.*,
      s.id as submission_id,
      s.receipt_number,
      s.lpj_number,
      s.report_date,
      s.total_expenditure,
      s.realization_pct,
      s.remaining_funds,
      s.submitted_at
    FROM recipients r
    LEFT JOIN lpj_submissions s ON s.recipient_id = r.id
    WHERE 1=1
  `;
  const params: Array<string | number> = [];

  if (yearFilter && Number.isFinite(yearFilter)) {
    query += ' AND r.fiscal_year = ?';
    params.push(yearFilter);
  }
  if (statusFilter && statusFilter !== 'all') {
    query += ' AND r.status = ?';
    params.push(statusFilter);
  }
  query += ' ORDER BY r.fiscal_year DESC, r.id DESC';

  const rows = db.prepare(query).all(...params) as Array<Record<string, unknown>>;
  const filtered = rows.filter((row) => {
    if (!search) return true;
    const hay = [
      row.reg_code,
      row.organization_name,
      row.program_name,
      row.proposal_number,
      row.lpj_number,
      row.receipt_number,
      row.sector,
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(search);
  });

  const withDocs = filtered.map((row) => {
    const docs = row.submission_id
      ? db
          .prepare(
            'SELECT id, category, notes, file_name, mime_type, file_size, created_at FROM lpj_documents WHERE submission_id = ? ORDER BY id ASC',
          )
          .all(row.submission_id)
      : [];
    return { ...row, documents: docs };
  });

  const years = (
    db.prepare('SELECT DISTINCT fiscal_year FROM recipients ORDER BY fiscal_year DESC').all() as Array<{
      fiscal_year: number;
    }>
  ).map((y) => y.fiscal_year);

  res.json({ items: withDocs, years });
});

app.put('/api/admin/settings', requireAdminAuth, (req, res) => {
  const current = getSystemSettings() as Record<string, unknown> & { custom_logos?: string[] };
  const agencyName = String(req.body?.agency_name ?? current.agency_name).trim();
  const divisionName = String(req.body?.division_name ?? current.division_name).trim();
  const officeAddress = String(req.body?.office_address ?? current.office_address).trim();
  const officeEmail = String(req.body?.office_email ?? current.office_email).trim();
  const officePhone = String(req.body?.office_phone ?? current.office_phone).trim();
  const customPublicDomain = String(req.body?.custom_public_domain ?? current.custom_public_domain).trim();
  const deadlineWarningDays = Math.max(1, Math.min(90, Number(req.body?.deadline_warning_days ?? 14)));

  let nextLogos: string[] = Array.isArray(current.custom_logos) ? current.custom_logos : [];
  if (Array.isArray(req.body?.custom_logos)) {
    nextLogos = req.body.custom_logos
      .filter((item: unknown): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, 6);
  } else if (req.body?.custom_logo_data_url !== undefined) {
    const single = String(req.body.custom_logo_data_url || '').trim();
    nextLogos = single ? [single] : [];
  }

  for (const logoUrl of nextLogos) {
    const lower = logoUrl.toLowerCase();
    if (lower.startsWith('data:application/pdf') || lower.endsWith('.pdf')) {
      res.status(400).json({ error: 'Format PDF tidak diperbolehkan untuk logo. Gunakan berkas gambar (PNG, JPG, WEBP, SVG, dll).' });
      return;
    }
  }

  const customLogoDataUrl = nextLogos[0] || '';
  const customLogosJson = JSON.stringify(nextLogos);
  const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);

  if (customPublicDomain.toLowerCase().includes('ai.studio')) {
    res.status(400).json({ error: 'Domain publik kustom tidak boleh menggunakan domain ai.studio.' });
    return;
  }

  db.prepare(
    `UPDATE system_settings SET
      agency_name = ?, division_name = ?, office_address = ?, office_email = ?,
      office_phone = ?, custom_public_domain = ?, deadline_warning_days = ?,
      custom_logo_data_url = ?, custom_logos_json = ?, updated_at = ?
    WHERE id = 1`,
  ).run(
    agencyName,
    divisionName,
    officeAddress,
    officeEmail,
    officePhone,
    customPublicDomain,
    deadlineWarningDays,
    customLogoDataUrl,
    customLogosJson,
    nowIso,
  );

  res.json({ settings: getSystemSettings() });
});

app.put('/api/admin/password', requireAdminAuth, (req: AuthenticatedRequest, res) => {
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');

  if (!currentPassword || newPassword.length < 6) {
    res.status(400).json({ error: 'Password baru minimal 6 karakter dan password lama wajib diisi.' });
    return;
  }

  const admin = db.prepare('SELECT * FROM admins WHERE id = ?').get(req.admin!.id) as {
    id: number;
    password_hash: string;
    salt: string;
  };

  if (!verifyPassword(currentPassword, admin.password_hash, admin.salt)) {
    res.status(400).json({ error: 'Password saat ini tidak sesuai.' });
    return;
  }

  const { hash, salt } = hashPassword(newPassword);
  db.prepare('UPDATE admins SET password_hash = ?, salt = ? WHERE id = ?').run(hash, salt, admin.id);
  res.json({ ok: true });
});

app.get('/api/admin/backup', requireAdminAuth, (_req, res) => {
  const settings = db.prepare('SELECT * FROM system_settings').all();
  const recipients = db.prepare('SELECT * FROM recipients').all();
  const submissions = db.prepare('SELECT * FROM lpj_submissions').all();
  const expenses = db.prepare('SELECT * FROM lpj_expenses').all();
  const docsRaw = db.prepare('SELECT * FROM lpj_documents').all() as Array<
    Record<string, unknown> & { file_data: Buffer }
  >;
  const documents = docsRaw.map((doc) => ({
    ...doc,
    file_data_base64: Buffer.isBuffer(doc.file_data) ? doc.file_data.toString('base64') : '',
    file_data: undefined,
  }));
  const verificationHistory = db.prepare('SELECT * FROM verification_history').all();

  res.json({
    exportedAt: new Date().toISOString(),
    app: 'SILAPOR CSR PT KAI Divre III Palembang',
    version: 1,
    data: {
      system_settings: settings,
      recipients,
      lpj_submissions: submissions,
      lpj_expenses: expenses,
      lpj_documents: documents,
      verification_history: verificationHistory,
    },
  });
});

app.post('/api/admin/restore', requireAdminAuth, (req, res) => {
  const payload = req.body?.data;
  if (!payload || !Array.isArray(payload.recipients)) {
    res.status(400).json({ error: 'Format file backup JSON tidak valid.' });
    return;
  }

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM verification_history').run();
    db.prepare('DELETE FROM lpj_documents').run();
    db.prepare('DELETE FROM lpj_expenses').run();
    db.prepare('DELETE FROM lpj_submissions').run();
    db.prepare('DELETE FROM recipients').run();

    if (Array.isArray(payload.system_settings) && payload.system_settings.length > 0) {
      const s = payload.system_settings[0];
      const restoredLogos =
        typeof s.custom_logos_json === 'string' && s.custom_logos_json.trim()
          ? s.custom_logos_json
          : s.custom_logo_data_url
            ? JSON.stringify([s.custom_logo_data_url])
            : '[]';
      db.prepare(
        `UPDATE system_settings SET
          agency_name = ?, division_name = ?, office_address = ?, office_email = ?,
          office_phone = ?, custom_public_domain = ?, deadline_warning_days = ?,
          custom_logo_data_url = ?, custom_logos_json = ?, updated_at = ?
        WHERE id = 1`,
      ).run(
        s.agency_name || 'PT Kereta Api Indonesia (Persero)',
        s.division_name || 'Divisi Regional III Palembang',
        s.office_address || '',
        s.office_email || '',
        s.office_phone || '',
        s.custom_public_domain || '',
        Number(s.deadline_warning_days) || 14,
        s.custom_logo_data_url || '',
        restoredLogos,
        s.updated_at || new Date().toISOString(),
      );
    }

    const insRec = db.prepare(`
      INSERT INTO recipients (
        id, reg_code, access_token, organization_name, program_name, sector,
        proposal_number, fiscal_year, grant_amount, disbursement_date, deadline_date,
        pic_name, pic_position, pic_phone, pic_email, address, status, admin_notes,
        reminder_sent_at, reminder_count, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of payload.recipients) {
      insRec.run(
        r.id,
        r.reg_code,
        r.access_token,
        r.organization_name,
        r.program_name,
        r.sector,
        r.proposal_number,
        r.fiscal_year,
        r.grant_amount,
        r.disbursement_date,
        r.deadline_date,
        r.pic_name,
        r.pic_position || 'Penanggung Jawab',
        r.pic_phone,
        r.pic_email || '',
        r.address || '',
        r.status || 'Belum Mengumpulkan',
        r.admin_notes || '',
        r.reminder_sent_at || null,
        r.reminder_count || 0,
        r.created_at || new Date().toISOString(),
        r.updated_at || new Date().toISOString(),
      );
    }

    const insSub = db.prepare(`
      INSERT INTO lpj_submissions (
        id, recipient_id, receipt_number, lpj_number, report_day, report_date, report_month, report_year,
        organization_name, organization_address, pic_name, pic_position, pic_phone, pic_email,
        activity_summary, beneficiary_count, total_expenditure, realization_pct,
        remaining_funds, sign_place, sign_date, statement_accepted, signature_data_url,
        stamp_data_url, org_logo_data_url, is_draft, submitted_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const s of payload.lpj_submissions || []) {
      insSub.run(
        s.id,
        s.recipient_id,
        s.receipt_number || null,
        s.lpj_number || '',
        s.report_day || '',
        s.report_date || '',
        s.report_month || '',
        s.report_year || '',
        s.organization_name || '',
        s.organization_address || '',
        s.pic_name || '',
        s.pic_position || '',
        s.pic_phone || '',
        s.pic_email || '',
        s.activity_summary || '',
        s.beneficiary_count || 0,
        s.total_expenditure || 0,
        s.realization_pct || 0,
        s.remaining_funds || 0,
        s.sign_place || 'Palembang',
        s.sign_date || '',
        s.statement_accepted || 0,
        s.signature_data_url || '',
        s.stamp_data_url || '',
        s.org_logo_data_url || '',
        s.is_draft ?? 1,
        s.submitted_at || null,
        s.updated_at || new Date().toISOString(),
      );
    }

    const insExp = db.prepare(
      'INSERT INTO lpj_expenses (id, submission_id, description, volume, unit, unit_price, subtotal, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    );
    for (const e of payload.lpj_expenses || []) {
      insExp.run(
        e.id,
        e.submission_id,
        e.description,
        e.volume,
        e.unit || 'Paket',
        e.unit_price,
        e.subtotal,
        e.sort_order || 0,
      );
    }

    const insDoc = db.prepare(
      'INSERT INTO lpj_documents (id, submission_id, category, notes, file_name, mime_type, file_size, file_data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    for (const d of payload.lpj_documents || []) {
      const buf = Buffer.from(String(d.file_data_base64 || ''), 'base64');
      insDoc.run(
        d.id,
        d.submission_id,
        d.category,
        d.notes || '',
        d.file_name,
        d.mime_type,
        d.file_size || buf.length,
        buf,
        d.created_at || new Date().toISOString(),
      );
    }

    const insHist = db.prepare(
      'INSERT INTO verification_history (id, recipient_id, submission_id, action, status_after, notes, actor_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    );
    for (const h of payload.verification_history || []) {
      insHist.run(
        h.id,
        h.recipient_id,
        h.submission_id || null,
        h.action,
        h.status_after,
        h.notes || '',
        h.actor_name,
        h.created_at || new Date().toISOString(),
      );
    }
  });

  tx();
  res.json({ ok: true });
});

// ======================== VITE DEV / PROD STATIC SERVER ========================

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SILAPOR CSR server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SILAPOR CSR server:', err);
  process.exit(1);
});
