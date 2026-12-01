import { Router, Request, Response } from 'express';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { sql } from 'drizzle-orm';
import { Server } from 'socket.io';
import { db, dbService } from '../db/index.js';
import { requireAuth, authUserId } from '../middleware/auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.resolve(__dirname, '../../../uploads');
const chunksDir = path.resolve(__dirname, '../../../uploads/.chunks');

if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
if (!fs.existsSync(chunksDir)) fs.mkdirSync(chunksDir, { recursive: true });

export interface PlatformGroup {
  id: string;
  name: string;
  description: string;
  invite_code: string;
  owner_id: string;
  max_members: number;
  is_broadcast: boolean;
  member_count?: number;
  my_role?: string;
  created_at: number;
}

export interface ScheduledMessageRecord {
  id: string;
  sender_id: string;
  sender_username: string;
  channel_id: string | null;
  dm_recipient_id: string | null;
  content: string;
  send_at: number;
  is_silent: boolean;
  status: string;
  created_at: number;
}

const MAX_STANDARD_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB
const MAX_PRO_BYTES = 4 * 1024 * 1024 * 1024; // 4 GB tier

let schemaInitialized = false;
export async function ensurePlatformTables(): Promise<void> {
  if (schemaInitialized) return;
  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS platform_groups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      invite_code TEXT UNIQUE NOT NULL,
      owner_id TEXT NOT NULL,
      max_members INTEGER NOT NULL DEFAULT 100,
      is_broadcast BOOLEAN NOT NULL DEFAULT FALSE,
      created_at BIGINT NOT NULL
    );
  `));
  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS platform_group_members (
      group_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      joined_at BIGINT NOT NULL,
      PRIMARY KEY (group_id, user_id)
    );
  `));
  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS scheduled_messages (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL,
      sender_username TEXT NOT NULL,
      channel_id TEXT,
      dm_recipient_id TEXT,
      content TEXT NOT NULL,
      send_at BIGINT NOT NULL,
      is_silent BOOLEAN NOT NULL DEFAULT FALSE,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at BIGINT NOT NULL
    );
  `));
  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS user_security_settings (
      user_id TEXT PRIMARY KEY,
      app_lock_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      app_lock_hash TEXT,
      two_fa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      two_fa_pin_hash TEXT,
      city TEXT NOT NULL DEFAULT 'Vasai-Virar',
      discoverable BOOLEAN NOT NULL DEFAULT TRUE,
      pro_storage_tier BOOLEAN NOT NULL DEFAULT FALSE,
      public_key_jwk TEXT,
      updated_at BIGINT NOT NULL
    );
  `));
  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS user_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      device_name TEXT NOT NULL,
      user_agent TEXT NOT NULL,
      ip_address TEXT NOT NULL,
      last_active_at BIGINT NOT NULL,
      created_at BIGINT NOT NULL,
      is_revoked BOOLEAN NOT NULL DEFAULT FALSE
    );
  `));
  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS chunked_uploads (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      total_size BIGINT NOT NULL,
      chunk_size INTEGER NOT NULL,
      total_chunks INTEGER NOT NULL,
      uploaded_chunks TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'uploading',
      final_url TEXT,
      created_at BIGINT NOT NULL
    );
  `));
  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS platform_polls (
      id TEXT PRIMARY KEY,
      channel_id TEXT,
      dm_recipient_id TEXT,
      creator_id TEXT NOT NULL,
      question TEXT NOT NULL,
      options_json TEXT NOT NULL,
      is_multiple BOOLEAN NOT NULL DEFAULT FALSE,
      is_anonymous BOOLEAN NOT NULL DEFAULT FALSE,
      is_quiz BOOLEAN NOT NULL DEFAULT FALSE,
      correct_option_index INTEGER,
      explanation TEXT DEFAULT '',
      created_at BIGINT NOT NULL
    );
  `));
  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS platform_poll_votes (
      poll_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      option_indices_json TEXT NOT NULL,
      voted_at BIGINT NOT NULL,
      PRIMARY KEY (poll_id, user_id)
    );
  `));
  await db.execute(sql.raw(`
    CREATE TABLE IF NOT EXISTS user_privacy_settings (
      user_id TEXT PRIMARY KEY,
      last_seen TEXT NOT NULL DEFAULT 'everyone',
      profile_photo TEXT NOT NULL DEFAULT 'everyone',
      who_can_dm TEXT NOT NULL DEFAULT 'everyone',
      who_can_call TEXT NOT NULL DEFAULT 'everyone',
      updated_at BIGINT NOT NULL
    );
  `));
  schemaInitialized = true;
}

