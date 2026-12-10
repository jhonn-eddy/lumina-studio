import { useEffect, useState } from 'react'
import { packages as fallbackPackages } from '../data/siteContent.js'
import { isSupabaseConfigured } from '../lib/supabase.js'
import { createSessionRequest, getPackageBySlug, getPackages } from '../lib/supabaseData.js'

function todayLocal() {
  const today = new Date()
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
}

function emptyForm(packageSlug) {
  return { packageSlug, name: '', email: '', phone: '', date: todayLocal(), type: '', message: '', consent: false }
}

export default function BookingForm({ packageSlug }) {
  const [form, setForm] = useState(() => emptyForm(packageSlug))
  const [packages, setPackages] = useState(fallbackPackages)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedId, setSavedId] = useState('')
  const minDate = todayLocal()
  const selectedSlug = form.packageSlug || packageSlug
  const selectedPackage = packages.find((item) => item.slug === selectedSlug) ?? fallbackPackages.find((item) => item.slug === selectedSlug)

  useEffect(() => {
    let active = true
    void Promise.all([
      getPackages().catch(() => fallbackPackages),
      getPackageBySlug(packageSlug).catch(() => null),
    ]).then(([items, selected]) => {
      if (!active) return
      setPackages(items.length ? items : fallbackPackages)
      if (selected) setPackages((current) => current.some((item) => item.slug === selected.slug) ? current : [selected, ...current])
      setLoading(false)
    })
    return () => { active = false }
  }, [packageSlug])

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
    try {
      if (!isSupabaseConfigured) throw new Error('El servicio de solicitudes no está disponible en este momento.')
      const result = await createSessionRequest({
        packageSlug: selectedSlug,
        name: form.name,
        email: form.email,
        date: form.date,
        type: form.type,
        phone: form.phone,
        message: form.message,
        consent: form.consent,
      })
      setSavedId(result.id)
      setMessage('Tu solicitud se guardó correctamente y quedó pendiente de confirmación.')
      setForm(emptyForm(selectedSlug))
    } catch (err) {
      setError(err.message || 'No se pudo guardar la solicitud. Inténtalo de nuevo.')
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
        {savedId && <p className="demo-notice" role="status">Solicitud {savedId.slice(0, 8)} guardada. El estudio se pondrá en contacto contigo al correo indicado.</p>}
        <form className="booking-form" onSubmit={submit}>
          <div className="form-field"><label htmlFor="booking-package">Paquete de interés *</label><select id="booking-package" name="packageSlug" onChange={(event) => setForm((current) => ({ ...current, packageSlug: event.target.value }))} value={selectedSlug}>{packages.map((item) => <option key={item.slug} value={item.slug}>{item.name} — {item.price}</option>)}</select></div>
          <div className="form-row">
            <div className="form-field"><label htmlFor="client-name">Nombre completo *</label><input autoComplete="name" id="client-name" maxLength="100" name="name" onChange={updateField} placeholder="Tu nombre" required value={form.name} /></div>
            <div className="form-field"><label htmlFor="client-email">Correo electrónico *</label><input autoComplete="email" id="client-email" maxLength="254" name="email" onChange={updateField} placeholder="tu@correo.com" required type="email" value={form.email} /></div>
          </div>
          <div className="form-row">
            <div className="form-field"><label htmlFor="client-phone">Teléfono</label><input autoComplete="tel" id="client-phone" maxLength="30" name="phone" onChange={updateField} placeholder="+591 ..." type="tel" value={form.phone} /></div>
            <div className="form-field"><label htmlFor="project-date">Fecha de interés *</label><input id="project-date" min={minDate} name="date" onChange={updateField} required type="date" value={form.date} /></div>
          </div>
          <div className="form-field"><label htmlFor="project-type">Tipo de sesión</label><select id="project-type" name="type" onChange={updateField} value={form.type}><option value="">Selecciona una opción</option><option>Boda</option><option>Retrato</option><option>Evento</option><option>Proyecto editorial</option><option>Otro</option></select></div>
          <div className="form-field"><label htmlFor="project-message">¿Qué te gustaría crear? *</label><textarea id="project-message" maxLength="1200" name="message" onChange={updateField} placeholder="Comparte los detalles de tu proyecto…" required rows="5" value={form.message} /></div>
          <label className="privacy-consent"><input checked={form.consent} name="consent" onChange={updateField} required type="checkbox" /><span>Autorizo el uso de estos datos para gestionar y responder a mi solicitud. *</span></label>
          <button className="button button--dark booking-form__submit" disabled={saving} type="submit">{saving ? 'Guardando…' : 'Enviar solicitud'} <span aria-hidden="true">↗</span></button>
          <p className="form-disclaimer">Tu solicitud se guarda en Supabase al enviarla. La fecha queda pendiente de confirmación por el estudio.</p>
        </form>
      </div>
    </section>
  )
}
