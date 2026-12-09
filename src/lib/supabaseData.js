import { packages as demoPackages } from '../data/siteContent.js'
import { isSupabaseConfigured, supabase } from './supabase.js'

const packageColumns = 'id, slug, eyebrow, name, description, price_amount, currency_code, features, featured, sort_order'
const requestColumns = 'id, requested_date, session_type, phone, message, status, created_at, package_name_snapshot, package_price_snapshot, package_currency_snapshot, package:packages(id, slug, name), client:clients(id, full_name, email)'

function requireSupabase() {
  if (!supabase) throw new Error('Configura VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY para conectar Supabase.')
  return supabase
}

function priceLabel(amount, currencyCode = 'BOB') {
  const formatted = new Intl.NumberFormat('es-BO', { maximumFractionDigits: 2 }).format(Number(amount))
  return currencyCode === 'BOB' ? `Desde Bs ${formatted}` : `Desde ${currencyCode} ${formatted}`
}

function mapPackage(row) {
  return { ...row, price: priceLabel(row.price_amount, row.currency_code) }
}

export async function getPackages() {
  if (!isSupabaseConfigured) return demoPackages
  const client = requireSupabase()
  const { data, error } = await client
    .from('packages')
    .select(packageColumns)
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
  if (error) throw error
  return data.map(mapPackage)
}

export async function getManagedPackages() {
  const client = requireSupabase()
  const { data, error } = await client
    .from('packages')
    .select(`${packageColumns}, is_active`)
    .order('sort_order', { ascending: true })
  if (error) throw error
  return data.map(mapPackage)
}

export async function saveManagedPackage(values) {
  const client = requireSupabase()
  const record = {
    slug: values.slug.trim(),
    eyebrow: values.eyebrow.trim(),
    name: values.name.trim(),
    description: values.description.trim(),
    price_amount: Number(values.priceAmount),
    currency_code: 'BOB',
    features: values.features.split('\n').map((feature) => feature.trim()).filter(Boolean),
    featured: values.featured,
    sort_order: Number(values.sortOrder) || 0,
  }
  const query = values.id
    ? client.from('packages').update(record).eq('id', values.id)
    : client.from('packages').insert(record)
  const { error } = await query.select('id').single()
  if (error) throw error
}

export async function setManagedPackageActive(id, isActive) {
  const client = requireSupabase()
  const { error } = await client.from('packages').update({ is_active: isActive }).eq('id', id).select('id').single()
  if (error) throw error
}

export async function getPackageBySlug(slug) {
  if (!isSupabaseConfigured) return demoPackages.find((item) => item.slug === slug) ?? null
  const client = requireSupabase()
  const { data, error } = await client
    .from('packages')
    .select(packageColumns)
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle()
  if (error) throw error
  return data ? mapPackage(data) : null
}

export async function getCurrentUser() {
  const client = requireSupabase()
  const { data, error } = await client.auth.getUser()
  if (error) throw error
  return data.user
}

export async function getClientProfile(userId) {
  const client = requireSupabase()
  const { data, error } = await client
    .from('clients')
    .select('id, full_name, email')
    .eq('id', userId)
    .maybeSingle()
  if (error) throw error
  return data
}

export async function sendEmailSignInLink(email) {
  const client = requireSupabase()
  const emailRedirectTo = `${window.location.origin}${window.location.pathname}#/acceder`
  const { error } = await client.auth.signInWithOtp({
    email: email.trim().toLowerCase(),
    options: { emailRedirectTo, shouldCreateUser: true },
  })
  if (error) throw error
}

export async function signOut() {
  const client = requireSupabase()
  const { error } = await client.auth.signOut()
  if (error) throw error
}

export async function createSessionRequest({ packageSlug, name, date, type, phone, message, consent }) {
  const client = requireSupabase()
  const user = await getCurrentUser()
  if (!user || !user.email_confirmed_at) throw new Error('Verifica tu correo con el enlace de acceso antes de enviar una solicitud.')

  const fullName = name.trim()
  const { data: profile, error: profileError } = await client
    .from('clients')
    .update({ full_name: fullName })
    .eq('id', user.id)
    .select('id')
    .maybeSingle()
  if (profileError) throw profileError
  if (!profile) throw new Error('No se pudo guardar tu perfil verificado. Cierra sesión y vuelve a acceder.')

  const { data: packageRow, error: packageError } = await client
    .from('packages')
    .select('id')
    .eq('slug', packageSlug)
    .eq('is_active', true)
    .single()
  if (packageError) throw packageError

  const { data, error } = await client
    .from('session_requests')
    .insert({
      client_id: user.id,
      package_id: packageRow.id,
      requested_date: date,
      session_type: type || null,
      phone: phone.trim() || null,
      message: message.trim(),
      consent,
    })
    .select('id')
    .single()
  if (error) throw error
  return data
}

export async function getSessionRequests() {
  const client = requireSupabase()
  const { data, error } = await client
    .from('session_requests')
    .select(requestColumns)
    .order('created_at', { ascending: false })
  if (error) throw error

  return data.map((request) => ({
    id: request.id,
    date: request.requested_date,
    packageSlug: request.package?.slug,
    packageName: request.package_name_snapshot ?? request.package?.name,
    packagePrice: request.package_price_snapshot,
    packageCurrency: request.package_currency_snapshot,
    name: request.client?.full_name,
    email: request.client?.email,
    phone: request.phone,
    type: request.session_type,
    message: request.message,
    status: request.status,
    createdAt: request.created_at,
  }))
}

export async function updateMySessionRequest(requestId, changes) {
  const client = requireSupabase()
  const { error } = await client.rpc('update_my_session_request', {
    p_request_id: requestId,
    p_requested_date: changes.date,
    p_session_type: changes.type || null,
    p_phone: changes.phone.trim() || null,
    p_message: changes.message.trim(),
  })
  if (error) throw error
}

export async function setSessionRequestStatus(requestId, status) {
  const client = requireSupabase()
  const { error } = await client.rpc('set_session_request_status', {
    p_request_id: requestId,
    p_new_status: status,
  })
  if (error) throw error
}