function hashSecret(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function normalizeRows<T>(rows: unknown[]): T[] {
  return rows.map((r) => {
    const obj = r as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(obj).map(([k, v]) => [
        k,
        k.endsWith('_at') && typeof v === 'string' ? Number(v) : v,
      ])
    ) as T;
  });
}

// Background scheduler for delivering scheduled messages
let schedulerStarted = false;
export function startScheduledMessageDispatcher(io: Server): void {
  if (schedulerStarted) return;
  schedulerStarted = true;
  setInterval(async () => {
    try {
      await ensurePlatformTables();
      const now = Date.now();
      const result = await db.execute(
        sql`SELECT * FROM scheduled_messages WHERE status = 'pending' AND send_at <= ${now} ORDER BY send_at ASC LIMIT 20`
      );
      const due = normalizeRows<ScheduledMessageRecord>(result.rows);
      for (const item of due) {
        const msg = await dbService.createMessage({
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          channelId: item.channel_id,
          dmRecipientId: item.dm_recipient_id,
          senderId: item.sender_id,
          senderUsername: item.sender_username,
          content: item.content,
        });
        await db.execute(
          sql`UPDATE scheduled_messages SET status = 'sent' WHERE id = ${item.id}`
        );
        const payload = { ...msg, is_silent: item.is_silent };
        if (item.channel_id) {
          io.to(`channel:${item.channel_id}`).emit('message:new', payload);
        } else if (item.dm_recipient_id) {
          io.to(`user:${item.dm_recipient_id}`).emit('message:new', payload);
          if (item.dm_recipient_id !== item.sender_id) {
            io.to(`user:${item.sender_id}`).emit('message:new', payload);
          } else {
            io.to(`user:${item.sender_id}`).emit('reminder:triggered', {
              id: item.id,
              content: item.content,
              triggeredAt: now,
            });
          }
        }
      }
    } catch (err) {
      console.error('[Scheduler] Failed to dispatch scheduled messages:', err);
    }
  }, 5000);
}

const router = Router();
router.use(requireAuth);

