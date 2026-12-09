import { useEffect, useRef, useState } from 'react'
import { packages as fallbackPackages } from '../data/siteContent.js'
import { isSupabaseConfigured, supabase } from '../lib/supabase.js'
import {
  createSessionRequest,
  getCurrentUser,
  getPackageBySlug,
  getPackages,
  sendEmailSignInLink,
} from '../lib/supabaseData.js'

const RETURN_ROUTE_KEY = 'lumina-auth-return-route'
const PENDING_REQUEST_KEY = 'lumina-pending-session-request'

function todayLocal() {
  const today = new Date()
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
}

function readPendingRequest() {
  try {
    const value = window.sessionStorage.getItem(PENDING_REQUEST_KEY)
    return value ? JSON.parse(value) : null
  } catch {
    return null
  }
}

function emptyForm(packageSlug) {
  return { packageSlug, name: '', email: '', phone: '', date: todayLocal(), type: '', message: '', consent: false }
}

export default function BookingForm({ packageSlug }) {
  const [form, setForm] = useState(() => readPendingRequest() ?? emptyForm(packageSlug))
  const [packages, setPackages] = useState(fallbackPackages)
  const [user, setUser] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedId, setSavedId] = useState('')
  const automaticSave = useRef(false)
  const minDate = todayLocal()
  const selectedPackage = packages.find((item) => item.slug === packageSlug) ?? fallbackPackages.find((item) => item.slug === packageSlug)

  useEffect(() => {
    let active = true
    void Promise.all([
      getPackages().catch(() => fallbackPackages),
      getPackageBySlug(packageSlug).catch(() => null),
      supabase ? getCurrentUser().catch(() => null) : Promise.resolve(null),
    ]).then(([items, selected, currentUser]) => {
      if (!active) return
      setPackages(items.length ? items : fallbackPackages)
      if (selected) setPackages((current) => current.some((item) => item.slug === selected.slug) ? current : [selected, ...current])
      setUser(currentUser)
      if (currentUser?.email) {
        setForm((current) => ({ ...current, packageSlug, email: current.email || currentUser.email }))
      } else {
        setForm((current) => ({ ...current, packageSlug }))
      }
      setLoading(false)
    })
    return () => { active = false }
  }, [packageSlug])

  useEffect(() => {
    if (!user?.email_confirmed_at || automaticSave.current) return
    const pending = readPendingRequest()
    if (!pending) return
    automaticSave.current = true
    setSaving(true)
    setError('')
    void createSessionRequest(pending)
      .then((result) => {
        setSavedId(result.id)
        setMessage('Tu correo quedó verificado y la solicitud se guardó correctamente.')
        setForm(emptyForm(packageSlug))
        window.sessionStorage.removeItem(PENDING_REQUEST_KEY)
      })
      .catch((err) => {
        setError(err.message || 'No se pudo guardar la solicitud. Revisa los datos y vuelve a enviarla.')
        window.sessionStorage.removeItem(PENDING_REQUEST_KEY)
        automaticSave.current = false
      })
      .finally(() => setSaving(false))
  }, [user, packageSlug])

  const updateField = (event) => {
    const { name, value, checked, type } = event.target
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setMessage('')
    setSavedId('')
    setSaving(true)
    const request = {
      packageSlug,
      name: form.name.trim(),
      date: form.date,
      type: form.type,
      phone: form.phone.trim(),
      message: form.message.trim(),
      consent: form.consent,
    }
    try {
      if (!isSupabaseConfigured) throw new Error('El servicio de solicitudes no está disponible en este momento.')
      if (!user?.email_confirmed_at) {
        const email = form.email.trim().toLowerCase()
        if (!email) throw new Error('Escribe tu correo electrónico para verificarlo y guardar la solicitud.')
        window.sessionStorage.setItem(PENDING_REQUEST_KEY, JSON.stringify(request))
        window.sessionStorage.setItem(RETURN_ROUTE_KEY, window.location.hash)
        await sendEmailSignInLink(email)
        setMessage(`Enviamos un enlace a ${email}. Ábrelo en este navegador para guardar tu solicitud.`)
        return
      }
      const result = await createSessionRequest(request)
      setSavedId(result.id)
      setMessage('Tu solicitud quedó guardada y pendiente de confirmación.')
      setForm(emptyForm(packageSlug))
    } catch (err) {
      setError(err.message || 'No se pudo guardar la solicitud. Inténtalo de nuevo.')
      window.sessionStorage.removeItem(PENDING_REQUEST_KEY)
    } finally {
      setSaving(false)
    }
  }

  if (!selectedPackage && !loading) return <section className="page-intro"><p className="eyebrow">PAQUETE NO DISPONIBLE</p><h1>Elige una experiencia</h1><a className="button button--dark" href="#/paquetes">Ver paquetes</a></section>

  return (
    <section className="booking-page section-shell">
      <div className="booking-aside">
        <a className="back-link" href="#/">← Volver al inicio</a>
        <p className="eyebrow">SOLICITUD DE SESIÓN</p>
        <h1>Hagamos espacio para tu historia.</h1>
        <p>Cuéntanos sobre tu proyecto y la fecha que te interesa. La solicitud queda pendiente hasta que confirmemos disponibilidad.</p>
        {selectedPackage && <article className="booking-summary"><p className="eyebrow">PAQUETE SELECCIONADO</p><h2>{selectedPackage.name}</h2><p className="booking-summary__price">{selectedPackage.price}<span> / sesión</span></p><ul>{selectedPackage.features.map((feature) => <li key={feature}>{feature}</li>)}</ul></article>}
        <div className="payment-note"><span aria-hidden="true">◇</span><p><strong>Pago seguro, paso a paso.</strong><br />No solicitamos datos de tarjeta aquí. El pago se coordina después de confirmar disponibilidad y condiciones.</p></div>
      </div>
      <div className="booking-form-panel">
        <h2>Solicita tu sesión</h2>
        <p className="form-lead">Los campos marcados con * son necesarios.</p>
        {loading && <p role="status">Cargando paquetes…</p>}
        {error && <p className="demo-notice" role="alert">{error}</p>}
        {message && <p className="demo-notice" role="status">{message}</p>}
        {savedId && <p className="demo-notice" role="status">Solicitud {savedId.slice(0, 8)} guardada. <a href="#/mis-solicitudes">Consulta tu historial</a>.</p>}
        <form className="booking-form" onSubmit={submit}>
          <div className="form-field"><label htmlFor="booking-package">Paquete de interés *</label><select id="booking-package" name="packageSlug" onChange={(event) => { setForm((current) => ({ ...current, packageSlug: event.target.value })); window.location.hash = `#/reservar/${event.target.value}` }} value={packageSlug}>{packages.map((item) => <option key={item.slug} value={item.slug}>{item.name} — {item.price}</option>)}</select></div>
          <div className="form-row">
            <div className="form-field"><label htmlFor="client-name">Nombre completo *</label><input autoComplete="name" id="client-name" maxLength="100" name="name" onChange={updateField} placeholder="Tu nombre" required value={form.name} /></div>
            <div className="form-field"><label htmlFor="client-email">Correo electrónico *</label><input autoComplete="email" id="client-email" maxLength="254" name="email" onChange={updateField} placeholder="tu@correo.com" readOnly={Boolean(user?.email_confirmed_at)} required type="email" value={user?.email ?? form.email} /></div>
          </div>
          <div className="form-row">
            <div className="form-field"><label htmlFor="client-phone">Teléfono</label><input autoComplete="tel" id="client-phone" maxLength="30" name="phone" onChange={updateField} placeholder="+591 ..." type="tel" value={form.phone} /></div>
            <div className="form-field"><label htmlFor="project-date">Fecha de interés *</label><input id="project-date" min={minDate} name="date" onChange={updateField} required type="date" value={form.date} /></div>
          </div>
          <div className="form-field"><label htmlFor="project-type">Tipo de sesión</label><select id="project-type" name="type" onChange={updateField} value={form.type}><option value="">Selecciona una opción</option><option>Boda</option><option>Retrato</option><option>Evento</option><option>Proyecto editorial</option><option>Otro</option></select></div>
          <div className="form-field"><label htmlFor="project-message">¿Qué te gustaría crear? *</label><textarea id="project-message" maxLength="1200" name="message" onChange={updateField} placeholder="Comparte los detalles de tu proyecto…" required rows="5" value={form.message} /></div>
          <label className="privacy-consent"><input checked={form.consent} name="consent" onChange={updateField} required type="checkbox" /><span>Autorizo el uso de estos datos para gestionar y responder a mi solicitud. *</span></label>
          <button className="button button--dark booking-form__submit" disabled={saving} type="submit">{saving ? 'Guardando…' : user?.email_confirmed_at ? 'Enviar solicitud' : 'Continuar y verificar correo'} <span aria-hidden="true">↗</span></button>
          <p className="form-disclaimer">Al enviar, verificaremos tu correo y guardaremos la solicitud en Supabase. La fecha no queda confirmada hasta recibir respuesta del estudio.</p>
        </form>
      </div>
    </section>
  )
}
