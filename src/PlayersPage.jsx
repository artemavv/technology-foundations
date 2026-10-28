// Players: nicknames with their competition and memory points, best first. Open to everyone.
import { useEffect, useState } from 'react'
import { api } from './auth.js'
import MemoryHeader from './components/MemoryHeader.jsx'
import { useLang } from './i18n.jsx'

const MEDALS = [
  ['\u{1F947}', 'medalGold'],
  ['\u{1F948}', 'medalSilver'],
  ['\u{1F949}', 'medalBronze'],
]

export default function PlayersPage() {
  const { t } = useLang()
  const [players, setPlayers] = useState(null)
  const [newPlayers, setNewPlayers] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    document.title = `${t('siteTitle')} \u2014 ${t('playersTitle')}`
  }, [t])

  useEffect(() => {
    api('GET', '/api/players')
      .then((r) => {
        setPlayers(r.players)
        setNewPlayers(r.newPlayers || [])
      })
      .catch(() => setError(t('playersLoadFailed')))
  }, [t])

  return (
    <div className="tr-page memory-page players-page">
      <MemoryHeader sub={t('playersTitle')} />
      {error && <p className="edit-error" role="alert">{error}</p>}
      {players && players.length === 0 && <p className="memory-note">{t('playersEmpty')}</p>}
      {players && players.length > 0 && (
        <section>
          <h2 className="players-subtitle">{t('playersLeaderboard')}</h2>
          <table className="players-table">
            <thead>
              <tr>
                <td colSpan="2" />
                <th scope="col">{t('playersCompetition')}</th>
                <th scope="col">{t('playersMemory')}</th>
              </tr>
            </thead>
            <tbody>
              {players.map((p, i) => (
                <tr key={p.nickname}>
                  <td className="players-place">{i + 1}</td>
                  <td className="players-nick">
                    {p.nickname}
                    {MEDALS[i] && (
                      <span className="players-medal" role="img" aria-label={t(MEDALS[i][1])} title={t(MEDALS[i][1])}>
                        {MEDALS[i][0]}
                      </span>
                    )}
                  </td>
                  <td className="players-points">{p.competition}</td>
                  <td className="players-points">{p.memory}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {newPlayers.length > 0 && (
        <section>
          <h2 className="players-subtitle">{t('playersNew')}</h2>
          <table className="players-table">
            <tbody>
              {newPlayers.map((p) => (
                <tr key={p.nickname}>
                  <td className="players-nick">{p.nickname}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}
