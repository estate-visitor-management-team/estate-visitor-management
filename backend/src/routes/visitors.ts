
import { Router } from 'express';
import { z } from 'zod';

import { pool } from '../db';

import {
  authenticate,
  allow,
} from '../middleware/auth';

import {
  opaqueToken,
  tokenHash,
} from '../security';

import { audit } from '../services/audit';
import { notifyUser } from '../services/notify';

import QRCode from 'qrcode';

const r = Router();

r.use(authenticate);

async function houseFor(
  residentId: string,
  estateId: string,
) {
  const q = await pool.query(
    `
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
    `,
    [residentId, estateId],
  );

  return q.rows[0];
}

// --------------------------------------------------
// REGISTER VISITOR
// --------------------------------------------------

r.post('/', allow('RESIDENT'), async (req, res, next) => {
  try {
    const p = z.object({
      fullName: z.string().trim().min(2).max(120),
      phone: z.string().trim().min(7).max(20),
      purpose: z.string().trim().min(2).max(300),
      expectedAt: z.string().datetime(),
      additionalInfo: z.string().max(500).optional(),
    }).parse(req.body);

    const expectedAt = new Date(p.expectedAt);

    if (Number.isNaN(expectedAt.getTime())) {
      return res.status(400).json({
        error: 'Invalid expected arrival date.',
      });
    }

    const h = await houseFor(
      req.auth!.sub,
      req.auth!.estateId,
    );

    if (!h) {
      return res.status(400).json({
        error: 'No active house assigned',
      });
    }

    const token = opaqueToken();
    const expires = new Date(Date.now() + 24 * 3600000);

    const c = await pool.connect();

    try {
      await c.query('BEGIN');

      const q = await c.query(
        `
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
        `,
        [
          req.auth!.estateId,
          req.auth!.sub,
          h.id,
          p.fullName,
          p.phone,
          p.purpose,
          expectedAt,
          p.additionalInfo || null,
        ],
      );

      await c.query(
        `
          INSERT INTO access_tokens (
            visitor_id,
            token_hash,
            token_type,
            expires_at
          )
          VALUES ($1, $2, 'ENTRY', $3)
        `,
        [
          q.rows[0].id,
          tokenHash(token),
          expires,
        ],
      );

      await c.query('COMMIT');

      try {
        await audit(
          req.auth!.estateId,
          req.auth!.sub,
          'VISITOR_PREREGISTERED',
          q.rows[0].id,
        );
      } catch (auditError) {
        console.error('Visitor registration audit failed:', auditError);
      }

      return res.status(201).json({
        visitorId: q.rows[0].id,
        entryToken: token,
        expiresAt: expires,
        qrDataUrl: await QRCode.toDataURL(token),
      });
    } catch (error) {
      await c.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      c.release();
    }
  } catch (error) {
    return next(error);
  }
});

// --------------------------------------------------
// RESIDENT VISITOR LIST
// --------------------------------------------------

r.get('/mine', allow('RESIDENT'), async (req, res, next) => {
  try {
    const q = await pool.query(
      `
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
      `,
      [
        req.auth!.sub,
        req.auth!.estateId,
      ],
    );

    return res.json(q.rows);
  } catch (error) {
    return next(error);
  }
});

// --------------------------------------------------
// RESIDENT APPROVAL / REJECTION
// --------------------------------------------------

r.post('/:id/decision', allow('RESIDENT'), async (req, res, next) => {
  try {
    const p = z.object({
      decision: z.enum(['ACCEPTED', 'REJECTED']),
    }).parse(req.body);

    const c = await pool.connect();

    try {
      await c.query('BEGIN');

      const q = await c.query(
        `
          UPDATE visitors
          SET status = $1
          WHERE id = $2
            AND resident_id = $3
            AND estate_id = $4
            AND status = 'AWAITING_APPROVAL'
          RETURNING id
        `,
        [
          p.decision === 'ACCEPTED' ? 'APPROVED' : 'REJECTED',
          req.params.id,
          req.auth!.sub,
          req.auth!.estateId,
        ],
      );

      if (!q.rowCount) {
        await c.query('ROLLBACK');

        return res.status(409).json({
          error: 'Visit is not awaiting your decision',
        });
      }

      await c.query(
        `
          UPDATE approval_requests
          SET
            decision = $1,
            decided_by_resident_id = $2,
            decided_at = now()
          WHERE visitor_id = $3
            AND decision IS NULL
        `,
        [
          p.decision,
          req.auth!.sub,
          req.params.id,
        ],
      );

      await c.query('COMMIT');

      try {
        await audit(
          req.auth!.estateId,
          req.auth!.sub,
          'ENTRY_' + p.decision,
          req.params.id,
        );
      } catch (auditError) {
        console.error('Entry decision audit failed:', auditError);
      }

      return res.json({
        ok: true,
        status: p.decision === 'ACCEPTED' ? 'APPROVED' : 'REJECTED',
      });
    } catch (error) {
      await c.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      c.release();
    }
  } catch (error) {
    return next(error);
  }
});

