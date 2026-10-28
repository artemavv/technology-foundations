import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useLang } from '../i18n.jsx'
import { EXAM_FAST_MS, EXAM_MAX, EXAM_MID_MS, EXAM_MIN, TOLERANCE, YEARS_ABOVE } from '../training.js'

// Two popups. The inactive Exam button (a guest, since the exam is for accounts, or too few memorized
// chronos) opens the cause of it, and nothing else. The (?) button next to it opens the rules (`rules`):
// those of the exam, then those of training.
// `counts`: { memorized, passed } over the user's chronos, null while they are loading.
export default function ExamInfoModal({ guest, rules, counts, onClose }) {
  const { t, lang } = useLang()
  // why the exam cannot be started: none memorized, too few, or too few left once the passed ones are out
  const cause = !counts
    ? t('examNeedMin', EXAM_MIN)
    : counts.memorized === 0
      ? t('examNoneMemorized', EXAM_MIN)
      : counts.passed === 0
        ? t('examFewMemorized', counts.memorized, EXAM_MIN)
        : t('examFewLeft', counts.memorized, counts.passed, counts.memorized - counts.passed, EXAM_MIN)

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t('examTitle')}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="edit-form exam-info">
        <h2>{t('examTitle')}</h2>
        {rules ? (
          <>
            <h3>{t('examRulesTitle')}</h3>
            <ul>
              <li>{t('examRule1', EXAM_MAX)}</li>
              <li>{t('examRule2', EXAM_FAST_MS / 1000, EXAM_MID_MS / 1000)}</li>
              <li>{t('examRule3')}</li>
            </ul>
            <h2 className="exam-info-training">{t('trainTitle')}</h2>
            <h3>{t('trainRulesTitle')}</h3>
            <ul>
              <li>{t('trainRule1')}</li>
              <li>{t('trainRule2', Math.round(TOLERANCE * 100), YEARS_ABOVE)}</li>
              <li>{t('trainRule3')}</li>
              <li>{t('trainRule4')}</li>
            </ul>
          </>
        ) : guest ? (
          <p className="exam-info-need">
            {t('examGuest')}{' '}
            <a href={`/login.html?lang=${lang}&next=${encodeURIComponent(window.location.pathname + window.location.search)}`}>
              {t('accountLogIn')}
            </a>
          </p>
        ) : (
          <p className="exam-info-need">{cause}</p>
        )}
        <div className="edit-buttons">
          <button type="button" className="primary" onClick={onClose} autoFocus>
            {t('close')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
