import { useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabase.js'
import { sendEmailSignInLink, signOut } from '../lib/supabaseData.js'

const RETURN_ROUTE_KEY = 'lumina-auth-return-route'

function returnAfterSignIn() {
  const returnRoute = window.sessionStorage.getItem(RETURN_ROUTE_KEY)
  window.sessionStorage.removeItem(RETURN_ROUTE_KEY)
  window.location.hash = returnRoute?.startsWith('#/') ? returnRoute : '#/mis-solicitudes'
}

export default function AccessPage() {
  const [email, setEmail] = useState('')
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return undefined
    }

    let active = true
    const syncSession = (session) => {
      if (!active) return
      setUser(session?.user ?? null)
      if (session?.user && window.location.hash.startsWith('#/acceder')) returnAfterSignIn()
    }

    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      if (sessionError) setError('No se pudo comprobar tu sesión. Inténtalo de nuevo.')
      syncSession(data.session)
      setLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => syncSession(session))

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const requestLink = async (event) => {
    event.preventDefault()
    setError(''); setMessage(''); setSending(true)
    try {
      await sendEmailSignInLink(email)
      setMessage('Te enviamos un enlace de acceso. Ábrelo en este navegador para verificar tu correo.')
    } catch (err) {
      setError(err.message || 'No se pudo enviar el enlace. Revisa el correo e inténtalo de nuevo.')
    } finally {
      setSending(false)
    }
  }

  const handleSignOut = async () => {
    setError('')
    try {
      await signOut()
      setUser(null)
      setMessage('Sesión cerrada.')
    } catch (err) {
      setError(err.message || 'No se pudo cerrar la sesión.')
    }
  }

  return (
    <section className="requests-page section-shell access-page">
      <p className="eyebrow">ACCESO SEGURO</p>
      <h1>Verifica tu correo.</h1>
      <p>Usamos un enlace de un solo uso para proteger tus solicitudes y asociarlas a tu identidad.</p>
      {!isSupabaseConfigured && <p className="demo-notice" role="alert">Falta configurar la URL y la clave publicable de Supabase en `.env.local`.</p>}
      {error && <p className="demo-notice" role="alert">{error}</p>}
      {message && <p className="demo-notice" role="status">{message}</p>}
      {loading ? <p role="status">Comprobando sesión…</p> : user ? (
        <div className="access-card">
          <p>Sesión verificada como <strong>{user.email}</strong>.</p>
          <a className="button button--dark" href="#/mis-solicitudes">Ver mis solicitudes</a>
          {user.app_metadata?.lumina_permissions?.includes('catalog:manage') && <a className="button button--outline" href="#/admin/paquetes">Administrar paquetes</a>}
          <button className="button button--outline" onClick={handleSignOut} type="button">Cerrar sesión</button>
        </div>
      ) : (
        <form className="access-card access-form" onSubmit={requestLink}>
          <div className="form-field">
            <label htmlFor="access-email">Correo electrónico *</label>
            <input autoComplete="email" id="access-email" maxLength="254" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
          </div>
          <button className="button button--dark" disabled={sending || !isSupabaseConfigured} type="submit">
            {sending ? 'Enviando…' : 'Enviar enlace de acceso'}
          </button>
          <p className="form-disclaimer">El enlace vence según la configuración de Auth del proyecto. No compartas el enlace con otras personas.</p>
        </form>
      )}
      <a className="back-link" href="#/">Volver al inicio</a>
    </section>
  )
}