// --------------------------------------------------
// RESIDENT REQUESTS VISITOR CHECKOUT
// --------------------------------------------------

r.post('/:id/checkout', allow('RESIDENT'), async (req, res, next) => {
  try {
    const token = opaqueToken();
    const c = await pool.connect();

    try {
      await c.query('BEGIN');

      const q = await c.query(
        `
          UPDATE visitors
          SET status = 'EXIT_REQUESTED'
          WHERE id = $1
            AND resident_id = $2
            AND estate_id = $3
            AND status = 'INSIDE'
          RETURNING id
        `,
        [
          req.params.id,
          req.auth!.sub,
          req.auth!.estateId,
        ],
      );

      if (!q.rowCount) {
        await c.query('ROLLBACK');

        return res.status(409).json({
          error: 'Visitor is not currently inside',
        });
      }

      await c.query(
        `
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
        `,
        [
          req.params.id,
          tokenHash(token),
        ],
      );

      await c.query('COMMIT');

      try {
        await audit(
          req.auth!.estateId,
          req.auth!.sub,
          'EXIT_REQUESTED',
          req.params.id,
        );
      } catch (auditError) {
        console.error('Exit request audit failed:', auditError);
      }

      return res.json({
        exitToken: token,
        expiresInSeconds: 7200,
      });
    } catch (error) {
      await c.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      c.release();
    }
  } catch (error) {
    return next(error);
  }
});

// --------------------------------------------------
// RESIDENT ACKNOWLEDGES VISITOR DEPARTURE
// --------------------------------------------------

r.post('/:id/acknowledge', allow('RESIDENT'), async (req, res, next) => {
  try {
    const q = await pool.query(
      `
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
      `,
      [
        req.params.id,
        req.auth!.sub,
        req.auth!.estateId,
      ],
    );

    if (!q.rowCount) {
      return res.status(409).json({
        error: 'Visit is not ready to acknowledge or has already been acknowledged.',
      });
    }

    // The acknowledgement is already saved. An audit failure
    // must not make the frontend think the database update failed.
    try {
      await audit(
        req.auth!.estateId,
        req.auth!.sub,
        'EXIT_ACKNOWLEDGED',
        req.params.id,
      );
    } catch (auditError) {
      console.error('Exit acknowledgement audit failed:', auditError);
    }

    return res.json({
      ok: true,
      status: 'COMPLETED',
    });
  } catch (error) {
    return next(error);
  }
});

// --------------------------------------------------
// SECURITY DASHBOARD
// --------------------------------------------------

r.get('/gate/dashboard', allow('SECURITY'), async (req, res, next) => {
  try {
    const estateId = req.auth!.estateId;

    const [stats, inside, pending] = await Promise.all([
      pool.query(
        `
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
        `,
        [estateId],
      ),

      pool.query(
        `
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
        `,
        [estateId],
      ),

      pool.query(
        `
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
        `,
        [estateId],
      ),
    ]);

    return res.json({
      ...stats.rows[0],
      inside: inside.rows,
      pending: pending.rows,
    });
  } catch (error) {
    return next(error);
  }
});

// --------------------------------------------------
// SECURITY: LOOK UP ENTRY PASS
// --------------------------------------------------

