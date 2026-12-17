import type { Approval, ApprovalKind, ApprovalState } from '@tolti/contracts';
import { query } from '../db/pool.js';

type ApprovalRow = Approval & { requester_name: string; decider_name: string | null };

function withPeople({ requester_name, decider_name, ...row }: ApprovalRow): Approval {
    return {
        ...row,
        requester: { id: row.requested_by, display_name: requester_name },
        decider: row.decided_by && decider_name ? { id: row.decided_by, display_name: decider_name } : null,
    };
}


export async function listApprovals(filters: {
    task_id?: string;
    state?: ApprovalState;
    requested_by?: string;
    page?: number;
    page_size?: number;
    caller: { sub: string; system_roles: string[] };
}): Promise<{ items: Approval[]; total: number }> {
    const where: string[] = [];
    const params: unknown[] = [];
    if (!filters.caller.system_roles.includes('ADMIN')) {
        params.push(filters.caller.sub);
        const user = '$' + params.length;
        // Match the task access policy, including the private driver-only boundary.
        where.push(`EXISTS (
            SELECT 1 FROM tasks t
            JOIN workspace_members wm ON wm.workspace_id = t.workspace_id AND wm.user_id = ${user}
            WHERE t.id = a.task_id AND (
                t.driver_id = ${user} OR (t.kind = 'SHARED' AND EXISTS (
                    SELECT 1 FROM task_members tm WHERE tm.task_id = t.id AND tm.user_id = ${user}
                ))
            )
        )`);
    }
    if (filters.task_id) {
        params.push(filters.task_id);
        where.push(`a.task_id = $${params.length}`);
    }
    if (filters.state) {
        params.push(filters.state);
        where.push(`a.state = $${params.length}::approval_state`);
    }
    if (filters.requested_by) {
        params.push(filters.requested_by);
        where.push(`a.requested_by = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const page = Math.max(1, filters.page ?? 1);
    const page_size = Math.min(100, filters.page_size ?? 20);

    const totalRow = await query<{ total: string }>(
        `SELECT COUNT(*)::text AS total FROM approvals a ${whereSql}`,
        params,
    );

    const { rows } = await query<ApprovalRow>(
        `SELECT a.*,
                ru.display_name AS requester_name,
                du.display_name AS decider_name
           FROM approvals a
           JOIN users ru ON ru.id = a.requested_by
           LEFT JOIN users du ON du.id = a.decided_by
           ${whereSql}
          ORDER BY a.requested_at DESC
          LIMIT ${page_size} OFFSET ${(page - 1) * page_size}`,
        params,
    );
    return { items: rows.map(withPeople), total: Number(totalRow.rows[0]?.total ?? 0) };
}

export async function getApproval(id: string): Promise<Approval | null> {
    const { rows } = await query<ApprovalRow>(
        `SELECT a.*, ru.display_name AS requester_name, du.display_name AS decider_name
           FROM approvals a JOIN users ru ON ru.id = a.requested_by
           LEFT JOIN users du ON du.id = a.decided_by WHERE a.id = $1`,
        [id],
    );
    return rows[0] ? withPeople(rows[0]) : null;
}

export async function createApproval(input: {
    task_id: string;
    requested_by: string;
    kind: ApprovalKind;
    target_id: string | null;
    summary: string;
    reason: string | null;
}): Promise<Approval> {
    const { rows } = await query<Approval>(
        `INSERT INTO approvals (task_id, requested_by, kind, target_id, summary, reason)
         VALUES ($1, $2, $3::approval_kind, $4, $5, $6) RETURNING *`,
        [input.task_id, input.requested_by, input.kind, input.target_id, input.summary, input.reason],
    );
    return (await getApproval(rows[0]!.id))!;
}

export async function decideApproval(
    id: string,
    decidedBy: string,
    decision: 'APPROVED' | 'REJECTED',
    reason: string | null,
): Promise<Approval | null> {
    const changed = await query(
        `UPDATE approvals SET
            state = $2::approval_state,
            decided_by = $3,
            reason = COALESCE($4, reason),
            decided_at = NOW()
          WHERE id = $1 AND state = 'PENDING'`,
        [id, decision, decidedBy, reason],
    );
    return changed.rowCount ? getApproval(id) : null;
}
