"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const db_1 = require("../db");
const auth_1 = require("../middleware/auth");
const security_1 = require("../security");
const audit_1 = require("../services/audit");
const notify_1 = require("../services/notify");
const qrcode_1 = __importDefault(require("qrcode"));
const r = (0, express_1.Router)();
r.use(auth_1.authenticate);
async function houseFor(residentId, estateId) {
    const q = await db_1.pool.query(`
      SELECT
        h.id,
        h.house_number
      FROM resident_houses rh
      JOIN houses h
        ON h.id = rh.house_id
      WHERE rh.resident_id = $1
        AND h.estate_id = $2
        AND h.active = TRUE
      ORDER BY rh.is_primary DESC
      LIMIT 1
    `, [residentId, estateId]);
    return q.rows[0];
}
// --------------------------------------------------
// REGISTER VISITOR
// --------------------------------------------------
r.post('/', (0, auth_1.allow)('RESIDENT'), async (req, res, next) => {
    try {
        const p = zod_1.z.object({
            fullName: zod_1.z.string().trim().min(2).max(120),
            phone: zod_1.z.string().trim().min(7).max(20),
            purpose: zod_1.z.string().trim().min(2).max(300),
            expectedAt: zod_1.z.string().datetime(),
            additionalInfo: zod_1.z.string().max(500).optional(),
        }).parse(req.body);
        const expectedAt = new Date(p.expectedAt);
        if (Number.isNaN(expectedAt.getTime())) {
            return res.status(400).json({
                error: 'Invalid expected arrival date.',
            });
        }
        const h = await houseFor(req.auth.sub, req.auth.estateId);
        if (!h) {
            return res.status(400).json({
                error: 'No active house assigned',
            });
        }
        const token = (0, security_1.opaqueToken)();
        const expires = new Date(Date.now() + 24 * 3600000);
        const c = await db_1.pool.connect();
        try {
            await c.query('BEGIN');
            const q = await c.query(`
          INSERT INTO visitors (
            estate_id,
            resident_id,
            house_id,
            full_name,
            phone,
            purpose,
            expected_at,
            additional_info,
            status
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'EXPECTED')
          RETURNING id
        `, [
                req.auth.estateId,
                req.auth.sub,
                h.id,
                p.fullName,
                p.phone,
                p.purpose,
                expectedAt,
                p.additionalInfo || null,
            ]);
            await c.query(`
          INSERT INTO access_tokens (
            visitor_id,
            token_hash,
            token_type,
            expires_at
          )
          VALUES ($1, $2, 'ENTRY', $3)
        `, [
                q.rows[0].id,
                (0, security_1.tokenHash)(token),
                expires,
            ]);
            await c.query('COMMIT');
            try {
                await (0, audit_1.audit)(req.auth.estateId, req.auth.sub, 'VISITOR_PREREGISTERED', q.rows[0].id);
            }
            catch (auditError) {
                console.error('Visitor registration audit failed:', auditError);
            }
            return res.status(201).json({
                visitorId: q.rows[0].id,
                entryToken: token,
                expiresAt: expires,
                qrDataUrl: await qrcode_1.default.toDataURL(token),
            });
        }
        catch (error) {
            await c.query('ROLLBACK').catch(() => undefined);
            throw error;
        }
        finally {
            c.release();
        }
    }
    catch (error) {
        return next(error);
    }
});
// --------------------------------------------------
// RESIDENT VISITOR LIST
// --------------------------------------------------
r.get('/mine', (0, auth_1.allow)('RESIDENT'), async (req, res, next) => {
    try {
        const q = await db_1.pool.query(`
        SELECT
          v.id,
          v.estate_id AS "estateId",
          v.full_name AS "fullName",
          v.phone,
          v.purpose,
          v.expected_at AS "expectedAt",
          v.additional_info AS "additionalInfo",
          v.status,
          v.created_at AS "createdAt",
          v.entry_at AS "entryAt",
          v.exit_at AS "exitAt",
          v.resident_acknowledged_at AS "residentAcknowledgedAt",
          h.house_number AS "houseNumber",
          u.full_name AS "residentName",
          u.phone AS "residentPhone"
        FROM visitors v
        JOIN houses h
          ON h.id = v.house_id
         AND h.estate_id = v.estate_id
        JOIN users u
          ON u.id = v.resident_id
         AND u.estate_id = v.estate_id
        WHERE v.resident_id = $1
          AND v.estate_id = $2
        ORDER BY v.created_at DESC
      `, [
            req.auth.sub,
            req.auth.estateId,
        ]);
        return res.json(q.rows);
    }
    catch (error) {
        return next(error);
    }
});
// --------------------------------------------------
// RESIDENT APPROVAL / REJECTION
// --------------------------------------------------
r.post('/:id/decision', (0, auth_1.allow)('RESIDENT'), async (req, res, next) => {
    try {
        const p = zod_1.z.object({
            decision: zod_1.z.enum(['ACCEPTED', 'REJECTED']),
        }).parse(req.body);
        const c = await db_1.pool.connect();
        try {
            await c.query('BEGIN');
            const q = await c.query(`
          UPDATE visitors
          SET status = $1
          WHERE id = $2
            AND resident_id = $3
            AND estate_id = $4
            AND status = 'AWAITING_APPROVAL'
          RETURNING id
        `, [
                p.decision === 'ACCEPTED' ? 'APPROVED' : 'REJECTED',
                req.params.id,
                req.auth.sub,
                req.auth.estateId,
            ]);
            if (!q.rowCount) {
                await c.query('ROLLBACK');
                return res.status(409).json({
                    error: 'Visit is not awaiting your decision',
                });
            }
            await c.query(`
          UPDATE approval_requests
          SET
            decision = $1,
            decided_by_resident_id = $2,
            decided_at = now()
          WHERE visitor_id = $3
            AND decision IS NULL
        `, [
                p.decision,
                req.auth.sub,
                req.params.id,
            ]);
            await c.query('COMMIT');
            try {
                await (0, audit_1.audit)(req.auth.estateId, req.auth.sub, 'ENTRY_' + p.decision, req.params.id);
            }
            catch (auditError) {
                console.error('Entry decision audit failed:', auditError);
            }
            return res.json({
                ok: true,
                status: p.decision === 'ACCEPTED' ? 'APPROVED' : 'REJECTED',
            });
        }
        catch (error) {
            await c.query('ROLLBACK').catch(() => undefined);
            throw error;
        }
        finally {
            c.release();
        }
    }
    catch (error) {
        return next(error);
    }
});
// --------------------------------------------------
// RESIDENT REQUESTS VISITOR CHECKOUT
// --------------------------------------------------
r.post('/:id/checkout', (0, auth_1.allow)('RESIDENT'), async (req, res, next) => {
    try {
        const token = (0, security_1.opaqueToken)();
        const c = await db_1.pool.connect();
        try {
            await c.query('BEGIN');
            const q = await c.query(`
          UPDATE visitors
          SET status = 'EXIT_REQUESTED'
          WHERE id = $1
            AND resident_id = $2
            AND estate_id = $3
            AND status = 'INSIDE'
          RETURNING id
        `, [
                req.params.id,
                req.auth.sub,
                req.auth.estateId,
            ]);
            if (!q.rowCount) {
                await c.query('ROLLBACK');
                return res.status(409).json({
                    error: 'Visitor is not currently inside',
                });
            }
            await c.query(`
          INSERT INTO access_tokens (
            visitor_id,
            token_hash,
            token_type,
            expires_at
          )
          VALUES (
            $1,
            $2,
            'EXIT',
            now() + interval '2 hours'
          )
        `, [
                req.params.id,
                (0, security_1.tokenHash)(token),
            ]);
            await c.query('COMMIT');
            try {
                await (0, audit_1.audit)(req.auth.estateId, req.auth.sub, 'EXIT_REQUESTED', req.params.id);
            }
            catch (auditError) {
                console.error('Exit request audit failed:', auditError);
            }
            return res.json({
                exitToken: token,
                expiresInSeconds: 7200,
            });
        }
        catch (error) {
            await c.query('ROLLBACK').catch(() => undefined);
            throw error;
        }
        finally {
            c.release();
        }
    }
    catch (error) {
        return next(error);
    }
});
// --------------------------------------------------
// RESIDENT ACKNOWLEDGES VISITOR DEPARTURE
// --------------------------------------------------
r.post('/:id/acknowledge', (0, auth_1.allow)('RESIDENT'), async (req, res, next) => {
    try {
        const q = await db_1.pool.query(`
        UPDATE visitors
        SET
          status = 'COMPLETED',
          resident_acknowledged_at = COALESCE(
            resident_acknowledged_at,
            now()
          )
        WHERE id = $1
          AND resident_id = $2
          AND estate_id = $3
          AND status = 'EXITED'
          AND resident_acknowledged_at IS NULL
        RETURNING id
      `, [
            req.params.id,
            req.auth.sub,
            req.auth.estateId,
        ]);
        if (!q.rowCount) {
            return res.status(409).json({
                error: 'Visit is not ready to acknowledge or has already been acknowledged.',
            });
        }
        // The acknowledgement is already saved. An audit failure
        // must not make the frontend think the database update failed.
        try {
            await (0, audit_1.audit)(req.auth.estateId, req.auth.sub, 'EXIT_ACKNOWLEDGED', req.params.id);
        }
        catch (auditError) {
            console.error('Exit acknowledgement audit failed:', auditError);
        }
        return res.json({
            ok: true,
            status: 'COMPLETED',
        });
    }
    catch (error) {
        return next(error);
    }
});
// --------------------------------------------------
// SECURITY DASHBOARD
// --------------------------------------------------
r.get('/gate/dashboard', (0, auth_1.allow)('SECURITY'), async (req, res, next) => {
    try {
        const estateId = req.auth.estateId;
        const [stats, inside, pending] = await Promise.all([
            db_1.pool.query(`
          SELECT
            (
              SELECT COUNT(*)::int
              FROM visitors v
              JOIN estates e
                ON e.id = v.estate_id
              WHERE v.estate_id = $1
                AND (v.created_at AT TIME ZONE e.timezone)::date =
                    (now() AT TIME ZONE e.timezone)::date
            ) AS "visitorsToday",

            (
              SELECT COUNT(*)::int
              FROM visitors
              WHERE estate_id = $1
                AND status = 'INSIDE'
            ) AS "currentlyInside",

            (
              SELECT COUNT(*)::int
              FROM visitors
              WHERE estate_id = $1
                AND status = 'AWAITING_APPROVAL'
            ) AS "pendingApprovals",

            (
              SELECT COUNT(*)::int
              FROM visitors
              WHERE estate_id = $1
                AND status = 'EXIT_REQUESTED'
            ) AS "exitRequests"
        `, [estateId]),
            db_1.pool.query(`
          SELECT
            v.id,
            v.full_name AS "fullName",
            v.phone,
            v.purpose,
            v.entry_at AS "entryAt",
            u.full_name AS "residentName",
            u.phone AS "residentPhone",
            h.house_number AS "houseNumber"
          FROM visitors v
          JOIN users u
            ON u.id = v.resident_id
           AND u.estate_id = v.estate_id
          JOIN houses h
            ON h.id = v.house_id
           AND h.estate_id = v.estate_id
          WHERE v.estate_id = $1
            AND v.status = 'INSIDE'
          ORDER BY v.entry_at ASC NULLS LAST
        `, [estateId]),
            db_1.pool.query(`
          SELECT
            v.id,
            v.full_name AS "fullName",
            v.phone,
            v.purpose,
            v.expected_at AS "expectedAt",
            v.created_at AS "requestedAt",
            u.full_name AS "residentName",
            u.phone AS "residentPhone",
            h.house_number AS "houseNumber"
          FROM visitors v
          JOIN users u
            ON u.id = v.resident_id
           AND u.estate_id = v.estate_id
          JOIN houses h
            ON h.id = v.house_id
           AND h.estate_id = v.estate_id
          WHERE v.estate_id = $1
            AND v.status = 'AWAITING_APPROVAL'
          ORDER BY v.created_at ASC
        `, [estateId]),
        ]);
        return res.json({
            ...stats.rows[0],
            inside: inside.rows,
            pending: pending.rows,
        });
    }
    catch (error) {
        return next(error);
    }
});
// --------------------------------------------------
// SECURITY: LOOK UP ENTRY PASS
// --------------------------------------------------
r.post('/gate/entry/lookup', (0, auth_1.allow)('SECURITY'), async (req, res, next) => {
    try {
        const p = zod_1.z.object({
            token: zod_1.z.string().min(20).max(500),
        }).parse(req.body);
        const q = await db_1.pool.query(`
        SELECT
          v.id,
          v.full_name AS "fullName",
          v.phone,
          v.purpose,
          v.expected_at AS "expectedAt",
          v.status,
          u.full_name AS "residentName",
          u.phone AS "residentPhone",
          h.house_number AS "houseNumber"
        FROM access_tokens t
        JOIN visitors v
          ON v.id = t.visitor_id
        JOIN users u
          ON u.id = v.resident_id
         AND u.estate_id = v.estate_id
        JOIN houses h
          ON h.id = v.house_id
         AND h.estate_id = v.estate_id
        WHERE t.token_hash = $1
          AND t.token_type = 'ENTRY'
          AND t.used_at IS NULL
          AND t.expires_at > now()
          AND v.estate_id = $2
      `, [
            (0, security_1.tokenHash)(p.token),
            req.auth.estateId,
        ]);
        if (!q.rowCount) {
            return res.status(404).json({
                error: 'Invalid, expired or already-used entry pass',
            });
        }
        return res.json(q.rows[0]);
    }
    catch (error) {
        return next(error);
    }
});
// --------------------------------------------------
// SECURITY: REQUEST RESIDENT PERMISSION
// --------------------------------------------------
r.post('/gate/:id/request-permission', (0, auth_1.allow)('SECURITY'), async (req, res, next) => {
    const client = await db_1.pool.connect();
    let transactionStarted = false;
    try {
        await client.query('BEGIN');
        transactionStarted = true;
        const q = await client.query(`
          UPDATE visitors
          SET status = 'AWAITING_APPROVAL'
          WHERE id = $1
            AND estate_id = $2
            AND status = 'EXPECTED'
          RETURNING resident_id
        `, [
            req.params.id,
            req.auth.estateId,
        ]);
        if (!q.rowCount) {
            await client.query('ROLLBACK');
            transactionStarted = false;
            return res.status(409).json({
                error: 'Visitor is not in EXPECTED state',
            });
        }
        await client.query(`
          INSERT INTO approval_requests (
            visitor_id,
            requested_by_guard_id
          )
          VALUES ($1, $2)
        `, [
            req.params.id,
            req.auth.sub,
        ]);
        await client.query('COMMIT');
        transactionStarted = false;
        try {
            await (0, audit_1.audit)(req.auth.estateId, req.auth.sub, 'ENTRY_PERMISSION_REQUESTED', req.params.id);
        }
        catch (auditError) {
            console.error('Entry permission audit failed:', auditError);
        }
        try {
            await (0, notify_1.notifyUser)(q.rows[0].resident_id, 'Visitor at estate gate', 'A visitor is requesting entry.', {
                visitorId: req.params.id,
            });
        }
        catch (notificationError) {
            console.error('Visitor approval notification failed:', notificationError);
        }
        req.app
            .get('io')
            .to(req.auth.estateId)
            .emit('visitor:approval-requested', {
            visitorId: req.params.id,
        });
        return res.json({
            ok: true,
            status: 'AWAITING_APPROVAL',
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
// --------------------------------------------------
// SECURITY: CONFIRM ENTRY AFTER RESIDENT APPROVAL
// --------------------------------------------------
r.post('/gate/:id/confirm-entry', (0, auth_1.allow)('SECURITY'), async (req, res, next) => {
    const client = await db_1.pool.connect();
    let transactionStarted = false;
    try {
        await client.query('BEGIN');
        transactionStarted = true;
        const q = await client.query(`
          UPDATE visitors
          SET
            status = 'INSIDE',
            entry_at = now(),
            entry_guard_id = $1
          WHERE id = $2
            AND estate_id = $3
            AND status = 'APPROVED'
          RETURNING resident_id
        `, [
            req.auth.sub,
            req.params.id,
            req.auth.estateId,
        ]);
        if (!q.rowCount) {
            await client.query('ROLLBACK');
            transactionStarted = false;
            return res.status(409).json({
                error: 'Resident approval is required',
            });
        }
        await client.query(`
          UPDATE access_tokens
          SET used_at = now()
          WHERE visitor_id = $1
            AND token_type = 'ENTRY'
            AND used_at IS NULL
        `, [req.params.id]);
        await client.query('COMMIT');
        transactionStarted = false;
        try {
            await (0, audit_1.audit)(req.auth.estateId, req.auth.sub, 'ENTRY_CONFIRMED', req.params.id);
        }
        catch (auditError) {
            console.error('Entry confirmation audit failed:', auditError);
        }
        try {
            await (0, notify_1.notifyUser)(q.rows[0].resident_id, 'Visitor entered', 'Your visitor has entered the estate.', {
                visitorId: req.params.id,
            });
        }
        catch (notificationError) {
            console.error('Visitor entry notification failed:', notificationError);
        }
        req.app
            .get('io')
            .to(req.auth.estateId)
            .emit('visitor:entered', {
            visitorId: req.params.id,
        });
        return res.json({
            ok: true,
            status: 'INSIDE',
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
// --------------------------------------------------
// SECURITY: LOOK UP EXIT PASS
// --------------------------------------------------
r.post('/gate/exit/lookup', (0, auth_1.allow)('SECURITY'), async (req, res, next) => {
    try {
        const p = zod_1.z.object({
            token: zod_1.z.string().min(20).max(500),
        }).parse(req.body);
        const q = await db_1.pool.query(`
        SELECT
          v.id,
          v.full_name AS "fullName",
          v.phone,
          v.purpose,
          v.entry_at AS "entryAt",
          v.status,
          u.full_name AS "residentName",
          u.phone AS "residentPhone",
          h.house_number AS "houseNumber"
        FROM access_tokens t
        JOIN visitors v
          ON v.id = t.visitor_id
        JOIN users u
          ON u.id = v.resident_id
         AND u.estate_id = v.estate_id
        JOIN houses h
          ON h.id = v.house_id
         AND h.estate_id = v.estate_id
        WHERE t.token_hash = $1
          AND t.token_type = 'EXIT'
          AND t.used_at IS NULL
          AND t.expires_at > now()
          AND v.estate_id = $2
          AND v.status = 'EXIT_REQUESTED'
      `, [
            (0, security_1.tokenHash)(p.token),
            req.auth.estateId,
        ]);
        if (!q.rowCount) {
            return res.status(404).json({
                error: 'Invalid, expired or already-used exit pass',
            });
        }
        return res.json(q.rows[0]);
    }
    catch (error) {
        return next(error);
    }
});
// --------------------------------------------------
// SECURITY: CONFIRM EXIT
// --------------------------------------------------
r.post('/gate/:id/confirm-exit', (0, auth_1.allow)('SECURITY'), async (req, res, next) => {
    try {
        const p = zod_1.z.object({
            residentPhoneCalled: zod_1.z.literal(true),
            callOutcome: zod_1.z.string().trim().min(2).max(200),
        }).parse(req.body);
        const client = await db_1.pool.connect();
        let transactionStarted = false;
        try {
            await client.query('BEGIN');
            transactionStarted = true;
            const q = await client.query(`
            UPDATE visitors
            SET
              status = 'EXITED',
              exit_at = now(),
              exit_guard_id = $1
            WHERE id = $2
              AND estate_id = $3
              AND status = 'EXIT_REQUESTED'
            RETURNING resident_id
          `, [
                req.auth.sub,
                req.params.id,
                req.auth.estateId,
            ]);
            if (!q.rowCount) {
                await client.query('ROLLBACK');
                transactionStarted = false;
                return res.status(409).json({
                    error: 'Visit is not awaiting exit verification',
                });
            }
            await client.query(`
            UPDATE access_tokens
            SET used_at = now()
            WHERE visitor_id = $1
              AND token_type = 'EXIT'
              AND used_at IS NULL
          `, [req.params.id]);
            await client.query(`
            INSERT INTO exit_verifications (
              visitor_id,
              guard_id,
              resident_phone_called,
              confirmed_at,
              notes
            )
            VALUES ($1, $2, TRUE, now(), $3)
          `, [
                req.params.id,
                req.auth.sub,
                p.callOutcome,
            ]);
            await client.query('COMMIT');
            transactionStarted = false;
            try {
                await (0, audit_1.audit)(req.auth.estateId, req.auth.sub, 'EXIT_CONFIRMED', req.params.id, {
                    callOutcome: p.callOutcome,
                });
            }
            catch (auditError) {
                console.error('Exit confirmation audit failed:', auditError);
            }
            try {
                await (0, notify_1.notifyUser)(q.rows[0].resident_id, 'Visitor exited', 'Your visitor has successfully exited the estate.', {
                    visitorId: req.params.id,
                });
            }
            catch (notificationError) {
                console.error('Visitor exit notification failed:', notificationError);
            }
            req.app
                .get('io')
                .to(req.auth.estateId)
                .emit('visitor:exited', {
                visitorId: req.params.id,
            });
            return res.json({
                ok: true,
                status: 'EXITED',
            });
        }
        catch (error) {
            if (transactionStarted) {
                await client.query('ROLLBACK').catch(() => undefined);
            }
            throw error;
        }
        finally {
            client.release();
        }
    }
    catch (error) {
        return next(error);
    }
});
// --------------------------------------------------
// SECURITY: CURRENTLY INSIDE
// --------------------------------------------------
r.get('/gate/inside', (0, auth_1.allow)('SECURITY'), async (req, res, next) => {
    try {
        const q = await db_1.pool.query(`
        SELECT
          v.id,
          v.full_name AS "fullName",
          v.phone,
          v.purpose,
          v.entry_at AS "entryAt",
          u.full_name AS "residentName",
          u.phone AS "residentPhone",
          h.house_number AS "houseNumber"
        FROM visitors v
        JOIN users u
          ON u.id = v.resident_id
         AND u.estate_id = v.estate_id
        JOIN houses h
          ON h.id = v.house_id
         AND h.estate_id = v.estate_id
        WHERE v.estate_id = $1
          AND v.status = 'INSIDE'
        ORDER BY v.entry_at ASC NULLS LAST
      `, [req.auth.estateId]);
        return res.json(q.rows);
    }
    catch (error) {
        return next(error);
    }
});
exports.default = r;