// 1. Chunked / Multipart Upload Pipeline (2GB / 4GB tier)
router.post('/uploads/init', async (req: Request, res: Response): Promise<void> => {
  await ensurePlatformTables();
  const userId = authUserId(req);
  const { filename, mimeType, totalSize, proTier } = req.body as {
    filename?: string;
    mimeType?: string;
    totalSize?: number;
    proTier?: boolean;
  };

  if (!filename || typeof totalSize !== 'number' || totalSize <= 0) {
    res.status(400).json({ error: 'Valid filename and totalSize are required' });
    return;
  }

  const maxAllowed = proTier ? MAX_PRO_BYTES : MAX_STANDARD_BYTES;
  if (totalSize > maxAllowed) {
    res.status(413).json({ error: `File exceeds ${proTier ? '4 GB' : '2 GB'} limit` });
    return;
  }

  const chunkSize = 5 * 1024 * 1024; // 5 MB chunks
  const totalChunks = Math.max(1, Math.ceil(totalSize / chunkSize));
  const uploadId = `upl_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
  const uploadChunkDir = path.join(chunksDir, uploadId);
  fs.mkdirSync(uploadChunkDir, { recursive: true });

  await db.execute(sql`
    INSERT INTO chunked_uploads (id, user_id, filename, mime_type, total_size, chunk_size, total_chunks, uploaded_chunks, status, created_at)
    VALUES (${uploadId}, ${userId}, ${filename}, ${mimeType || 'application/octet-stream'}, ${totalSize}, ${chunkSize}, ${totalChunks}, '[]', 'uploading', ${Date.now()})
  `);

  res.status(201).json({ uploadId, chunkSize, totalChunks, maxAllowed });
});

router.put(
  '/uploads/:uploadId/:chunkIndex',
  express.raw({ type: '*/*', limit: '10mb' }),
  async (req: Request, res: Response): Promise<void> => {
    await ensurePlatformTables();
    const userId = authUserId(req);
    const { uploadId, chunkIndex } = req.params;
    const idx = Number(chunkIndex);
    if (!Number.isInteger(idx) || idx < 0) {
      res.status(400).json({ error: 'Invalid chunk index' });
      return;
    }

    const found = await db.execute(
      sql`SELECT * FROM chunked_uploads WHERE id = ${uploadId} AND user_id = ${userId}`
    );
    if (found.rows.length === 0) {
      res.status(404).json({ error: 'Upload session not found' });
      return;
    }

    const row = found.rows[0] as { uploaded_chunks: string };
    const chunkPath = path.join(chunksDir, uploadId, `part_${idx}`);
    const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
    fs.writeFileSync(chunkPath, buffer);

    const existingSet = new Set<number>(JSON.parse(row.uploaded_chunks || '[]') as number[]);
    existingSet.add(idx);
    const updatedList = JSON.stringify(Array.from(existingSet).sort((a, b) => a - b));

    await db.execute(
      sql`UPDATE chunked_uploads SET uploaded_chunks = ${updatedList} WHERE id = ${uploadId}`
    );

    res.json({ success: true, chunkIndex: idx, uploadedCount: existingSet.size });
  }
);

router.post('/uploads/:uploadId/complete', async (req: Request, res: Response): Promise<void> => {
  await ensurePlatformTables();
  const userId = authUserId(req);
  const { uploadId } = req.params;

  const found = await db.execute(
    sql`SELECT * FROM chunked_uploads WHERE id = ${uploadId} AND user_id = ${userId}`
  );
  if (found.rows.length === 0) {
    res.status(404).json({ error: 'Upload session not found' });
    return;
  }

  const row = found.rows[0] as {
    filename: string;
    mime_type: string;
    total_size: number;
    total_chunks: number;
  };
  const safeBase = path.basename(row.filename).replace(/[^a-zA-Z0-9._-]/g, '_');
  const finalFilename = `${Date.now()}_${safeBase}`;
  const finalPath = path.join(uploadsDir, finalFilename);
  const writeStream = fs.createWriteStream(finalPath);

  for (let i = 0; i < Number(row.total_chunks); i++) {
    const partPath = path.join(chunksDir, uploadId, `part_${i}`);
    if (fs.existsSync(partPath)) {
      writeStream.write(fs.readFileSync(partPath));
    }
  }
  await new Promise<void>((resolve, reject) => {
    writeStream.end(() => resolve());
    writeStream.on('error', reject);
  });

  fs.rmSync(path.join(chunksDir, uploadId), { recursive: true, force: true });
  const finalUrl = `/uploads/${finalFilename}`;
  await db.execute(
    sql`UPDATE chunked_uploads SET status = 'completed', final_url = ${finalUrl} WHERE id = ${uploadId}`
  );

  res.json({
    url: finalUrl,
    name: row.filename,
    size: Number(row.total_size),
    type: row.mime_type.startsWith('image/') ? 'image' : 'file',
  });
});

// 2. Groups (<= 100 members) & Broadcast Channels
router.get('/groups', async (req: Request, res: Response): Promise<void> => {
  await ensurePlatformTables();
  const userId = authUserId(req);
  const result = await db.execute(sql`
    SELECT g.*,
      (SELECT COUNT(*) FROM platform_group_members m WHERE m.group_id = g.id) as member_count,
      (SELECT role FROM platform_group_members m WHERE m.group_id = g.id AND m.user_id = ${userId} LIMIT 1) as my_role
    FROM platform_groups g
    WHERE g.is_broadcast = TRUE OR EXISTS (
      SELECT 1 FROM platform_group_members m WHERE m.group_id = g.id AND m.user_id = ${userId}
    )
    ORDER BY g.created_at DESC
  `);
  res.json({ groups: normalizeRows<PlatformGroup>(result.rows) });
});

router.post('/groups', async (req: Request, res: Response): Promise<void> => {
  await ensurePlatformTables();
  const userId = authUserId(req);
  const { name, description, isBroadcast } = req.body as {
    name?: string;
    description?: string;
    isBroadcast?: boolean;
  };
  const cleanName = (name || '').trim();
  if (!cleanName) {
    res.status(400).json({ error: 'Group or channel name is required' });
    return;
  }

  const id = `grp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const inviteCode = crypto.randomBytes(4).toString('hex');
  const now = Date.now();

  await db.execute(sql`
    INSERT INTO platform_groups (id, name, description, invite_code, owner_id, max_members, is_broadcast, created_at)
    VALUES (${id}, ${cleanName}, ${(description || '').trim()}, ${inviteCode}, ${userId}, 100, ${Boolean(isBroadcast)}, ${now})
  `);
  await db.execute(sql`
    INSERT INTO platform_group_members (group_id, user_id, role, joined_at)
    VALUES (${id}, ${userId}, 'admin', ${now})
  `);

  res.status(201).json({
    group: {
      id,
      name: cleanName,
      description: (description || '').trim(),
      invite_code: inviteCode,
      owner_id: userId,
      max_members: 100,
      is_broadcast: Boolean(isBroadcast),
      member_count: 1,
      my_role: 'admin',
      created_at: now,
    },
  });
});

