import { useEffect, useState } from 'react'
import { getCurrentUser, getManagedPackages, saveManagedPackage, setManagedPackageActive } from '../lib/supabaseData.js'
import { isSupabaseConfigured } from '../lib/supabase.js'

const emptyForm = {
  id: '', slug: '', eyebrow: '', name: '', description: '', priceAmount: '',
  features: '', featured: false, sortOrder: 0,
}

function formFromPackage(item) {
  return {
    id: item.id,
    slug: item.slug,
    eyebrow: item.eyebrow,
    name: item.name,
    description: item.description,
    priceAmount: String(item.price_amount),
    features: item.features.join('\n'),
    featured: item.featured,
    sortOrder: item.sort_order,
  }
}

export default function CatalogAdminPage() {
  const [user, setUser] = useState(null)
  const [items, setItems] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const canManage = user?.app_metadata?.lumina_permissions?.includes('catalog:manage') ?? false

  const loadCatalog = async () => {
    setLoading(true); setError('')
    try {
      const currentUser = await getCurrentUser()
      setUser(currentUser)
      if (!currentUser?.email_confirmed_at || !currentUser.app_metadata?.lumina_permissions?.includes('catalog:manage')) {
        setItems([])
        return
      }
      setItems(await getManagedPackages())
    } catch (err) {
      if (!String(err.message).includes('Auth session missing')) setError(err.message || 'No se pudo cargar el catálogo.')
    } finally { setLoading(false) }
  }

  useEffect(() => {
    if (!isSupabaseConfigured) { setLoading(false); return }
    void loadCatalog()
  }, [])

  const submitPackage = async (event) => {
    event.preventDefault(); setError(''); setMessage(''); setSaving(true)
    try {
      await saveManagedPackage(form)
      setForm(emptyForm)
      setMessage(form.id ? 'Paquete actualizado.' : 'Paquete creado.')
      await loadCatalog()
    } catch (err) {
      setError(err.message || 'No se pudo guardar el paquete.')
    } finally { setSaving(false) }
  }

  const toggleActive = async (item) => {
    setBusyId(item.id); setError(''); setMessage('')
    try {
      await setManagedPackageActive(item.id, !item.is_active)
      setMessage(item.is_active ? 'Paquete desactivado. Las solicitudes existentes conservan su referencia.' : 'Paquete activado.')
      await loadCatalog()
    } catch (err) {
      setError(err.message || 'No se pudo cambiar la publicación del paquete.')
    } finally { setBusyId('') }
  }

  return (
    <section className="requests-page section-shell catalog-admin-page">
      <p className="eyebrow">ADMINISTRACIÓN DEL CATÁLOGO</p>
      <h1>Paquetes.</h1>
      <p>Crea o actualiza los paquetes publicados. Los precios se guardan en BOB.</p>
      {!isSupabaseConfigured && <p className="demo-notice" role="alert">Configura las variables de Supabase para administrar el catálogo.</p>}
      {error && <p className="demo-notice" role="alert">{error}</p>}
      {message && <p className="demo-notice" role="status">{message}</p>}
      {isSupabaseConfigured && user && user.email_confirmed_at && !canManage && <p className="demo-notice" role="alert">Tu cuenta no tiene el permiso `catalog:manage`.</p>}
      {isSupabaseConfigured && !user && !loading && <p className="demo-notice" role="status">Inicia sesión con un correo verificado y un permiso de administración. <a href="#/acceder">Iniciar sesión</a></p>}
      {canManage && (
        <div className="catalog-admin-grid">
          <form className="access-card catalog-admin-form" onSubmit={submitPackage}>
            <h2>{form.id ? 'Editar paquete' : 'Crear paquete'}</h2>
            <div className="form-field"><label htmlFor="package-name">Nombre *</label><input id="package-name" maxLength="100" onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} required value={form.name} /></div>
            <div className="form-row"><div className="form-field"><label htmlFor="package-slug">Slug *</label><input id="package-slug" maxLength="80" pattern="[a-z0-9-]+" onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value }))} required value={form.slug} /></div><div className="form-field"><label htmlFor="package-eyebrow">Etiqueta *</label><input id="package-eyebrow" maxLength="80" onChange={(event) => setForm((current) => ({ ...current, eyebrow: event.target.value }))} required value={form.eyebrow} /></div></div>
            <div className="form-field"><label htmlFor="package-description">Descripción *</label><textarea id="package-description" onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} required rows="3" value={form.description} /></div>
            <div className="form-row"><div className="form-field"><label htmlFor="package-price">Precio referencial (BOB) *</label><input id="package-price" min="0" onChange={(event) => setForm((current) => ({ ...current, priceAmount: event.target.value }))} required step="0.01" type="number" value={form.priceAmount} /></div><div className="form-field"><label htmlFor="package-order">Orden</label><input id="package-order" onChange={(event) => setForm((current) => ({ ...current, sortOrder: event.target.value }))} step="1" type="number" value={form.sortOrder} /></div></div>
            <div className="form-field"><label htmlFor="package-features">Características (una por línea) *</label><textarea id="package-features" onChange={(event) => setForm((current) => ({ ...current, features: event.target.value }))} required rows="4" value={form.features} /></div>
            <label className="privacy-consent"><input checked={form.featured} onChange={(event) => setForm((current) => ({ ...current, featured: event.target.checked }))} type="checkbox" /><span>Destacar este paquete</span></label>
            <div className="request-card__actions"><button className="button button--dark" disabled={saving} type="submit">{saving ? 'Guardando…' : form.id ? 'Guardar cambios' : 'Crear paquete'}</button>{form.id && <button className="button button--outline" onClick={() => setForm(emptyForm)} type="button">Cancelar edición</button>}</div>
          </form>
          <div className="catalog-admin-list">
            <h2>Catálogo actual</h2>
            {loading ? <p role="status">Cargando paquetes…</p> : items.map((item) => (
              <article className="request-card catalog-admin-item" key={item.id}>
                <div><p className="eyebrow">{item.slug} · {item.is_active ? 'PUBLICADO' : 'INACTIVO'}</p><h3>{item.name}</h3><p>{item.price}</p></div>
                <div className="request-card__actions"><button className="button button--outline" onClick={() => setForm(formFromPackage(item))} type="button">Editar</button><button className="button button--outline" disabled={busyId === item.id} onClick={() => void toggleActive(item)} type="button">{item.is_active ? 'Desactivar' : 'Activar'}</button></div>
              </article>
            ))}
            {!loading && items.length === 0 && canManage && !error && <p className="requests-page__empty">No hay paquetes registrados.</p>}
            <p className="form-disclaimer">Los paquetes referenciados por solicitudes no se borran; desactívalos para retirarlos del catálogo público.</p>
          </div>
        </div>
      )}
      <a className="back-link" href="#/">Volver al inicio</a>
    </section>
  )
}
