"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const node_crypto_1 = __importDefault(require("node:crypto"));
const db_1 = require("../db");
const security_1 = require("../security");
const auth_1 = require("../middleware/auth");
const config_1 = require("../config");
const r = (0, express_1.Router)();
const loginSchema = zod_1.z.object({
    username: zod_1.z.string().trim().min(2).max(80),
    password: zod_1.z.string().min(1).max(200),
});
const changePasswordSchema = zod_1.z.object({
    currentPassword: zod_1.z.string().min(1),
    newPassword: zod_1.z.string().min(12).max(128),
});
const registerEstateSchema = zod_1.z.object({
    estateName: zod_1.z.string().trim().min(2).max(120),
    fullName: zod_1.z.string().trim().min(2).max(120),
    username: zod_1.z
        .string()
        .trim()
        .min(3)
        .max(80)
        .regex(/^[a-zA-Z0-9._-]+$/, 'Username may only contain letters, numbers, dots, underscores and hyphens'),
    phone: zod_1.z.string().trim().min(7).max(20),
    password: zod_1.z.string().min(12).max(128),
});
// Public estate registration.
// The first user created for the estate is always ADMIN.
r.post('/register-estate', async (req, res, next) => {
    const client = await db_1.pool.connect();
    let transactionStarted = false;
    try {
        const p = registerEstateSchema.parse(req.body);
        const username = p.username.toLowerCase();
        await client.query('BEGIN');
        transactionStarted = true;
        // Serialize registrations using the same username.
        // This is important because login currently identifies users
        // globally by username rather than by estate.
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [username]);
        const existingUser = await client.query(`
        SELECT id
        FROM users
        WHERE lower(username) = lower($1)
        LIMIT 1
      `, [username]);
        if (existingUser.rowCount) {
            await client.query('ROLLBACK');
            transactionStarted = false;
            return res.status(409).json({
                error: 'That username is already in use. Please choose another username.',
            });
        }
        const estateResult = await client.query(`
        INSERT INTO estates (
          name,
          timezone
        )
        VALUES ($1, 'Africa/Lagos')
        RETURNING id, name
      `, [p.estateName]);
        const estate = estateResult.rows[0];
        const passwordHash = await (0, security_1.hashPassword)(p.password);
        const userResult = await client.query(`
        INSERT INTO users (
          estate_id,
          role,
          full_name,
          username,
          phone,
          password_hash,
          active,
          must_change_password
        )
        VALUES (
          $1,
          'ADMIN',
          $2,
          $3,
          $4,
          $5,
          TRUE,
          FALSE
        )
        RETURNING
          id,
          full_name,
          username,
          role
      `, [
            estate.id,
            p.fullName,
            username,
            p.phone,
            passwordHash,
        ]);
        await client.query('COMMIT');
        transactionStarted = false;
        return res.status(201).json({
            ok: true,
            message: 'Estate registered successfully. You can now sign in.',
            estate: {
                id: estate.id,
                name: estate.name,
            },
            user: {
                id: userResult.rows[0].id,
                fullName: userResult.rows[0].full_name,
                username: userResult.rows[0].username,
                role: userResult.rows[0].role,
            },
        });
    }
    catch (error) {
        if (transactionStarted) {
            await client.query('ROLLBACK').catch(() => undefined);
        }
        if (error?.code === '23505') {
            return res.status(409).json({
                error: 'An account with those details already exists.',
            });
        }
        return next(error);
    }
    finally {
        client.release();
    }
});
// Login
r.post('/login', async (req, res, next) => {
    try {
        const p = loginSchema.parse(req.body);
        const q = await db_1.pool.query(`
        SELECT
          id,
          estate_id,
          role,
          password_hash,
          active,
          must_change_password
        FROM users
        WHERE lower(username) = lower($1)
        LIMIT 2
      `, [p.username]);
        if (q.rows.length > 1) {
            return res.status(409).json({
                error: 'Username is not unique across estates. Contact your administrator.',
            });
        }
        const user = q.rows[0];
        if (!user ||
            !user.active ||
            !(await (0, security_1.verifyPassword)(user.password_hash, p.password))) {
            return res.status(401).json({
                error: 'Invalid credentials',
            });
        }
        const sid = node_crypto_1.default.randomUUID();
        const refresh = (0, security_1.opaqueToken)();
        await db_1.pool.query(`
        INSERT INTO refresh_sessions (
          id,
          user_id,
          token_hash,
          expires_at
        )
        VALUES (
          $1,
          $2,
          $3,
          now() + ($4 * interval '1 day')
        )
      `, [
            sid,
            user.id,
            (0, security_1.tokenHash)(refresh),
            config_1.config.REFRESH_TOKEN_DAYS,
        ]);
        const access = (0, security_1.accessToken)({
            sub: user.id,
            estateId: user.estate_id,
            role: user.role,
            sid,
        });
        return res.json({
            accessToken: access,
            refreshToken: refresh,
            mustChangePassword: user.must_change_password,
            user: {
                id: user.id,
                role: user.role,
            },
        });
    }
    catch (error) {
        return next(error);
    }
});
// Current authenticated user
r.get('/me', auth_1.authenticate, async (req, res, next) => {
    try {
        const q = await db_1.pool.query(`
        SELECT
          u.id,
          u.estate_id AS "estateId",
          u.role,
          u.full_name AS "fullName",
          u.username,
          u.phone,
          u.staff_id AS "staffId",
          u.must_change_password AS "mustChangePassword",
          h.id AS "houseId",
          h.house_number AS "houseNumber"
        FROM users u
        LEFT JOIN LATERAL (
          SELECT
            rh.house_id,
            rh.is_primary
          FROM resident_houses rh
          INNER JOIN houses house
            ON house.id = rh.house_id
          WHERE rh.resident_id = u.id
            AND house.estate_id = u.estate_id
            AND house.active = TRUE
          ORDER BY rh.is_primary DESC
          LIMIT 1
        ) assigned ON TRUE
        LEFT JOIN houses h
          ON h.id = assigned.house_id
        WHERE u.id = $1
          AND u.estate_id = $2
          AND u.active = TRUE
        LIMIT 1
      `, [
            req.auth.sub,
            req.auth.estateId,
        ]);
        if (!q.rows[0]) {
            return res.status(404).json({
                error: 'User account not found',
            });
        }
        return res.json({
            user: q.rows[0],
        });
    }
    catch (error) {
        return next(error);
    }
});
// Logout and revoke current session
r.post('/logout', auth_1.authenticate, async (req, res, next) => {
    try {
        await db_1.pool.query(`
        UPDATE refresh_sessions
        SET revoked_at = COALESCE(revoked_at, NOW())
        WHERE id = $1
          AND user_id = $2
      `, [
            req.auth.sid,
            req.auth.sub,
        ]);
        return res.json({
            ok: true,
            message: 'You have been signed out.',
        });
    }
    catch (error) {
        return next(error);
    }
});
// Change password
r.post('/change-password', auth_1.authenticate, async (req, res, next) => {
    const client = await db_1.pool.connect();
    let transactionStarted = false;
    try {
        const p = changePasswordSchema.parse(req.body);
        await client.query('BEGIN');
        transactionStarted = true;
        const q = await client.query(`
        SELECT password_hash
        FROM users
        WHERE id = $1
          AND estate_id = $2
          AND active = TRUE
        FOR UPDATE
      `, [
            req.auth.sub,
            req.auth.estateId,
        ]);
        if (!q.rows[0] ||
            !(await (0, security_1.verifyPassword)(q.rows[0].password_hash, p.currentPassword))) {
            await client.query('ROLLBACK');
            transactionStarted = false;
            return res.status(400).json({
                error: 'Current password is incorrect',
            });
        }
        const newHash = await (0, security_1.hashPassword)(p.newPassword);
        await client.query(`
        UPDATE users
        SET
          password_hash = $1,
          must_change_password = FALSE,
          password_changed_at = NOW()
        WHERE id = $2
          AND estate_id = $3
      `, [
            newHash,
            req.auth.sub,
            req.auth.estateId,
        ]);
        // Revoke all existing sessions after password change.
        await client.query(`
        UPDATE refresh_sessions
        SET revoked_at = COALESCE(revoked_at, NOW())
        WHERE user_id = $1
      `, [req.auth.sub]);
        await client.query('COMMIT');
        transactionStarted = false;
        return res.json({
            ok: true,
            message: 'Password changed. Please sign in again.',
        });
    }
    catch (error) {
        if (transactionStarted) {
            await client.query('ROLLBACK').catch(() => undefined);
        }
        return next(error);
    }
    finally {
        client.release();
    }
});
// Register Expo push token
r.post('/push-token', auth_1.authenticate, async (req, res, next) => {
    try {
        const p = zod_1.z.object({
            token: zod_1.z.string().min(10).max(500),
        }).parse(req.body);
        await db_1.pool.query(`
        UPDATE users
        SET expo_push_token = $1
        WHERE id = $2
          AND estate_id = $3
          AND active = TRUE
      `, [
            p.token,
            req.auth.sub,
            req.auth.estateId,
        ]);
        return res.json({
            ok: true,
        });
    }
    catch (error) {
        return next(error);
    }
});
exports.default = r;