router.post('/groups/join/:inviteCode', async (req: Request, res: Response): Promise<void> => {
  await ensurePlatformTables();
  const userId = authUserId(req);
  const { inviteCode } = req.params;

  const found = await db.execute(
    sql`SELECT * FROM platform_groups WHERE invite_code = ${inviteCode} LIMIT 1`
  );
  if (found.rows.length === 0) {
    res.status(404).json({ error: 'Invalid invite link' });
    return;
  }

  const group = normalizeRows<PlatformGroup>(found.rows)[0];
  const countRes = await db.execute(
    sql`SELECT COUNT(*) as cnt FROM platform_group_members WHERE group_id = ${group.id}`
  );
  const memberCount = Number((countRes.rows[0] as { cnt: number | string }).cnt || 0);
  if (!group.is_broadcast && memberCount >= group.max_members) {
    res.status(400).json({ error: `Group has reached the ${group.max_members}-member limit` });
    return;
  }

  await db.execute(sql`
    INSERT INTO platform_group_members (group_id, user_id, role, joined_at)
    VALUES (${group.id}, ${userId}, 'member', ${Date.now()})
    ON CONFLICT (group_id, user_id) DO NOTHING
  `);

  res.json({ success: true, group });
});

// 3. Scheduled Messages Queue
router.get('/scheduled', async (req: Request, res: Response): Promise<void> => {
  await ensurePlatformTables();
  const userId = authUserId(req);
  const result = await db.execute(sql`
    SELECT * FROM scheduled_messages
    WHERE sender_id = ${userId} AND status = 'pending'
    ORDER BY send_at ASC
  `);
  res.json({ scheduled: normalizeRows<ScheduledMessageRecord>(result.rows) });
});

