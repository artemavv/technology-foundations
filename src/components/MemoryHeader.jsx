import { logout, useUser } from '../auth.js'
import { useLang } from '../i18n.jsx'
import AdminNav from './AdminNav.jsx'
import SiteHeading from './SiteHeading.jsx'

// The header of the Memory line pages (Chronos, My chronos, Players): the breadcrumb heading, the
// admin pages for admins, and the Players link with the account (nickname and Log out, or Log in).
// The account part waits until it is known whether somebody is signed in, so that a user does not
// see a Log in link flash up.
export default function MemoryHeader({ sub }) {
  const { t, lang } = useLang()
  const { user, loading } = useUser()
  return (
    <header className="tr-header">
      <SiteHeading sub={sub} />
      {user?.isAdmin && <AdminNav />}
      {!loading && (
        <div className={`memory-account${user ? '' : ' memory-guest'}`}>
          <a className="memory-profile" href={`/players.html?lang=${lang}`}>
            {t('playersTitle')}
          </a>
          {user ? (
            <>
              <a className="memory-profile" href={`/profile.html?lang=${lang}`} title={t('profileTitle')}>
                @{user.nickname ?? user.login}
              </a>
              <button type="button" onClick={() => logout().then(() => window.location.assign('/login.html'))}>
                {t('accountLogOut')}
              </button>
            </>
          ) : (
            <a className="memory-login" href={`/login.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}`}>
              {t('accountLogIn')}
            </a>
          )}
        </div>
      )}
    </header>
  )
}
