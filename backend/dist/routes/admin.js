"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const node_crypto_1 = require("node:crypto");
const zod_1 = require("zod");
const db_1 = require("../db");
const auth_1 = require("../middleware/auth");
const security_1 = require("../security");
const audit_1 = require("../services/audit");
const r = (0, express_1.Router)();
r.use(auth_1.authenticate, (0, auth_1.allow)('ADMIN'));
// --------------------------------------------------
// TEMPORARY PASSWORD GENERATION
// --------------------------------------------------
function generateTemporaryPassword() {
    // 24 random bytes provide a strong, URL-safe temporary password.
    // The plaintext is returned only in the account-creation response.
    return (0, node_crypto_1.randomBytes)(24).toString('base64url');
}
// --------------------------------------------------
// VALIDATION SCHEMAS
// --------------------------------------------------
const createUserSchema = zod_1.z.object({
    role: zod_1.z.enum(['RESIDENT', 'SECURITY']),
    fullName: zod_1.z.string().trim().min(2).max(120),
    username: zod_1.z
        .string()
        .trim()
        .min(3)
        .max(80)
        .regex(/^[a-zA-Z0-9._-]+$/),
    phone: zod_1.z.string().trim().min(7).max(20),
    houseId: zod_1.z.string().uuid().optional(),
    staffId: zod_1.z.string().trim().min(2).max(80).optional(),
}).superRefine((data, ctx) => {
    if (data.role === 'SECURITY' && !data.staffId?.trim()) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ['staffId'],
            message: 'A staff ID is required for every security officer.',
        });
    }
    if (data.role === 'RESIDENT' && data.staffId?.trim()) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ['staffId'],
            message: 'Residents cannot be assigned security staff IDs.',
        });
    }
});
const createHouseSchema = zod_1.z.object({
    houseNumber: zod_1.z.string().trim().min(1).max(80),
    description: zod_1.z.string().trim().max(500).optional(),
});
const updateHouseSchema = zod_1.z.object({
    houseNumber: zod_1.z.string().trim().min(1).max(80).optional(),
    description: zod_1.z.string().trim().max(500).nullable().optional(),
}).refine((data) => data.houseNumber !== undefined ||
    data.description !== undefined, {
    message: 'Provide a house number or description to update.',
});
const houseStatusSchema = zod_1.z.object({
    active: zod_1.z.boolean(),
});
// --------------------------------------------------
// ADMIN DASHBOARD
// --------------------------------------------------
r.get('/dashboard', async (req, res, next) => {
    try {
        const q = await db_1.pool.query(`
        SELECT
          e.id AS "estateId",
          e.name AS "estateName",

          (
            SELECT COUNT(*)::int
            FROM houses h
            WHERE h.estate_id = e.id
              AND h.active = TRUE
          ) AS houses,

          (
            SELECT COUNT(*)::int
            FROM users u
            WHERE u.estate_id = e.id
              AND u.role = 'RESIDENT'
              AND u.active = TRUE
          ) AS residents,

          (
            SELECT COUNT(*)::int
            FROM users u
            WHERE u.estate_id = e.id
              AND u.role = 'SECURITY'
              AND u.active = TRUE
          ) AS "securityOfficers",

          (
            SELECT COUNT(*)::int
            FROM visitors v
            WHERE v.estate_id = e.id
              AND (v.created_at AT TIME ZONE e.timezone)::date =
                  (now() AT TIME ZONE e.timezone)::date
          ) AS "visitorsToday",

          (
            SELECT COUNT(*)::int
            FROM visitors v
            WHERE v.estate_id = e.id
              AND v.status = 'INSIDE'
          ) AS "currentlyInside",

          (
            SELECT COUNT(*)::int
            FROM visitors v
            WHERE v.estate_id = e.id
              AND v.status = 'AWAITING_APPROVAL'
          ) AS "pendingApprovals",

          (
            SELECT COUNT(*)::int
            FROM visitors v
            WHERE v.estate_id = e.id
              AND v.exit_at IS NOT NULL
              AND (v.exit_at AT TIME ZONE e.timezone)::date =
                  (now() AT TIME ZONE e.timezone)::date
          ) AS "visitorsExitedToday"

        FROM estates e
        WHERE e.id = $1
        LIMIT 1
      `, [req.auth.estateId]);
        if (!q.rows[0]) {
            return res.status(404).json({
                error: 'Estate not found',
            });
        }
        return res.json(q.rows[0]);
    }
    catch (error) {
        return next(error);
    }
});
// --------------------------------------------------
// CREATE HOUSE
// --------------------------------------------------
r.post('/houses', async (req, res, next) => {
    try {
        const p = createHouseSchema.parse(req.body);
        const q = await db_1.pool.query(`
        INSERT INTO houses (
          estate_id,
          house_number,
          description,
          active
        )
        VALUES ($1, $2, $3, TRUE)
        RETURNING
          id,
          estate_id AS "estateId",
          house_number AS "houseNumber",
          description,
          active
      `, [
            req.auth.estateId,
            p.houseNumber,
            p.description || null,
        ]);
        await (0, audit_1.audit)(req.auth.estateId, req.auth.sub, 'HOUSE_CREATED', null, {
            houseId: q.rows[0].id,
            houseNumber: q.rows[0].houseNumber,
        });
        return res.status(201).json(q.rows[0]);
    }
    catch (error) {
        if (error?.code === '23505') {
            return res.status(409).json({
                error: 'A house with that number already exists in this estate.',
            });
        }
        return next(error);
    }
});
// --------------------------------------------------
// LIST HOUSES
// --------------------------------------------------
r.get('/houses', async (req, res, next) => {
    try {
        const includeInactive = req.query.includeInactive === 'true';
        const q = await db_1.pool.query(`
        SELECT
          id,
          estate_id AS "estateId",
          house_number AS "houseNumber",
          description,
          active
        FROM houses
        WHERE estate_id = $1
          AND ($2::boolean = TRUE OR active = TRUE)
        ORDER BY
          active DESC,
          house_number ASC
      `, [
            req.auth.estateId,
            includeInactive,
        ]);
        return res.json(q.rows);
    }
    catch (error) {
        return next(error);
    }
});
// --------------------------------------------------
// UPDATE HOUSE DETAILS
// --------------------------------------------------
r.patch('/houses/:id', async (req, res, next) => {
    try {
        const p = updateHouseSchema.parse(req.body);
        const q = await db_1.pool.query(`
        UPDATE houses
        SET
          house_number = COALESCE($1, house_number),
          description = CASE
            WHEN $2::boolean = TRUE THEN $3::text
            ELSE description
          END
        WHERE id = $4
          AND estate_id = $5
        RETURNING
          id,
          estate_id AS "estateId",
          house_number AS "houseNumber",
          description,
          active
      `, [
            p.houseNumber ?? null,
            p.description !== undefined,
            p.description ?? null,
            req.params.id,
            req.auth.estateId,
        ]);
        if (!q.rowCount) {
            return res.status(404).json({
                error: 'House not found in this estate.',
            });
        }
        await (0, audit_1.audit)(req.auth.estateId, req.auth.sub, 'HOUSE_UPDATED', null, {
            houseId: q.rows[0].id,
            houseNumber: q.rows[0].houseNumber,
        });
        return res.json(q.rows[0]);
    }
    catch (error) {
        if (error?.code === '23505') {
            return res.status(409).json({
                error: 'A house with that number already exists in this estate.',
            });
        }
        return next(error);
    }
});
// --------------------------------------------------
// ACTIVATE / DEACTIVATE HOUSE
// --------------------------------------------------
r.patch('/houses/:id/status', async (req, res, next) => {
    try {
        const p = houseStatusSchema.parse(req.body);
        const q = await db_1.pool.query(`
        UPDATE houses h
        SET active = $1
        WHERE h.id = $2
          AND h.estate_id = $3
          AND (
            $1 = TRUE
            OR NOT EXISTS (
              SELECT 1
              FROM resident_houses rh
              JOIN users u
                ON u.id = rh.resident_id
              WHERE rh.house_id = h.id
                AND u.estate_id = h.estate_id
                AND u.role = 'RESIDENT'
                AND u.active = TRUE
            )
          )
        RETURNING
          h.id,
          h.house_number AS "houseNumber",
          h.active
      `, [
            p.active,
            req.params.id,
            req.auth.estateId,
        ]);
        if (!q.rowCount) {
            const exists = await db_1.pool.query(`
          SELECT id
          FROM houses
          WHERE id = $1
            AND estate_id = $2
          LIMIT 1
        `, [
                req.params.id,
                req.auth.estateId,
            ]);
            if (!exists.rowCount) {
                return res.status(404).json({
                    error: 'House not found in this estate.',
                });
            }
            return res.status(409).json({
                error: 'This house has active residents assigned to it. Reassign or deactivate those residents before deactivating the house.',
            });
        }
        await (0, audit_1.audit)(req.auth.estateId, req.auth.sub, p.active ? 'HOUSE_ACTIVATED' : 'HOUSE_DEACTIVATED', null, {
            houseId: q.rows[0].id,
            houseNumber: q.rows[0].houseNumber,
            active: q.rows[0].active,
        });
        return res.json({
            ok: true,
            ...q.rows[0],
        });
    }
    catch (error) {
        return next(error);
    }
});
// --------------------------------------------------
// CREATE RESIDENT OR SECURITY ACCOUNT
// --------------------------------------------------
r.post('/users', async (req, res, next) => {
    const client = await db_1.pool.connect();
    let transactionStarted = false;
    try {
        const p = createUserSchema.parse(req.body);
        const username = p.username.toLowerCase();
        if (p.role === 'RESIDENT' && !p.houseId) {
            return res.status(400).json({
                error: 'Resident must be assigned to a house',
            });
        }
        if (p.role === 'SECURITY' && p.houseId) {
            return res.status(400).json({
                error: 'Security accounts cannot be assigned as residents to houses',
            });
        }
        const staffId = p.role === 'SECURITY'
            ? p.staffId.trim().toUpperCase()
            : null;
        // Generate the password on the server.
        const temporaryPassword = generateTemporaryPassword();
        await client.query('BEGIN');
        transactionStarted = true;
        // Login usernames are global across all estates.
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`username:${username}`]);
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
                error: 'That username is already in use. Choose another username.',
            });
        }
        // Security staff IDs must be globally unique.
        if (staffId) {
            await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`security-staff:${staffId}`]);
            const existingStaff = await client.query(`
          SELECT id
          FROM users
          WHERE staff_id IS NOT NULL
            AND upper(staff_id) = $1
          LIMIT 1
        `, [staffId]);
            if (existingStaff.rowCount) {
                await client.query('ROLLBACK');
                transactionStarted = false;
                return res.status(409).json({
                    error: 'That security staff ID is already assigned to another account.',
                });
            }
        }
        // Confirm the selected house belongs to this estate.
        if (p.houseId) {
            const house = await client.query(`
          SELECT id
          FROM houses
          WHERE id = $1
            AND estate_id = $2
            AND active = TRUE
          LIMIT 1
        `, [
                p.houseId,
                req.auth.estateId,
            ]);
            if (!house.rowCount) {
                await client.query('ROLLBACK');
                transactionStarted = false;
                return res.status(400).json({
                    error: 'Selected house does not exist or is inactive in this estate.',
                });
            }
        }
        const passwordHash = await (0, security_1.hashPassword)(temporaryPassword);
        const q = await client.query(`
        INSERT INTO users (
          estate_id,
          role,
          full_name,
          username,
          phone,
          password_hash,
          must_change_password,
          staff_id
        )
        VALUES (
          $1,
          $2,
          $3,
          $4,
          $5,
          $6,
          TRUE,
          $7
        )
        RETURNING
          id,
          role,
          full_name AS "fullName",
          username,
          phone,
          staff_id AS "staffId",
          active,
          must_change_password AS "mustChangePassword"
      `, [
            req.auth.estateId,
            p.role,
            p.fullName,
            username,
            p.phone,
            passwordHash,
            staffId,
        ]);
        const createdUser = q.rows[0];
        if (p.houseId) {
            await client.query(`
          INSERT INTO resident_houses (
            resident_id,
            house_id,
            is_primary
          )
          VALUES ($1, $2, TRUE)
        `, [
                createdUser.id,
                p.houseId,
            ]);
        }
        await client.query('COMMIT');
        transactionStarted = false;
        await (0, audit_1.audit)(req.auth.estateId, req.auth.sub, 'ACCOUNT_CREATED', null, {
            userId: createdUser.id,
            role: p.role,
            staffId,
        });
        // This is the only response that contains the plaintext password.
        // It is never stored in the database or returned by GET /users.
        return res.status(201).json({
            ...createdUser,
            temporaryPassword,
            message: 'Account created. Copy the temporary password and share it securely with the account holder.',
        });
    }
    catch (error) {
        if (transactionStarted) {
            await client.query('ROLLBACK').catch(() => undefined);
        }
        if (error?.code === '23505') {
            return res.status(409).json({
                error: 'A user with one of those unique details already exists.',
            });
        }
        return next(error);
    }
    finally {
        client.release();
    }
});
// --------------------------------------------------
// LIST ESTATE USERS
// --------------------------------------------------
r.get('/users', async (req, res, next) => {
    try {
        const q = await db_1.pool.query(`
        SELECT
          u.id,
          u.role,
          u.full_name AS "fullName",
          u.username,
          u.phone,
          u.staff_id AS "staffId",
          u.active,
          u.must_change_password AS "mustChangePassword",
          h.id AS "houseId",
          h.house_number AS "houseNumber"
        FROM users u
        LEFT JOIN LATERAL (
          SELECT
            rh.house_id
          FROM resident_houses rh
          JOIN houses assigned_house
            ON assigned_house.id = rh.house_id
          WHERE rh.resident_id = u.id
            AND assigned_house.estate_id = u.estate_id
            AND assigned_house.active = TRUE
          ORDER BY rh.is_primary DESC
          LIMIT 1
        ) assigned ON TRUE
        LEFT JOIN houses h
          ON h.id = assigned.house_id
        WHERE u.estate_id = $1
        ORDER BY u.role, u.full_name
      `, [req.auth.estateId]);
        return res.json(q.rows);
    }
    catch (error) {
        return next(error);
    }
});
// --------------------------------------------------
// ACTIVATE / DEACTIVATE RESIDENT OR SECURITY ACCOUNT
// --------------------------------------------------
r.patch('/users/:id/status', async (req, res, next) => {
    try {
        const p = zod_1.z.object({
            active: zod_1.z.boolean(),
        }).parse(req.body);
        const q = await db_1.pool.query(`
        UPDATE users
        SET active = $1
        WHERE id = $2
          AND estate_id = $3
          AND role IN ('RESIDENT', 'SECURITY')
        RETURNING id, active
      `, [
            p.active,
            req.params.id,
            req.auth.estateId,
        ]);
        if (!q.rowCount) {
            return res.status(404).json({
                error: 'Resident or security account not found',
            });
        }
        await (0, audit_1.audit)(req.auth.estateId, req.auth.sub, 'ACCOUNT_STATUS_CHANGED', null, {
            userId: req.params.id,
            active: p.active,
        });
        return res.json({
            ok: true,
            id: q.rows[0].id,
            active: q.rows[0].active,
        });
    }
    catch (error) {
        return next(error);
    }
});
exports.default = r;