router.post('/scheduled', async (req: Request, res: Response): Promise<void> => {
  await ensurePlatformTables();
  const userId = authUserId(req);
  const user = await dbService.getUserById(userId);
  if (!user) {
    res.status(401).json({ error: 'User not found' });
    return;
  }

  const { channelId, dmRecipientId, content, sendAt, isSilent } = req.body as {
    channelId?: string | null;
    dmRecipientId?: string | null;
    content?: string;
    sendAt?: number;
    isSilent?: boolean;
  };

  if (!content?.trim() || typeof sendAt !== 'number' || sendAt <= Date.now()) {
    res.status(400).json({ error: 'Valid content and future sendAt timestamp required' });
    return;
  }

  const id = `sched_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const now = Date.now();
  await db.execute(sql`
    INSERT INTO scheduled_messages (id, sender_id, sender_username, channel_id, dm_recipient_id, content, send_at, is_silent, status, created_at)
    VALUES (${id}, ${userId}, ${user.username}, ${channelId || null}, ${dmRecipientId || null}, ${content.trim()}, ${sendAt}, ${Boolean(isSilent)}, 'pending', ${now})
  `);

  res.status(201).json({
    scheduled: {
      id,
      sender_id: userId,
      sender_username: user.username,
      channel_id: channelId || null,
      dm_recipient_id: dmRecipientId || null,
      content: content.trim(),
      send_at: sendAt,
      is_silent: Boolean(isSilent),
      status: 'pending',
      created_at: now,
    },
  });
});

router.delete('/scheduled/:id', async (req: Request, res: Response): Promise<void> => {
  await ensurePlatformTables();
  const userId = authUserId(req);
  await db.execute(
    sql`DELETE FROM scheduled_messages WHERE id = ${req.params.id} AND sender_id = ${userId}`
  );
  res.json({ success: true });
});

// 4. Security Settings (App Lock, 2FA, City/Discovery, Pro Storage, ECDH Public Key) & Active Sessions
router.get('/security', async (req: Request, res: Response): Promise<void> => {
  await ensurePlatformTables();
  const userId = authUserId(req);
  const resRows = await db.execute(
    sql`SELECT user_id, app_lock_enabled, two_fa_enabled, city, discoverable, pro_storage_tier, public_key_jwk, updated_at FROM user_security_settings WHERE user_id = ${userId}`
  );

  // Register/refresh current session
  const sessionId = `sess_${hashSecret(`${userId}:${req.headers['user-agent'] || 'web'}`).slice(0, 12)}`;
  const ua = String(req.headers['user-agent'] || 'Browser');
  const deviceName = ua.includes('Windows')
    ? 'Windows Desktop'
    : ua.includes('Mac')
    ? 'macOS Desktop'
    : ua.includes('Mobile')
    ? 'Mobile Web'
    : 'Web Browser';
  const ip = String(req.ip || '127.0.0.1');
  const now = Date.now();
  await db.execute(sql`
    INSERT INTO user_sessions (id, user_id, device_name, user_agent, ip_address, last_active_at, created_at, is_revoked)
    VALUES (${sessionId}, ${userId}, ${deviceName}, ${ua.slice(0, 120)}, ${ip}, ${now}, ${now}, FALSE)
    ON CONFLICT (id) DO UPDATE SET last_active_at = ${now}
  `);

  const sessionsRes = await db.execute(
    sql`SELECT * FROM user_sessions WHERE user_id = ${userId} AND is_revoked = FALSE ORDER BY last_active_at DESC`
  );

  const settings = resRows.rows[0] || {
    user_id: userId,
    app_lock_enabled: false,
    two_fa_enabled: false,
    city: 'Vasai-Virar',
    discoverable: true,
    pro_storage_tier: false,
    public_key_jwk: null,
  };

  res.json({
    settings,
    sessions: normalizeRows(sessionsRes.rows),
    currentSessionId: sessionId,
  });
});

router.put('/security', async (req: Request, res: Response): Promise<void> => {
  await ensurePlatformTables();
  const userId = authUserId(req);
  const {
    appLockEnabled,
    appLockPasscode,
    twoFaEnabled,
    twoFaPin,
    city,
    discoverable,
    proStorageTier,
    publicKeyJwk,
  } = req.body as {
    appLockEnabled?: boolean;
    appLockPasscode?: string;
    twoFaEnabled?: boolean;
    twoFaPin?: string;
    city?: string;
    discoverable?: boolean;
    proStorageTier?: boolean;
    publicKeyJwk?: string | null;
  };

  const now = Date.now();
  const existing = await db.execute(
    sql`SELECT * FROM user_security_settings WHERE user_id = ${userId}`
  );
  const curr = (existing.rows[0] || {}) as Record<string, unknown>;

  const nextAppLockEnabled = appLockEnabled ?? Boolean(curr.app_lock_enabled);
  const nextAppLockHash = appLockPasscode
    ? hashSecret(appLockPasscode)
    : (curr.app_lock_hash as string | null) || null;
  const nextTwoFaEnabled = twoFaEnabled ?? Boolean(curr.two_fa_enabled);
  const nextTwoFaHash = twoFaPin
    ? hashSecret(twoFaPin)
    : (curr.two_fa_pin_hash as string | null) || null;
  const nextCity = city || (curr.city as string) || 'Vasai-Virar';
  const nextDiscoverable = discoverable ?? (curr.discoverable !== undefined ? Boolean(curr.discoverable) : true);
  const nextProStorage = proStorageTier ?? Boolean(curr.pro_storage_tier);
  const nextPubKey = publicKeyJwk !== undefined ? publicKeyJwk : (curr.public_key_jwk as string | null) || null;

  await db.execute(sql`
    INSERT INTO user_security_settings (user_id, app_lock_enabled, app_lock_hash, two_fa_enabled, two_fa_pin_hash, city, discoverable, pro_storage_tier, public_key_jwk, updated_at)
    VALUES (${userId}, ${nextAppLockEnabled}, ${nextAppLockHash}, ${nextTwoFaEnabled}, ${nextTwoFaHash}, ${nextCity}, ${nextDiscoverable}, ${nextProStorage}, ${nextPubKey}, ${now})
    ON CONFLICT (user_id) DO UPDATE SET
      app_lock_enabled = ${nextAppLockEnabled},
      app_lock_hash = ${nextAppLockHash},
      two_fa_enabled = ${nextTwoFaEnabled},
      two_fa_pin_hash = ${nextTwoFaHash},
      city = ${nextCity},
      discoverable = ${nextDiscoverable},
      pro_storage_tier = ${nextProStorage},
      public_key_jwk = ${nextPubKey},
      updated_at = ${now}
  `);

  res.json({
    success: true,
    settings: {
      user_id: userId,
      app_lock_enabled: nextAppLockEnabled,
      two_fa_enabled: nextTwoFaEnabled,
      city: nextCity,
      discoverable: nextDiscoverable,
      pro_storage_tier: nextProStorage,
      public_key_jwk: nextPubKey,
    },
  });
});

router.delete('/sessions/:sessionId', async (req: Request, res: Response): Promise<void> => {
  await ensurePlatformTables();
  const userId = authUserId(req);
  await db.execute(
    sql`UPDATE user_sessions SET is_revoked = TRUE WHERE id = ${req.params.sessionId} AND user_id = ${userId}`
  );
  res.json({ success: true });
});

// 5. Location-Based Developer Discovery
router.get('/discovery/developers', async (req: Request, res: Response): Promise<void> => {
  await ensurePlatformTables();
  const userId = authUserId(req);
  const city = typeof req.query.city === 'string' ? req.query.city : '';

  const allUsers = (await dbService.getAllUsers(true)).filter((u) => u.id !== userId);
  const secRes = await db.execute(sql`SELECT user_id, city, discoverable, public_key_jwk FROM user_security_settings`);
  const secMap = new Map<string, { city: string; discoverable: boolean; publicKeyJwk: string | null }>();
  for (const row of secRes.rows) {
    const r = row as { user_id: string; city: string; discoverable: boolean; public_key_jwk: string | null };
    secMap.set(r.user_id, { city: r.city, discoverable: Boolean(r.discoverable), publicKeyJwk: r.public_key_jwk });
  }

  const defaultCities = ['Vasai-Virar', 'Mumbai', 'Bengaluru', 'Pune', 'Remote'];
  const developers = allUsers
    .map((u, idx) => {
      const sec = secMap.get(u.id);
      if (sec && !sec.discoverable) return null;
      return {
        id: u.id,
        username: u.username,
        displayName: u.display_name,
        avatarColor: u.avatar_color,
        avatarUrl: u.avatar_url,
        fileIcon: u.file_icon || 'ts',
        status: u.status || 'Online',
        bio: u.bio || 'Developer on chitAbit',
        city: sec?.city || defaultCities[idx % defaultCities.length],
        publicKeyJwk: sec?.publicKeyJwk || null,
      };
    })
    .filter((d): d is NonNullable<typeof d> => d !== null)
    .filter((d) => !city || city === 'All' || d.city.toLowerCase() === city.toLowerCase());

  res.json({ developers });
});

// 6. Polls & Quizzes
interface PollRow {
  id: string;
  channel_id: string | null;
  dm_recipient_id: string | null;
  creator_id: string;
  question: string;
  options_json: string;
  is_multiple: boolean;
  is_anonymous: boolean;
  is_quiz: boolean;
  correct_option_index: number | null;
  explanation: string;
  created_at: number;
}

async function buildPollView(pollId: string, currentUserId: string) {
  const pollRes = await db.execute(sql`SELECT * FROM platform_polls WHERE id = ${pollId}`);
  if (pollRes.rows.length === 0) return null;
  const poll = normalizeRows<PollRow>(pollRes.rows)[0];
  const options = JSON.parse(poll.options_json) as string[];
  const votesRes = await db.execute(
    sql`SELECT user_id, option_indices_json FROM platform_poll_votes WHERE poll_id = ${pollId}`
  );

  const counts = options.map(() => 0);
  let myVotes: number[] = [];
  let totalVoters = 0;

  for (const row of votesRes.rows) {
    const v = row as { user_id: string; option_indices_json: string };
    totalVoters += 1;
    const indices = JSON.parse(v.option_indices_json) as number[];
    for (const idx of indices) {
      if (idx >= 0 && idx < counts.length) counts[idx] += 1;
    }
    if (v.user_id === currentUserId) {
      myVotes = indices;
    }
  }

  return {
    id: poll.id,
    channelId: poll.channel_id,
    dmRecipientId: poll.dm_recipient_id,
    creatorId: poll.creator_id,
    question: poll.question,
    options,
    isMultiple: Boolean(poll.is_multiple),
    isAnonymous: Boolean(poll.is_anonymous),
    isQuiz: Boolean(poll.is_quiz),
    correctOptionIndex: poll.correct_option_index,
    explanation: poll.explanation || '',
    counts,
    totalVoters,
    myVotes,
    createdAt: Number(poll.created_at),
  };
}

router.post('/polls', async (req: Request, res: Response): Promise<void> => {
  await ensurePlatformTables();
  const userId = authUserId(req);
  const {
    channelId,
    dmRecipientId,
    question,
    options,
    isMultiple,
    isAnonymous,
    isQuiz,
    correctOptionIndex,
    explanation,
  } = req.body as {
    channelId?: string | null;
    dmRecipientId?: string | null;
    question?: string;
    options?: string[];
    isMultiple?: boolean;
    isAnonymous?: boolean;
    isQuiz?: boolean;
    correctOptionIndex?: number | null;
    explanation?: string;
  };

  const cleanOptions = (options || []).map((o) => o.trim()).filter(Boolean);
  if (!question?.trim() || cleanOptions.length < 2) {
    res.status(400).json({ error: 'Question and at least 2 options are required' });
    return;
  }

  const id = `poll_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const now = Date.now();
  await db.execute(sql`
    INSERT INTO platform_polls (
      id, channel_id, dm_recipient_id, creator_id, question, options_json,
      is_multiple, is_anonymous, is_quiz, correct_option_index, explanation, created_at
    )
    VALUES (
      ${id}, ${channelId || null}, ${dmRecipientId || null}, ${userId}, ${question.trim()},
      ${JSON.stringify(cleanOptions)}, ${Boolean(isMultiple)}, ${Boolean(isAnonymous)},
      ${Boolean(isQuiz)}, ${typeof correctOptionIndex === 'number' ? correctOptionIndex : null},
      ${explanation?.trim() || ''}, ${now}
    )
  `);

  const poll = await buildPollView(id, userId);
  res.status(201).json({ poll });
});