r.post('/gate/entry/lookup', allow('SECURITY'), async (req, res, next) => {
  try {
    const p = z.object({
      token: z.string().min(20).max(500),
    }).parse(req.body);

    const q = await pool.query(
      `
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
      `,
      [
        tokenHash(p.token),
        req.auth!.estateId,
      ],
    );

    if (!q.rowCount) {
      return res.status(404).json({
        error: 'Invalid, expired or already-used entry pass',
      });
    }

    return res.json(q.rows[0]);
  } catch (error) {
    return next(error);
  }
});

// --------------------------------------------------
// SECURITY: REQUEST RESIDENT PERMISSION
// --------------------------------------------------

r.post(
  '/gate/:id/request-permission',
  allow('SECURITY'),
  async (req, res, next) => {
    const client = await pool.connect();
    let transactionStarted = false;

    try {
      await client.query('BEGIN');
      transactionStarted = true;

      const q = await client.query(
        `
          UPDATE visitors
          SET status = 'AWAITING_APPROVAL'
          WHERE id = $1
            AND estate_id = $2
            AND status = 'EXPECTED'
          RETURNING resident_id
        `,
        [
          req.params.id,
          req.auth!.estateId,
        ],
      );

      if (!q.rowCount) {
        await client.query('ROLLBACK');
        transactionStarted = false;

        return res.status(409).json({
          error: 'Visitor is not in EXPECTED state',
        });
      }

      await client.query(
        `
          INSERT INTO approval_requests (
            visitor_id,
            requested_by_guard_id
          )
          VALUES ($1, $2)
        `,
        [
          req.params.id,
          req.auth!.sub,
        ],
      );

      await client.query('COMMIT');
      transactionStarted = false;

      try {
        await audit(
          req.auth!.estateId,
          req.auth!.sub,
          'ENTRY_PERMISSION_REQUESTED',
          req.params.id,
        );
      } catch (auditError) {
        console.error('Entry permission audit failed:', auditError);
      }

      try {
        await notifyUser(
          q.rows[0].resident_id,
          'Visitor at estate gate',
          'A visitor is requesting entry.',
          {
            visitorId: req.params.id,
          },
        );
      } catch (notificationError) {
        console.error('Visitor approval notification failed:', notificationError);
      }

      req.app
        .get('io')
        .to(req.auth!.estateId)
        .emit('visitor:approval-requested', {
          visitorId: req.params.id,
        });

      return res.json({
        ok: true,
        status: 'AWAITING_APPROVAL',
      });
    } catch (error) {
      if (transactionStarted) {
        await client.query('ROLLBACK').catch(() => undefined);
      }

      return next(error);
    } finally {
      client.release();
    }
  },
);

// --------------------------------------------------
// SECURITY: CONFIRM ENTRY AFTER RESIDENT APPROVAL
// --------------------------------------------------

r.post(
  '/gate/:id/confirm-entry',
  allow('SECURITY'),
  async (req, res, next) => {
    const client = await pool.connect();
    let transactionStarted = false;

    try {
      await client.query('BEGIN');
      transactionStarted = true;

      const q = await client.query(
        `
          UPDATE visitors
          SET
            status = 'INSIDE',
            entry_at = now(),
            entry_guard_id = $1
          WHERE id = $2
            AND estate_id = $3
            AND status = 'APPROVED'
          RETURNING resident_id
        `,
        [
          req.auth!.sub,
          req.params.id,
          req.auth!.estateId,
        ],
      );

      if (!q.rowCount) {
        await client.query('ROLLBACK');
        transactionStarted = false;

        return res.status(409).json({
          error: 'Resident approval is required',
        });
      }

      await client.query(
        `
          UPDATE access_tokens
          SET used_at = now()
          WHERE visitor_id = $1
            AND token_type = 'ENTRY'
            AND used_at IS NULL
        `,
        [req.params.id],
      );

      await client.query('COMMIT');
      transactionStarted = false;

      try {
        await audit(
          req.auth!.estateId,
          req.auth!.sub,
          'ENTRY_CONFIRMED',
          req.params.id,
        );
      } catch (auditError) {
        console.error('Entry confirmation audit failed:', auditError);
      }

      try {
        await notifyUser(
          q.rows[0].resident_id,
          'Visitor entered',
          'Your visitor has entered the estate.',
          {
            visitorId: req.params.id,
          },
        );
      } catch (notificationError) {
        console.error('Visitor entry notification failed:', notificationError);
      }

      req.app
        .get('io')
        .to(req.auth!.estateId)
        .emit('visitor:entered', {
          visitorId: req.params.id,
        });

      return res.json({
        ok: true,
        status: 'INSIDE',
      });
    } catch (error) {
      if (transactionStarted) {
        await client.query('ROLLBACK').catch(() => undefined);
      }

      return next(error);
    } finally {
      client.release();
    }
  },
);

