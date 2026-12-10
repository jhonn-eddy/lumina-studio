import { useEffect, useState } from 'react'
import { packages as fallbackPackages } from '../data/siteContent.js'
import { isSupabaseConfigured, supabase } from '../lib/supabase.js'
import {
  createSessionRequest,
  getClientProfile,
  getCurrentUser,
  getLocallySubmittedRequests,
  getPackages,
  getPackageBySlug,
  getSessionRequests,
  setSessionRequestStatus,
  updateMySessionRequest,
} from '../lib/supabaseData.js'

const statusLabels = { pending: 'Pendiente', confirmed: 'Confirmada', cancelled: 'Cancelada' }
const ACCESS_RETURN_ROUTE_KEY = 'lumina-auth-return-route'

function humanDate(value) {
  if (!value) return 'Fecha no disponible'
  return new Intl.DateTimeFormat('es-BO', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${value.slice(0, 10)}T12:00:00Z`))
}

function todayLocal() {
  const today = new Date()
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
}

function openAccessForCurrentRoute() {
  window.sessionStorage.setItem(ACCESS_RETURN_ROUTE_KEY, window.location.hash)
  window.location.hash = '#/acceder'
}

function RequestCard({ request, staff, canManage, onStatusChange, onUpdate, busyId }) {
  const [editing, setEditing] = useState(false)
  const [editError, setEditError] = useState('')
  const [form, setForm] = useState({ date: request.date, type: request.type ?? '', phone: request.phone ?? '', message: request.message ?? '' })
  const selectedPackage = fallbackPackages.find((item) => item.slug === request.packageSlug)
  const status = statusLabels[request.status] ?? request.status

  const saveChanges = async (event) => {
    event.preventDefault()
    setEditError('')
    try {
      await onUpdate(request, form)
      setEditing(false)
    } catch (error) {
      setEditError(error.message || 'No se pudo actualizar la solicitud.')
    }
  }

  return (
    <article className="request-card">
      <div className="request-card__heading">
        <div><p className="eyebrow">SOLICITUD {String(request.id ?? '').slice(0, 8)}</p><h3>{request.packageName ?? selectedPackage?.name ?? 'Paquete consultado'}</h3></div>
        <span className={`request-status request-status--${request.status}`}>{status}</span>
      </div>
      <p>Fecha solicitada: <strong>{humanDate(request.date)}</strong></p>
      {staff && <p>Cliente: <strong>{request.name}</strong> · {request.email}{request.phone ? ` · ${request.phone}` : ''}</p>}
      {request.type && <p>Tipo: {request.type}</p>}
      {request.message && <p className="request-card__message">{request.message}</p>}
      {request.createdAt && <p className="request-card__meta">Recibida {humanDate(request.createdAt)}</p>}

      {!staff && request.canEdit !== false && request.status === 'pending' && !editing && (
        <div className="request-card__actions"><button className="button button--outline" onClick={() => setEditing(true)} type="button">Corregir solicitud</button></div>
      )}
      {editing && (
        <form className="request-edit-form" onSubmit={saveChanges}>
          {editError && <p className="demo-notice" role="alert">{editError}</p>}
          <div className="form-field"><label htmlFor={`request-date-${request.id}`}>Fecha de interés *</label><input id={`request-date-${request.id}`} min={todayLocal()} onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))} required type="date" value={form.date} /></div>
          <div className="form-field"><label htmlFor={`request-type-${request.id}`}>Tipo de sesión</label><select id={`request-type-${request.id}`} onChange={(event) => setForm((current) => ({ ...current, type: event.target.value }))} value={form.type}><option value="">Selecciona una opción</option><option>Boda</option><option>Retrato</option><option>Evento</option><option>Proyecto editorial</option><option>Otro</option></select></div>
          <div className="form-field"><label htmlFor={`request-phone-${request.id}`}>Teléfono</label><input id={`request-phone-${request.id}`} maxLength="30" onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} type="tel" value={form.phone} /></div>
          <div className="form-field"><label htmlFor={`request-message-${request.id}`}>Mensaje *</label><textarea id={`request-message-${request.id}`} maxLength="1200" onChange={(event) => setForm((current) => ({ ...current, message: event.target.value }))} required rows="4" value={form.message} /></div>
          <div className="request-card__actions"><button className="button button--dark" disabled={busyId === request.id} type="submit">{busyId === request.id ? 'Guardando…' : 'Guardar cambios'}</button><button className="button button--outline" onClick={() => { setEditing(false); setEditError('') }} type="button">Cancelar</button></div>
        </form>
      )}
      {staff && canManage && request.status === 'pending' && <div className="request-card__actions"><button className="button button--dark" disabled={busyId === request.id} onClick={() => onStatusChange(request, 'confirmed')} type="button">Confirmar</button><button className="button button--outline" disabled={busyId === request.id} onClick={() => onStatusChange(request, 'cancelled')} type="button">Cancelar</button></div>}
    </article>
  )
}

function RequestsPage({ staff = false }) {
  const [requests, setRequests] = useState(() => staff ? [] : getLocallySubmittedRequests())
  const [user, setUser] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const permissions = user?.app_metadata?.lumina_permissions ?? []
  const canRead = !staff || permissions.includes('requests:read')
  const canManage = staff && permissions.includes('requests:manage')

  const loadRequests = async () => {
    setLoading(true); setError('')
    try {
      const localRequests = staff ? [] : getLocallySubmittedRequests()
      const currentUser = await getCurrentUser()
      setUser(currentUser)
      if (!currentUser?.email_confirmed_at) {
        setRequests(localRequests)
        return
      }
      if (staff && !currentUser.app_metadata?.lumina_permissions?.includes('requests:read')) {
        setRequests([])
        return
      }
      const accountRequests = await getSessionRequests()
      setRequests(staff ? accountRequests : [...new Map([...localRequests, ...accountRequests].map((request) => [request.id, request])).values()])
    } catch (err) {
      setError(err.message || 'No se pudo cargar el historial desde Supabase.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!isSupabaseConfigured) { setLoading(false); return undefined }
    let active = true
    const load = async () => {
      try {
        const localRequests = staff ? [] : getLocallySubmittedRequests()
        if (!staff) setRequests(localRequests)
        const currentUser = await getCurrentUser()
        if (!active) return
        setUser(currentUser)
        if (!currentUser?.email_confirmed_at) return
        if (staff && !currentUser.app_metadata?.lumina_permissions?.includes('requests:read')) return
        const accountRequests = await getSessionRequests()
        const rows = staff ? accountRequests : [...new Map([...localRequests, ...accountRequests].map((request) => [request.id, request])).values()]
        if (active) setRequests(rows)
      } catch (err) {
        if (active && !String(err.message).includes('Auth session missing')) setError(err.message || 'No se pudo cargar el historial desde Supabase.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [staff])

  const changeStatus = async (request, status) => {
    setBusyId(request.id); setError('')
    try {
      await setSessionRequestStatus(request.id, status)
      await loadRequests()
    } catch (err) { setError(err.message || 'No se pudo cambiar el estado.') } finally { setBusyId(null) }
  }

  const updateRequest = async (request, changes) => {
    setBusyId(request.id); setError('')
    try {
      await updateMySessionRequest(request.id, changes)
      await loadRequests()
    } finally { setBusyId(null) }
  }

  return (
    <section className="requests-page section-shell">
      <p className="eyebrow">{staff ? 'AGENDA DEL ESTUDIO' : 'TU ESPACIO EN LUMINA'}</p>
      <h1>{staff ? 'Gestiona la agenda.' : 'Tus solicitudes.'}</h1>
      <p>{staff ? 'Revisa las consultas recibidas y actualiza su estado.' : 'Consulta y corrige tus solicitudes pendientes.'}</p>
      {!isSupabaseConfigured && <p className="demo-notice" role="alert">Conecta Supabase configurando las variables de entorno del proyecto.</p>}
      {error && <p className="demo-notice" role="alert">{error}</p>}
      {isSupabaseConfigured && !user && !loading && requests.length === 0 && <p className="demo-notice" role="status">Verifica tu correo para consultar solicitudes. <a href="#/acceder">Iniciar sesión</a></p>}

      {isSupabaseConfigured && user && !user.email_confirmed_at && <p className="demo-notice" role="alert">Tu correo todavía no está verificado. <a href="#/acceder">Solicitar un enlace nuevo</a></p>}
      {staff && user && user.email_confirmed_at && !canRead && <p className="demo-notice" role="alert">Tu cuenta no tiene el permiso de personal `requests:read`.</p>}
      {staff && canRead && !canManage && user && <p className="demo-notice" role="status">Puedes consultar la agenda; tu cuenta no tiene `requests:manage` para cambiar estados.</p>}
      {user?.email_confirmed_at && canRead && <button className="button button--outline requests-page__refresh" onClick={() => void loadRequests()} type="button">Actualizar historial</button>}
      {loading ? <p className="requests-page__empty" role="status">Cargando solicitudes…</p> : requests.length ? <div className="requests-list">{requests.map((request) => <RequestCard busyId={busyId} canManage={canManage} key={request.id} onStatusChange={changeStatus} onUpdate={updateRequest} request={request} staff={staff} />)}</div> : user?.email_confirmed_at && canRead && !error ? <p className="requests-page__empty">Todavía no hay solicitudes en este historial.</p> : null}
      <a className="back-link" href="#/">Volver al inicio</a>
    </section>
  )
}

export function ClientRequestsPage() { return <RequestsPage /> }
export function StaffRequestsPage() { return <RequestsPage staff /> }

export default function BookingPage({ packageSlug }) {
  const [availablePackages, setAvailablePackages] = useState(fallbackPackages)
  const [selectedPackage, setSelectedPackage] = useState(null)
  const [user, setUser] = useState(null)
  const [fullName, setFullName] = useState('')
  const [error, setError] = useState('')
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedId, setSavedId] = useState('')
  const minDate = todayLocal()

  useEffect(() => {
    let active = true
    Promise.all([getPackages(), getPackageBySlug(packageSlug)])
      .then(([items, selected]) => {
        if (!active) return
        setAvailablePackages(items)
        setSelectedPackage(selected)
        if (!selected) setError('El paquete ya no está publicado. Elige otro paquete del catálogo.')
      })
      .catch((err) => { if (active) setError(err.message || 'No se pudo consultar el paquete en Supabase.') })
      .finally(() => { if (active) setCatalogLoading(false) })

    if (supabase) {
      void supabase.auth.getSession().then(async ({ data, error: sessionError }) => {
        if (!active) return
        if (sessionError) { setError(sessionError.message); return }
        if (!data.session) return
        try {
          const currentUser = await getCurrentUser()
          if (!active) return
          setUser(currentUser)
          const profile = await getClientProfile(currentUser.id)
          if (active && profile?.full_name) setFullName(profile.full_name)
        } catch (err) { if (active) setError(err.message || 'No se pudo comprobar tu sesión.') }
      })
      return () => { active = false }
    }
    return () => { active = false }
  }, [packageSlug])

  const submitRequest = async (event) => {
    event.preventDefault(); setError(''); setSavedId(''); setSaving(true)
    const form = new FormData(event.currentTarget)
    try {
      const result = await createSessionRequest({
        packageSlug,
        name: String(form.get('name') ?? ''),
        date: String(form.get('date') ?? ''),
        type: String(form.get('type') ?? ''),
        phone: String(form.get('phone') ?? ''),
        message: String(form.get('message') ?? ''),
        consent: form.get('consent') === 'on',
      })
      setSavedId(result.id)
      event.currentTarget.reset()
      setFullName('')
    } catch (err) {
      setError(err.message || 'No se pudo guardar la solicitud en Supabase.')
    } finally { setSaving(false) }
  }

  if (catalogLoading) return <section className="page-intro"><p role="status">Cargando el catálogo…</p></section>
  if (!selectedPackage) return <section className="page-intro"><p className="eyebrow">PAQUETE NO DISPONIBLE</p><h1>Elige una experiencia</h1>{error && <p className="demo-notice" role="alert">{error}</p>}<a className="button button--dark" href="#/paquetes">Ver paquetes</a></section>

  return (
    <section className="booking-page section-shell">
      <div className="booking-aside">
        <a className="back-link" href="#/">← Volver al inicio</a>
        <p className="eyebrow">SOLICITUD DE SESIÓN</p>
        <h1>Hagamos espacio para tu historia.</h1>
        <p>Elige la fecha que te interesa. Tu solicitud quedará pendiente hasta que confirmemos su disponibilidad.</p>
        <article className="booking-summary"><p className="eyebrow">PAQUETE SELECCIONADO</p><h2>{selectedPackage.name}</h2><p className="booking-summary__price">{selectedPackage.price}<span> / sesión</span></p><ul>{selectedPackage.features.map((feature) => <li key={feature}>{feature}</li>)}</ul></article>
        <div className="payment-note"><span aria-hidden="true">◇</span><p><strong>Pago seguro, paso a paso.</strong><br />No solicitamos datos de tarjeta aquí. El pago se coordina después de confirmar disponibilidad y condiciones.</p></div>
      </div>
      <div className="booking-form-panel">
        <h2>Solicita tu sesión</h2><p className="form-lead">Los campos marcados con * son necesarios.</p>
        {!isSupabaseConfigured && <p className="demo-notice" role="alert">La conexión todavía no está configurada. Añade la URL y la clave publicable a `.env.local` para guardar solicitudes en Supabase.</p>}
        {error && <p className="demo-notice" role="alert">{error}</p>}
        {savedId && <div className="demo-notice" role="status"><strong>Solicitud guardada en Supabase.</strong> Tu solicitud quedó pendiente. <a href="#/mis-solicitudes">Consulta tu historial</a>.</div>}
        {isSupabaseConfigured && !user && <div className="access-card"><p>Verifica tu correo para asociar la solicitud a tu cuenta y consultar su estado.</p><button className="button button--dark" onClick={openAccessForCurrentRoute} type="button">Iniciar sesión con correo</button></div>}
        {isSupabaseConfigured && user && !user.email_confirmed_at && <p className="demo-notice" role="alert">Verifica tu correo antes de enviar una solicitud. <a href="#/acceder">Solicitar un enlace nuevo</a></p>}
        {isSupabaseConfigured && user?.email_confirmed_at && <form className="booking-form" onSubmit={submitRequest}>
          <div className="form-field"><label htmlFor="booking-package">Paquete seleccionado *</label><select id="booking-package" onChange={(event) => { window.location.hash = `#/reservar/${event.target.value}` }} value={selectedPackage.slug}>{availablePackages.map((item) => <option key={item.slug} value={item.slug}>{item.name} — {item.price}</option>)}</select></div>
          <div className="form-row"><div className="form-field"><label htmlFor="client-name">Nombre completo *</label><input autoComplete="name" id="client-name" maxLength="100" name="name" onChange={(event) => setFullName(event.target.value)} placeholder="Tu nombre" required value={fullName} /></div><div className="form-field"><label htmlFor="client-email">Correo verificado</label><input autoComplete="email" id="client-email" readOnly value={user.email ?? ''} /></div></div>
          <div className="form-row"><div className="form-field"><label htmlFor="client-phone">Teléfono</label><input autoComplete="tel" id="client-phone" maxLength="30" name="phone" placeholder="+591 ..." type="tel" /></div><div className="form-field"><label htmlFor="project-date">Fecha de interés *</label><input defaultValue={minDate} id="project-date" min={minDate} name="date" required type="date" /></div></div>
          <div className="form-field"><label htmlFor="project-type">Tipo de sesión</label><select id="project-type" name="type" defaultValue=""><option value="">Selecciona una opción</option><option>Boda</option><option>Retrato</option><option>Evento</option><option>Proyecto editorial</option><option>Otro</option></select></div>
          <div className="form-field"><label htmlFor="project-message">¿Qué te gustaría crear? *</label><textarea id="project-message" maxLength="1200" name="message" placeholder="Comparte únicamente los detalles necesarios para planificar tu sesión…" required rows="5" /></div>
          <label className="privacy-consent"><input name="consent" required type="checkbox" /><span>He leído el aviso de privacidad y autorizo el uso de estos datos para gestionar y responder a mi solicitud de sesión. *</span></label>
          <button className="button button--dark booking-form__submit" disabled={saving} type="submit">{saving ? 'Enviando…' : 'Enviar solicitud'} <span aria-hidden="true">↗</span></button>
          <p className="form-disclaimer">La solicitud queda pendiente; la fecha no está confirmada. No envíes datos de pago en este formulario.</p>
        </form>}
      </div>
    </section>
  )
}