router.get('/polls/:id', async (req: Request, res: Response): Promise<void> => {
  await ensurePlatformTables();
  const userId = authUserId(req);
  const poll = await buildPollView(req.params.id, userId);
  if (!poll) {
    res.status(404).json({ error: 'Poll not found' });
    return;
  }
  res.json({ poll });
});

router.post('/polls/:id/vote', async (req: Request, res: Response): Promise<void> => {
  await ensurePlatformTables();
  const userId = authUserId(req);
  const { optionIndices } = req.body as { optionIndices?: number[] };
  if (!Array.isArray(optionIndices) || optionIndices.length === 0) {
    res.status(400).json({ error: 'At least one option index is required' });
    return;
  }

  const existing = await buildPollView(req.params.id, userId);
  if (!existing) {
    res.status(404).json({ error: 'Poll not found' });
    return;
  }

  const validIndices = existing.isMultiple ? optionIndices : [optionIndices[0]];
  await db.execute(sql`
    INSERT INTO platform_poll_votes (poll_id, user_id, option_indices_json, voted_at)
    VALUES (${req.params.id}, ${userId}, ${JSON.stringify(validIndices)}, ${Date.now()})
    ON CONFLICT (poll_id, user_id) DO UPDATE SET
      option_indices_json = ${JSON.stringify(validIndices)},
      voted_at = ${Date.now()}
  `);

  const updated = await buildPollView(req.params.id, userId);
  res.json({ poll: updated });
});

