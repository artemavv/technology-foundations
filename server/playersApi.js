// The Players page: nicknames with their points, best first.
//   GET /api/players   public: { players: [{ nickname, competition, memory }], newPlayers: [{ nickname }] }
//                      players are ordered by competition points, then memory points, then nickname;
//                      newPlayers were approved by an admin in the last 48 hours, newest first
// Competition points are users.competition_points (earned in exam runs). Memory points are the
// chronos a user has marked as known, their own included. Only approved, non-admin accounts
// with a nickname are listed, and only the nickname is shown, never the login.
import { send } from './http.js'

const NEW_PLAYER_MS = 48 * 60 * 60 * 1000

export function playersRoutes(ctx, req, res, url) {
  if (url !== '/api/players' || req.method !== 'GET') return false
  const players = ctx.db
    .prepare(
      `SELECT u.nickname, u.competition_points AS competition,
              (SELECT COUNT(*) FROM user_known k WHERE k.user_id = u.id) AS memory
       FROM users u
       WHERE u.status = 'approved' AND u.is_admin = 0 AND u.nickname IS NOT NULL
       ORDER BY competition DESC, memory DESC, u.nickname_key`,
    )
    .all()
  const newPlayers = ctx.db
    .prepare(
      `SELECT nickname FROM users
       WHERE status = 'approved' AND is_admin = 0 AND nickname IS NOT NULL AND approved_at >= ?
       ORDER BY approved_at DESC, nickname_key`,
    )
    .all(Date.now() - NEW_PLAYER_MS)
  send(res, 200, { players, newPlayers })
  return true
}