// --------------------------------------------------
// SECURITY: LOOK UP EXIT PASS
// --------------------------------------------------

r.post('/gate/exit/lookup', allow('SECURITY'), async (req, res, next) => {
  try {
    const p = z.object({
      token: z.string().min(20).max(500),
    }).parse(req.body);

    const q = await pool.query(
      `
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
      `,
      [
        tokenHash(p.token),
        req.auth!.estateId,
      ],
    );

    if (!q.rowCount) {
      return res.status(404).json({
        error: 'Invalid, expired or already-used exit pass',
      });
    }

    return res.json(q.rows[0]);
  } catch (error) {
    return next(error);
  }
});

// --------------------------------------------------
// SECURITY: CONFIRM EXIT
// --------------------------------------------------

r.post(
  '/gate/:id/confirm-exit',
  allow('SECURITY'),
  async (req, res, next) => {
    try {
      const p = z.object({
        residentPhoneCalled: z.literal(true),
        callOutcome: z.string().trim().min(2).max(200),
      }).parse(req.body);

      const client = await pool.connect();
      let transactionStarted = false;

      try {
        await client.query('BEGIN');
        transactionStarted = true;

        const q = await client.query(
          `
            UPDATE visitors
            SET
              status = 'EXITED',
              exit_at = now(),
              exit_guard_id = $1
            WHERE id = $2
              AND estate_id = $3
              AND status = 'EXIT_REQUESTED'
            RETURNING resident_id
          `,
          [
            req.auth!.sub,
            req.params.id,
            req.auth!.estateId,
          ],
        );

        if (!q.rowCount) {
          await client.query('ROLLBACK');
          transactionStarted = false;

          return res.status(409).json({
            error: 'Visit is not awaiting exit verification',
          });
        }

        await client.query(
          `
            UPDATE access_tokens
            SET used_at = now()
            WHERE visitor_id = $1
              AND token_type = 'EXIT'
              AND used_at IS NULL
          `,
          [req.params.id],
        );

        await client.query(
          `
            INSERT INTO exit_verifications (
              visitor_id,
              guard_id,
              resident_phone_called,
              confirmed_at,
              notes
            )
            VALUES ($1, $2, TRUE, now(), $3)
          `,
          [
            req.params.id,
            req.auth!.sub,
            p.callOutcome,
          ],
        );

        await client.query('COMMIT');
        transactionStarted = false;

        try {
          await audit(
            req.auth!.estateId,
            req.auth!.sub,
            'EXIT_CONFIRMED',
            req.params.id,
            {
              callOutcome: p.callOutcome,
            },
          );
        } catch (auditError) {
          console.error('Exit confirmation audit failed:', auditError);
        }

        try {
          await notifyUser(
            q.rows[0].resident_id,
            'Visitor exited',
            'Your visitor has successfully exited the estate.',
            {
              visitorId: req.params.id,
            },
          );
        } catch (notificationError) {
          console.error('Visitor exit notification failed:', notificationError);
        }

        req.app
          .get('io')
          .to(req.auth!.estateId)
          .emit('visitor:exited', {
            visitorId: req.params.id,
          });

        return res.json({
          ok: true,
          status: 'EXITED',
        });
      } catch (error) {
        if (transactionStarted) {
          await client.query('ROLLBACK').catch(() => undefined);
        }

        throw error;
      } finally {
        client.release();
      }
    } catch (error) {
      return next(error);
    }
  },
);

// --------------------------------------------------
// SECURITY: CURRENTLY INSIDE
// --------------------------------------------------

r.get('/gate/inside', allow('SECURITY'), async (req, res, next) => {
  try {
    const q = await pool.query(
      `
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
      `,
      [req.auth!.estateId],
    );

    return res.json(q.rows);
  } catch (error) {
    return next(error);
  }
});

export default r;