// 7. Granular Privacy Settings
router.get('/privacy', async (req: Request, res: Response): Promise<void> => {
  await ensurePlatformTables();
  const userId = authUserId(req);
  const rowsRes = await db.execute(
    sql`SELECT * FROM user_privacy_settings WHERE user_id = ${userId}`
  );
  const privacy = rowsRes.rows[0] || {
    user_id: userId,
    last_seen: 'everyone',
    profile_photo: 'everyone',
    who_can_dm: 'everyone',
    who_can_call: 'everyone',
  };
  res.json({ privacy });
});

router.put('/privacy', async (req: Request, res: Response): Promise<void> => {
  await ensurePlatformTables();
  const userId = authUserId(req);
  const { lastSeen, profilePhoto, whoCanDm, whoCanCall } = req.body as {
    lastSeen?: 'everyone' | 'contacts' | 'nobody';
    profilePhoto?: 'everyone' | 'contacts' | 'nobody';
    whoCanDm?: 'everyone' | 'contacts' | 'nobody';
    whoCanCall?: 'everyone' | 'contacts' | 'nobody';
  };
  const valid = new Set(['everyone', 'contacts', 'nobody']);
  const nextLastSeen = lastSeen && valid.has(lastSeen) ? lastSeen : 'everyone';
  const nextPhoto = profilePhoto && valid.has(profilePhoto) ? profilePhoto : 'everyone';
  const nextDm = whoCanDm && valid.has(whoCanDm) ? whoCanDm : 'everyone';
  const nextCall = whoCanCall && valid.has(whoCanCall) ? whoCanCall : 'everyone';
  const now = Date.now();

  await db.execute(sql`
    INSERT INTO user_privacy_settings (user_id, last_seen, profile_photo, who_can_dm, who_can_call, updated_at)
    VALUES (${userId}, ${nextLastSeen}, ${nextPhoto}, ${nextDm}, ${nextCall}, ${now})
    ON CONFLICT (user_id) DO UPDATE SET
      last_seen = ${nextLastSeen},
      profile_photo = ${nextPhoto},
      who_can_dm = ${nextDm},
      who_can_call = ${nextCall},
      updated_at = ${now}
  `);

  res.json({
    success: true,
    privacy: {
      user_id: userId,
      last_seen: nextLastSeen,
      profile_photo: nextPhoto,
      who_can_dm: nextDm,
      who_can_call: nextCall,
    },
  });
});

// 8. Deep Search across messages (keyword, sender, mediaType, date range)
router.get('/search', async (req: Request, res: Response): Promise<void> => {
  await ensurePlatformTables();
  const userId = authUserId(req);
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const sender = typeof req.query.sender === 'string' ? req.query.sender.trim().toLowerCase() : '';
  const mediaType = typeof req.query.mediaType === 'string' ? req.query.mediaType : 'all';
  const fromTs = req.query.from ? Number(req.query.from) : 0;
  const toTs = req.query.to ? Number(req.query.to) : Number.MAX_SAFE_INTEGER;
  const channelId = typeof req.query.channelId === 'string' ? req.query.channelId : '';

  const rowsRes = await db.execute(sql`
    SELECT id, channel_id, dm_recipient_id, sender_id, sender_username, content,
           attachment_url, attachment_type, attachment_name, created_at
    FROM messages
    WHERE deleted_at IS NULL
      AND (channel_id IS NOT NULL OR sender_id = ${userId} OR dm_recipient_id = ${userId})
    ORDER BY created_at DESC
    LIMIT 400
  `);

  const matches = normalizeRows<{
    id: string;
    channel_id: string | null;
    dm_recipient_id: string | null;
    sender_id: string;
    sender_username: string;
    content: string;
    attachment_url: string | null;
    attachment_type: string | null;
    attachment_name: string | null;
    created_at: number;
  }>(rowsRes.rows).filter((m) => {
    const ts = Number(m.created_at);
    if (fromTs && ts < fromTs) return false;
    if (toTs && ts > toTs) return false;
    if (channelId && m.channel_id !== channelId) return false;
    if (sender && !m.sender_username.toLowerCase().includes(sender)) return false;
    if (q && !m.content.toLowerCase().includes(q) && !(m.attachment_name || '').toLowerCase().includes(q)) {
      return false;
    }
    if (mediaType === 'links') return /https?:\/\/[^\s]+/i.test(m.content);
    if (mediaType === 'code') return m.content.includes('```') || m.content.includes('`');
    if (mediaType === 'files') return Boolean(m.attachment_url) && m.attachment_type !== 'image';
    if (mediaType === 'media') {
      return (
        m.attachment_type === 'image' ||
        m.content.startsWith('__VOICE__:') ||
        m.content.startsWith('__VIDEO_NOTE__:')
      );
    }
    return true;
  });

  res.json({ results: matches.slice(0, 60) });
});

export default router;
